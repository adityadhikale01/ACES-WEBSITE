import mongoose from 'mongoose';
import { AppError } from './AppError.js';

/**
 * Formats Joi ValidationError details into clean, human-readable text.
 */
export function formatJoiErrorMessage(error) {
  if (!error || !Array.isArray(error.details)) {
    return 'Validation failed. Please check all submitted fields.';
  }
  return error.details
    .map((d) => d.message.replace(/^"([^"]+)"\s*/, (_, field) => `${field} `))
    .join(', ');
}

/**
 * Express middleware factory wrapping a Joi schema against req.body.
 * Supports either a transform function or `{ transform, noDefaults }` options.
 * Always set `noDefaults: true` on partial PUT/PATCH update routes so omitted fields never get overwritten with schema defaults.
 */
export function validateBody(schema, optionsOrTransform) {
  const options =
    typeof optionsOrTransform === 'function'
      ? { transform: optionsOrTransform, noDefaults: false }
      : optionsOrTransform || {};

  return (req, res, next) => {
    const rawInput = options.transform ? options.transform(req.body, req) : req.body;
    const { error, value } = schema.validate(rawInput || {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
      noDefaults: Boolean(options.noDefaults),
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: formatJoiErrorMessage(error),
        errors: error.details.map((d) => ({
          field: d.path.join('.'),
          message: d.message.replace(/^"([^"]+)"\s*/, (_, field) => `${field} `),
        })),
      });
    }

    req.validatedBody = value;
    next();
  };
}

/**
 * Validates that route parameters (e.g. :id, :eventId) are valid MongoDB ObjectIds.
 */
export function validateObjectIdParam(...paramNames) {
  const names = paramNames.length > 0 ? paramNames : ['id'];
  return (req, res, next) => {
    for (const name of names) {
      const value = req.params?.[name];
      if (value && !mongoose.Types.ObjectId.isValid(value)) {
        return next(new AppError(`Invalid ${name} format: "${value}".`, 400));
      }
    }
    next();
  };
}
