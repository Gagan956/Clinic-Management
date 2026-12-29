const { AppError } = require('../utils/apiResponse');

function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message.replace(/"/g, ''),
      }));
      return next(new AppError(400, 'Validation failed.', details));
    }

    req[property] = value;
    return next();
  };
}

module.exports = validate;
