function errorHandler(err, req, res, _next) {
  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error('[API ERROR]', err);
  }
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
    code: err.code || 'SERVER_ERROR',
    ...(err.details ? { details: err.details } : {})
  });
}

module.exports = { errorHandler };
