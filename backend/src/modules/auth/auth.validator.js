const validator = require("validator");

const normalizeEmail = (value = "") => value.trim().toLowerCase();
const normalizePhone = (value = "") => value.trim();

const isStrongPassword = (password) =>
  validator.isStrongPassword(password, {
    minLength: 8,
    minLowercase: 1,
    minUppercase: 1,
    minNumbers: 1,
    minSymbols: 0,
  });

const validateRegister = ({ fullName, email, phone, password } = {}) => {
  if (!fullName || !email || !phone || !password) {
    return "All fields are required";
  }

  if ([fullName, email, phone, password].some((value) => typeof value !== "string")) {
    return "Invalid input";
  }

  if (fullName.trim().length < 2) {
    return "Full name must be at least 2 characters";
  }

  if (!validator.isEmail(normalizeEmail(email))) {
    return "Invalid email format";
  }

  if (!validator.isMobilePhone(normalizePhone(phone), ["en-IN", "en-US"])) {
    return "Invalid phone number";
  }

  if (!isStrongPassword(password)) {
    return "Password must be 8+ characters with uppercase, lowercase and a number";
  }

  return null;
};

const validateLogin = ({ email, password } = {}) => {
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return "Email and password are required";
  }

  if (!validator.isEmail(normalizeEmail(email))) {
    return "Invalid email format";
  }

  return null;
};

const validateEmailOtp = ({ email, otp } = {}) => {
  if (!email || !otp) return "Email and OTP are required";
  if (!validator.isEmail(normalizeEmail(email))) return "Invalid email format";
  if (!/^[0-9]{6}$/.test(String(otp).trim())) return "OTP must be a 6-digit number";
  return null;
};

const validatePhoneOtp = ({ phone, otp } = {}) => {
  if (!phone || !otp) return "Phone number and OTP are required";
  if (!validator.isMobilePhone(normalizePhone(phone), ["en-IN", "en-US"])) return "Invalid phone number";
  if (!/^[0-9]{6}$/.test(String(otp).trim())) return "OTP must be a 6-digit number";
  return null;
};

const validateForgotPassword = ({ email } = {}) => {
  if (!email) return "Email is required";
  if (!validator.isEmail(normalizeEmail(email))) return "Invalid email format";
  return null;
};

const validateResetPassword = ({ email, otp, password } = {}) => {
  if (!email || !otp || !password) return "Email, OTP and new password are required";
  if (!validator.isEmail(normalizeEmail(email))) return "Invalid email format";
  if (!/^[0-9]{6}$/.test(String(otp).trim())) return "OTP must be a 6-digit number";
  if (!isStrongPassword(password)) {
    return "Password must be 8+ characters with uppercase, lowercase and a number";
  }
  return null;
};

const validateRefreshToken = ({ refreshToken } = {}) => {
  if (!refreshToken || typeof refreshToken !== "string") return "Refresh token is required";
  return null;
};

module.exports = {
  validateRegister,
  validateLogin,
  validateEmailOtp,
  validatePhoneOtp,
  validateForgotPassword,
  validateResetPassword,
  validateRefreshToken,
};