const crypto = require("crypto");
const fs = require("fs");
const multer = require("multer");
const { uploadOptions } = require("../modules/ticket");

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, uploadOptions.directory),
  filename: (req, file, callback) => callback(null, `${crypto.randomUUID()}${file.originalname.match(/\.[^.]+$/)?.[0].toLowerCase() || ""}`),
});

const upload = multer({
  storage,
  limits: {
    files: uploadOptions.maxFiles,
    fileSize: uploadOptions.maxFileSize,
  },
  fileFilter: (req, file, callback) => {
    const extension = file.originalname.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (!extension || uploadOptions.allowedTypes[extension] !== file.mimetype) {
      callback(new Error("Attachments must be PDF, PNG, JPG, JPEG, or TXT files with a matching file type."));
      return;
    }
    callback(null, true);
  },
});

const verifyFileSignature = async (file) => {
  const handle = await fs.promises.open(file.path, "r");
  try {
    const sample = Buffer.alloc(16);
    const { bytesRead } = await handle.read(sample, 0, sample.length, 0);
    const bytes = sample.subarray(0, bytesRead);
    const extension = file.originalname.match(/\.[^.]+$/)?.[0].toLowerCase();

    if (extension === ".pdf") return bytes.subarray(0, 5).toString() === "%PDF-";
    if (extension === ".png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (extension === ".jpg" || extension === ".jpeg") {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (extension === ".txt") {
      if (bytes.includes(0)) return false;
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  } finally {
    await handle.close();
  }
};

const uploadTicketFiles = (req, res, next) => {
  upload.array("attachments", uploadOptions.maxFiles)(req, res, async (error) => {
    if (error) {
      if (req.files?.length) {
        req.files.forEach((file) => {
          fs.promises.unlink(file.path).catch((cleanupError) => {
            if (cleanupError.code !== "ENOENT") console.error("Upload cleanup failed:", cleanupError);
          });
        });
      }
      const status = error instanceof multer.MulterError ? 400 : 415;
      return res.status(status).json({ message: error.message });
    }

    try {
      const signaturesMatch = await Promise.all((req.files || []).map(verifyFileSignature));
      if (signaturesMatch.some((matches) => !matches)) {
        req.files.forEach((file) => {
          fs.promises.unlink(file.path).catch((cleanupError) => {
            if (cleanupError.code !== "ENOENT") console.error("Upload cleanup failed:", cleanupError);
          });
        });
        return res.status(415).json({ message: "Attachment file contents do not match their declared types." });
      }
      return next();
    } catch (verificationError) {
      req.files?.forEach((file) => {
        fs.promises.unlink(file.path).catch((cleanupError) => {
          if (cleanupError.code !== "ENOENT") console.error("Upload cleanup failed:", cleanupError);
        });
      });
      console.error("Attachment type verification failed:", verificationError);
      return res.status(500).json({ message: "Could not validate attachment contents" });
    }
  });
};

module.exports = { uploadTicketFiles, verifyFileSignature };
