const authService = require("./auth.service");
const { disconnectUserSockets } = require("../../utils/ticketSockets");
const {
  validateRegister,
  validateLogin,
  validateEmailOtp,
  validatePhoneOtp,
  validateForgotPassword,
  validateResetPassword,
  validateRefreshToken,
} = require("./auth.validator");

const handleError = (err, res, label) => {
  if (err.code === 11000) {
    return res.status(409).json({ message: "Email or phone already registered" });
  }

  if (err.status) {
    return res.status(err.status).json({
      message: err.message,
      ...(err.remainingAttempts !== undefined ? { remainingAttempts: err.remainingAttempts } : {}),
    });
  }

  console.error(`${label} error:`, err);
  res.status(500).json({ message: "Server error" });
};

const register = async (req, res) => {
  const error = validateRegister(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (err) {
    handleError(err, res, "Register");
  }
};

const verifyEmailOtp = async (req, res) => {
  const error = validateEmailOtp(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.verifyEmailOtp(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "VerifyEmailOtp");
  }
};

const verifyPhoneOtp = async (req, res) => {
  const error = validatePhoneOtp(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.verifyPhoneOtp(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "VerifyPhoneOtp");
  }
};

const login = async (req, res) => {
  const error = validateLogin(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.login(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "Login");
  }
};

const sendLoginOtp = async (req, res) => {
  const type = "email";

  try {
    const result = await authService.sendLoginOtp({ email: req.body.email, type });
    res.json(result);
  } catch (err) {
    handleError(err, res, "SendLoginOtp");
  }
};

const sendPhoneLoginOtp = async (req, res) => {
  const type = "phone";

  try {
    const result = await authService.sendLoginOtp({ phone: req.body.phone, type });
    res.json(result);
  } catch (err) {
    handleError(err, res, "SendPhoneLoginOtp");
  }
};

const loginWithEmailOtp = async (req, res) => {
  const error = validateEmailOtp(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.loginWithEmailOtp(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "LoginWithEmailOtp");
  }
};

const loginWithPhoneOtp = async (req, res) => {
  const error = validatePhoneOtp(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.loginWithPhoneOtp(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "LoginWithPhoneOtp");
  }
};

const forgotPassword = async (req, res) => {
  const error = validateForgotPassword(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.forgotPassword(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "ForgotPassword");
  }
};

const resetPassword = async (req, res) => {
  const error = validateResetPassword(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.resetPassword(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "ResetPassword");
  }
};

const resendOtp = async (req, res) => {
  try {
    const result = await authService.resendOtp(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "ResendOtp");
  }
};

const logout = async (req, res) => {
  try {
    const result = await authService.logout(req.user._id);
    disconnectUserSockets(req.user._id);
    res.json(result);
  } catch (err) {
    handleError(err, res, "Logout");
  }
};

const refresh = async (req, res) => {
  const error = validateRefreshToken(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await authService.refreshToken(req.body);
    res.json(result);
  } catch (err) {
    handleError(err, res, "Refresh");
  }
};

module.exports = {
  register,
  verifyEmailOtp,
  verifyPhoneOtp,
  login,
  sendLoginOtp,
  sendPhoneLoginOtp,
  loginWithEmailOtp,
  loginWithPhoneOtp,
  forgotPassword,
  resetPassword,
  resendOtp,
  logout,
  refresh,
};