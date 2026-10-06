const jwt = require("jsonwebtoken");

const getJwtSecret = (type = "access") => {
  if (type === "refresh") return process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
  return process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
};

const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    getJwtSecret("access"),
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m",
      issuer: "ticketing-system",
    }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tokenType: "refresh",
    },
    getJwtSecret("refresh"),
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRES || "7d",
      issuer: "ticketing-system",
    }
  );

const verifyAccessToken = (token) =>
  jwt.verify(token, getJwtSecret("access"));

const verifyRefreshToken = (token) =>
  jwt.verify(token, getJwtSecret("refresh"));

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};