
const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/apiResponse');

const JWT_SECRET = process.env.JWT_SECRET;

/**
 * Authenticate user using JWT
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(
      new AppError(
        401,
        'Authentication required. Please provide a Bearer token.'
      )
    );
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return next(new AppError(401, 'Authentication token is missing.'));
  }

  if (!JWT_SECRET) {
    return next(
      new AppError(500, 'JWT_SECRET is not configured on the server.')
    );
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(
        new AppError(401, 'Authentication token has expired.')
      );
    }

    return next(new AppError(401, 'Invalid authentication token.'));
  }
}

/**
 * Authorize user based on role
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          'You do not have permission to perform this action.'
        )
      );
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
