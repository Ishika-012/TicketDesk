const crypto = require("crypto");

const getEncryptionKey = () => {
  const encodedKey = process.env.OTP_ENCRYPTION_KEY || "";
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32 || key.toString("base64") !== encodedKey) {
    throw new Error("OTP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
};

const isOtpEncryptionConfigured = () => {
  try {
    getEncryptionKey();
    return true;
  } catch {
    return false;
  }
};

const encryptOtp = (otp) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(otp), "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
};

const decryptOtp = ({ iv, authTag, ciphertext }) => {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
};

module.exports = { encryptOtp, decryptOtp, isOtpEncryptionConfigured };
