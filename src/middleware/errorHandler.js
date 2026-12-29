const multer = require('multer');
const env = require('../config/env');
const { AppError } = require('../utils/apiResponse');

function notFoundHandler(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File size exceeds the maximum allowed limit of ${Math.round(env.upload.maxFileSizeBytes / (1024 * 1024))} MB.`;
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Only one report file may be uploaded at a time using field name "file".';
    } else {
      message = err.message;
    }
  } else if (err.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    message = 'A record with the provided unique value already exists.';
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    statusCode = 404;
    message = 'Referenced resource was not found.';
  } else if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_DATA_TOO_LONG') {
    statusCode = 400;
    message = 'Invalid input format or value length.';
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON payload.';
  }

  if (statusCode >= 500) {
    console.error('[ERROR]', err);
    if (env.isProduction) {
      message = 'Internal server error';
      details = undefined;
    }
  }

  const response = { success: false, message };
  if (details !== undefined) {
    response.details = details;
  }

  res.status(statusCode).json(response);
}

module.exports = { notFoundHandler, errorHandler };
