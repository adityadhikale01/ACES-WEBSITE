/**
 * Wraps async or sync Express route handlers and forwards any thrown/rejected error to Express error middleware.
 */
export const WrapAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
