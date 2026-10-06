const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const User = require("../../models/User");
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require("../../utils/jwt");
const {
  setValue,
  getValue,
  deleteValue,
  incrementRateLimit,
  getRateLimit,
} = require("../../utils/otpStore");
const { enqueueEmailJob, isOtpEmailConfigured } = require("../../utils/emailQueue");
const { renderOtpEmail } = require("../../utils/emailTemplates");
const { encryptOtp, decryptOtp, isOtpEncryptionConfigured } = require("../../utils/otpCrypto");

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const OTP_TTL_SECONDS = 300;
const MAX_OTP_ATTEMPTS = 5;
const MAX_RESENDS_PER_WINDOW = 3;
const RESEND_WINDOW_SECONDS = 60;
const MAX_PASSWORD_LOGIN_FAILURES = 5;
const PASSWORD_LOGIN_WINDOW_MS = 24 * 60 * 60 * 1000;
const PASSWORD_LOGIN_LOCKOUT_MS = 24 * 60 * 60 * 1000;

const normalizeEmail = (value = "") => String(value).trim().toLowerCase();
const normalizePhone = (value = "") => String(value).trim();

const formatUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role,
  isEmailVerified: user.isEmailVerified,
  isPhoneVerified: user.isPhoneVerified,
});

const getOtpKey = (purpose, contact) => `${purpose}:${normalizeEmail(contact) || normalizePhone(contact)}`;

const createOtp = () => String(crypto.randomInt(100000, 999999)).padStart(6, "0");

const issueTokens = (user) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  return { accessToken, refreshToken };
};

const queueOtpEmail = async ({ email, otp, purpose }) => {
  const subjects = {
    password_reset: "Password reset code",
    email_login: "Your TicketDesk login code",
    email_verification: "Verify your TicketDesk email",
  };
  const actions = {
    password_reset: "reset your password",
    email_login: "sign in to your TicketDesk account",
    email_verification: "verify your email address",
  };

  await enqueueEmailJob({
    to: email,
    subject: subjects[purpose] || "Your TicketDesk verification code",
    text: `Your code to ${actions[purpose] || "verify your account"} is ${otp}. It expires in 5 minutes. If you did not request this code, you can ignore this email.`,
    html: renderOtpEmail({ action: actions[purpose] || "verify your account", otp }),
    type: "otp",
    metadata: { purpose },
  });
};

const storeOtp = async ({ purpose, contact, otp }) => {
  const key = getOtpKey(purpose, contact);
  const createdAt = Date.now();
  await setValue(key, {
    encryptedOtp: encryptOtp(otp),
    attempts: 0,
    createdAt,
    expiresAt: createdAt + OTP_TTL_SECONDS * 1000,
  }, OTP_TTL_SECONDS);
  return key;
};

const verifyOtp = async ({ purpose, contact, otp }) => {
  const key = getOtpKey(purpose, contact);
  const record = await getValue(key);

  if (!record || Date.now() >= record.expiresAt) {
    if (record) await deleteValue(key);
    throw fail("OTP expired or not found. Please request a new one.", 401);
  }

  if (Number(record.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    await deleteValue(key);
    throw fail("Too many OTP attempts. Please request a new one.", 429);
  }

  if (!record.encryptedOtp) {
    await deleteValue(key);
    throw fail("OTP expired or not found. Please request a new one.", 401);
  }

  let storedOtp;
  try {
    storedOtp = decryptOtp(record.encryptedOtp);
  } catch {
    await deleteValue(key);
    throw fail("OTP could not be verified. Please request a new one.", 401);
  }

  const storedOtpBuffer = Buffer.from(storedOtp);
  const suppliedOtpBuffer = Buffer.from(String(otp).trim());
  if (
    storedOtpBuffer.length !== suppliedOtpBuffer.length ||
    !crypto.timingSafeEqual(storedOtpBuffer, suppliedOtpBuffer)
  ) {
    const nextRecord = {
      ...record,
      attempts: Number(record.attempts || 0) + 1,
    };
    const remainingTtl = Math.ceil((record.expiresAt - Date.now()) / 1000);
    if (remainingTtl > 0) await setValue(key, nextRecord, remainingTtl);
    const remaining = MAX_OTP_ATTEMPTS - Number(nextRecord.attempts || 0);
    throw fail(`Invalid OTP. Attempts remaining: ${remaining}`, 401);
  }

  await deleteValue(key);
  return true;
};

const canResendOtp = async ({ purpose, contact }) => {
  const rateKey = `otp:resend:${purpose}:${normalizeEmail(contact) || normalizePhone(contact)}`;
  const currentCount = await getRateLimit(rateKey);
  return currentCount < MAX_RESENDS_PER_WINDOW;
};

const recordResend = async ({ purpose, contact }) => {
  const rateKey = `otp:resend:${purpose}:${normalizeEmail(contact) || normalizePhone(contact)}`;
  await incrementRateLimit(rateKey, RESEND_WINDOW_SECONDS);
};

const sendOtp = async ({ purpose, contact, type }) => {
  const normalizedContact = type === "email" ? normalizeEmail(contact) : normalizePhone(contact);
  if (!isOtpEncryptionConfigured()) {
    throw fail("OTP encryption is not configured. Contact the administrator.", 503);
  }
  if (type === "email" && !isOtpEmailConfigured()) {
    throw fail("Email delivery is not configured. Contact the administrator.", 503);
  }
  const otp = createOtp();

  const canSend = await canResendOtp({ purpose, contact: normalizedContact });
  if (!canSend) {
    throw fail("OTP resend limit reached. Please try again later.", 429);
  }

  await recordResend({ purpose, contact: normalizedContact });
  await storeOtp({ purpose, contact: normalizedContact, otp });

  if (type === "email") {
    await queueOtpEmail({ email: normalizedContact, otp, purpose });
  }

  return {
    message: type === "email" ? "Verification code sent to email" : "Verification code sent to phone",
    ...(type === "phone" && process.env.NODE_ENV !== "production" ? { developmentOtp: otp } : {}),
  };
};

const register = async ({ fullName, email, phone, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);

  if (!isOtpEmailConfigured()) {
    throw fail("Email delivery is not configured. Contact the administrator.", 503);
  }

  const existingUser = await User.findOne({ $or: [{ email: normalizedEmail }, { phone: normalizedPhone }] });
  if (existingUser) {
    const field = existingUser.email === normalizedEmail ? "email" : "phone number";
    throw fail(`User with this ${field} already exists`, 409);
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    phone: normalizedPhone,
    password: hashedPassword,
    isEmailVerified: false,
    isPhoneVerified: true,
    role: "Customer",
  });

  const emailOtp = await sendOtp({ purpose: "email_verification", contact: normalizedEmail, type: "email" });

  return {
    message: "User registered. Please verify your email to continue.",
    user: formatUser(user),
    otp: { email: emailOtp },
  };
};

const verifyEmailOtp = async ({ email, otp }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) throw fail("User not found", 404);

  await verifyOtp({ purpose: "email_verification", contact: normalizedEmail, otp });
  user.isEmailVerified = true;
  await user.save();

  return { message: "Email OTP verified successfully" };
};

const verifyPhoneOtp = async ({ phone, otp }) => {
  const normalizedPhone = normalizePhone(phone);
  const user = await User.findOne({ phone: normalizedPhone });
  if (!user) throw fail("User not found", 404);

  await verifyOtp({ purpose: "phone_verification", contact: normalizedPhone, otp });
  user.isPhoneVerified = true;
  await user.save();

  return { message: "Phone OTP verified successfully" };
};

const login = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (user?.passwordLoginLockedUntil && Date.now() < user.passwordLoginLockedUntil.getTime()) {
    throw fail("Too many unsuccessful login attempts. This account is locked for 24 hours.", 429);
  }

  if (!user || !(await bcrypt.compare(password, user.password))) {
    if (user) {
      const now = new Date();
      const windowExpired = {
        $lt: [
          { $ifNull: ["$passwordLoginFailureWindowStartedAt", new Date(0)] },
          new Date(now.getTime() - PASSWORD_LOGIN_WINDOW_MS),
        ],
      };
      const nextAttempts = {
        $cond: [
          windowExpired,
          1,
          { $add: [{ $ifNull: ["$passwordLoginFailedAttempts", 0] }, 1] },
        ],
      };
      const failedUser = await User.findOneAndUpdate(
        { _id: user._id },
        [{
          $set: {
            passwordLoginFailedAttempts: nextAttempts,
            passwordLoginFailureWindowStartedAt: {
              $cond: [windowExpired, now, "$passwordLoginFailureWindowStartedAt"],
            },
            passwordLoginLockedUntil: {
              $cond: [
                { $gte: [nextAttempts, MAX_PASSWORD_LOGIN_FAILURES] },
                new Date(now.getTime() + PASSWORD_LOGIN_LOCKOUT_MS),
                "$passwordLoginLockedUntil",
              ],
            },
          },
        }],
        { returnDocument: "after", updatePipeline: true },
      );
      if (failedUser?.passwordLoginFailedAttempts >= MAX_PASSWORD_LOGIN_FAILURES) {
        throw Object.assign(
          fail("Too many unsuccessful login attempts. This account is locked for 24 hours.", 429),
          { remainingAttempts: 0 },
        );
      }
      const remainingAttempts = Math.max(
        0,
        MAX_PASSWORD_LOGIN_FAILURES - (failedUser?.passwordLoginFailedAttempts || 0),
      );
      throw Object.assign(
        fail("Invalid email or password", 401),
        { remainingAttempts },
      );
    }
    throw fail("Invalid email or password", 401);
  }

  if (user.role === "Customer" && (!user.isEmailVerified || !user.isPhoneVerified)) {
    throw fail("Please verify your email and phone OTP before logging in.", 403);
  }

  if (!["Customer", "Agent", "Admin"].includes(user.role)) {
    throw fail("This account has an unsupported role.", 403);
  }

  const tokens = issueTokens(user);
  user.refreshToken = tokens.refreshToken;
  user.passwordLoginLockedUntil = null;
  user.passwordLoginFailedAttempts = 0;
  user.passwordLoginFailureWindowStartedAt = null;
  await user.save();

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: formatUser(user),
  };
};

const sendLoginOtp = async ({ email, phone, type }) => {
  if (type === "email") {
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose: "email_login", contact: normalizedEmail, type: "email" });
  }

  const normalizedPhone = normalizePhone(phone);
  const user = await User.findOne({ phone: normalizedPhone });
  if (!user) throw fail("User not found", 404);
  return sendOtp({ purpose: "phone_login", contact: normalizedPhone, type: "phone" });
};

const loginWithEmailOtp = async ({ email, otp }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) throw fail("User not found", 404);

  await verifyOtp({ purpose: "email_login", contact: normalizedEmail, otp });

  if (!["Customer", "Agent", "Admin"].includes(user.role)) {
    throw fail("This account has an unsupported role.", 403);
  }
  if (user.role === "Customer" && (!user.isEmailVerified || !user.isPhoneVerified)) {
    throw fail("Please verify your email and phone OTP before logging in.", 403);
  }

  if (!user.isEmailVerified) user.isEmailVerified = true;
  const tokens = issueTokens(user);
  user.refreshToken = tokens.refreshToken;
  await user.save();

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: formatUser(user),
  };
};

const loginWithPhoneOtp = async ({ phone, otp }) => {
  const normalizedPhone = normalizePhone(phone);
  const user = await User.findOne({ phone: normalizedPhone });
  if (!user) throw fail("User not found", 404);

  await verifyOtp({ purpose: "phone_login", contact: normalizedPhone, otp });

  if (!user.isEmailVerified || !user.isPhoneVerified) {
    throw fail("Please verify your email and phone OTP before logging in.", 403);
  }

  const tokens = issueTokens(user);
  user.refreshToken = tokens.refreshToken;
  await user.save();

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: formatUser(user),
  };
};

const forgotPassword = async ({ email }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) throw fail("User not found", 404);

  return sendOtp({ purpose: "password_reset", contact: normalizedEmail, type: "email" });
};

const resetPassword = async ({ email, otp, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) throw fail("User not found", 404);

  await verifyOtp({ purpose: "password_reset", contact: normalizedEmail, otp });

  const hashedPassword = await bcrypt.hash(password, 12);
  user.password = hashedPassword;
  user.refreshToken = null;
  await user.save();

  return { message: "Password reset successfully" };
};

const resendOtp = async ({ purpose, email, phone }) => {
  if (purpose === "email_login") {
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose, contact: normalizedEmail, type: "email" });
  }

  if (purpose === "phone_login") {
    const normalizedPhone = normalizePhone(phone);
    const user = await User.findOne({ phone: normalizedPhone });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose, contact: normalizedPhone, type: "phone" });
  }

  if (purpose === "email_verification") {
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose, contact: normalizedEmail, type: "email" });
  }

  if (purpose === "phone_verification") {
    const normalizedPhone = normalizePhone(phone);
    const user = await User.findOne({ phone: normalizedPhone });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose, contact: normalizedPhone, type: "phone" });
  }

  if (purpose === "password_reset") {
    const normalizedEmail = normalizeEmail(email);
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) throw fail("User not found", 404);
    return sendOtp({ purpose, contact: normalizedEmail, type: "email" });
  }

  throw fail("Unsupported OTP resend purpose", 400);
};

const logout = async (userId) => {
  const user = await User.findById(userId);
  if (!user) return { message: "User already logged out" };

  user.refreshToken = null;
  await user.save();
  return { message: "Logged out successfully" };
};

const refreshToken = async ({ refreshToken: refreshTokenValue }) => {
  if (!refreshTokenValue) throw fail("Refresh token is required", 400);

  let payload;
  try {
    payload = verifyRefreshToken(refreshTokenValue);
  } catch (error) {
    throw fail("Invalid or expired refresh token", 401);
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.refreshToken) {
    throw fail("Invalid or expired refresh token", 401);
  }

  if (user.refreshToken !== refreshTokenValue) {
    throw fail("Refresh token has been invalidated", 401);
  }

  const nextTokens = issueTokens(user);
  user.refreshToken = nextTokens.refreshToken;
  await user.save();

  return {
    accessToken: nextTokens.accessToken,
    refreshToken: nextTokens.refreshToken,
  };
};

module.exports = {
  register,
  verifyEmailOtp,
  verifyPhoneOtp,
  login,
  sendLoginOtp,
  loginWithEmailOtp,
  loginWithPhoneOtp,
  forgotPassword,
  resetPassword,
  resendOtp,
  logout,
  refreshToken,
  verifyOtp,
};