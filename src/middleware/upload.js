const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { AppError } = require('../utils/apiResponse');

const ALLOWED_TYPES = new Map([
  ['application/pdf', ['.pdf']],
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
]);

function ensureUploadDir() {
  if (!fs.existsSync(env.upload.dir)) {
    fs.mkdirSync(env.upload.dir, { recursive: true });
  }
}

ensureUploadDir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDir();
    cb(null, env.upload.dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${crypto.randomUUID()}${ext}`;
    cb(null, uniqueName);
  },
});

function fileFilter(req, file, cb) {
  const allowedExts = ALLOWED_TYPES.get(file.mimetype);
  const ext = path.extname(file.originalname).toLowerCase();

  if (!allowedExts || !allowedExts.includes(ext)) {
    return cb(
      new AppError(400, 'Invalid file type. Only PDF, JPG/JPEG, and PNG files are allowed.'),
      false
    );
  }

  return cb(null, true);
}

const uploadSingleReport = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.upload.maxFileSizeBytes,
    files: 1,
  },
}).single('file');

function resolveSafeUploadPath(storedFilename) {
  const safeName = path.basename(storedFilename);
  const resolved = path.resolve(env.upload.dir, safeName);
  if (!resolved.startsWith(path.resolve(env.upload.dir) + path.sep)) {
    throw new AppError(400, 'Invalid file path.');
  }
  return resolved;
}

module.exports = { uploadSingleReport, resolveSafeUploadPath, ensureUploadDir };
