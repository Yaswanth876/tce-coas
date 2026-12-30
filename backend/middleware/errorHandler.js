const { randomUUID } = require('node:crypto');

function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500
    ? err.status : ['SequelizeValidationError', 'SequelizeUniqueConstraintError'].includes(err.name) ? 400 : 500;
  const requestId = randomUUID();
  if (status >= 500) console.error(JSON.stringify({
    event: 'request_failed', status, requestId, route: req.route?.path || 'unmatched', method: req.method
  }));
  if (res.headersSent) return res.destroy();
  const messages = { 400: 'Invalid input', 403: 'Access denied', 404: 'Not found', 413: 'Request too large' };
  res.status(status).json({ error: messages[status] || 'Request failed', requestId });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Not found' });
}
module.exports = { errorHandler, notFoundHandler };
