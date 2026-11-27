export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode;
  let message = err.message || 'Internal Server Error';

  if (err.name === 'MulterError') {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Uploaded file is too large. Please ensure your file respects the maximum size limit.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = `Unexpected upload field: "${err.field}". Please select a valid image or media file.`;
    } else {
      message = `File upload failed: ${err.message}`;
    }
  } else if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    statusCode = 400;
    message = 'Invalid JSON request payload. Please verify the submitted form data.';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid identifier format for "${err.path || 'id'}".`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    const details = Object.values(err.errors || {}).map((e) => e.message);
    message = details.length > 0 ? details.join(', ') : 'Database validation failed.';
  } else if (err.code === 11000) {
    statusCode = 409;
    const dupFields = Object.keys(err.keyPattern || err.keyValue || {});
    const fieldName = dupFields.length > 0 ? dupFields[0] : 'record';
    message = `An entry with this ${fieldName} already exists.`;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your admin session is invalid or expired. Please sign in again.';
  } else if (!statusCode) {
    statusCode = res.statusCode !== 200 ? res.statusCode : 500;
  }

  if (process.env.NODE_ENV !== 'test' && statusCode >= 500) {
    console.error('[Error Details]:', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

export const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Resource not found: ${req.method} ${req.originalUrl}`,
  });
};
