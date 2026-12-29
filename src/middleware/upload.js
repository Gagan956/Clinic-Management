
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { AppError } = require('../utils/apiResponse');

// Upload configuration from .env
const UPLOAD_DIR = path.resolve(
  process.cwd(),
  process.env.UPLOAD_DIR || 'uploads'
);

const MAX_FILE_SIZE_BYTES =
  (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024;

const ALLOWED_TYPES = new Map([
  ['application/pdf', ['.pdf']],
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
]);

// Create upload directory if it doesn't exist
function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

ensureUploadDir();

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDir();
    cb(null, UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${crypto.randomUUID()}${ext}`;
    cb(null, uniqueName);
  },
});

// Validate file type and extension
function fileFilter(req, file, cb) {
  const allowedExts = ALLOWED_TYPES.get(file.mimetype);
  const ext = path.extname(file.originalname).toLowerCase();

  if (!allowedExts || !allowedExts.includes(ext)) {
    return cb(
      new AppError(
        400,
        'Invalid file type. Only PDF, JPG/JPEG, and PNG files are allowed.'
      ),
      false
    );
  }

  return cb(null, true);
}

// Upload a single medical report
const uploadSingleReport = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
}).single('file');

// Safely resolve uploaded file path
function resolveSafeUploadPath(storedFilename) {
  const safeName = path.basename(storedFilename);
  const resolved = path.resolve(UPLOAD_DIR, safeName);

  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new AppError(400, 'Invalid file path.');
  }

  return resolved;
}

module.exports = {
  uploadSingleReport,
  resolveSafeUploadPath,
  ensureUploadDir,
};
