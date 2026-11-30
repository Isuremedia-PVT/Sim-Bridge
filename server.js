const express = require('express');
const { config, getMissingEnvVars } = require('./src/config');
const { logEvent } = require('./src/logger');
const bridgeRouter = require('./src/routes/bridge');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(bridgeRouter);

// Handle malformed JSON payloads cleanly instead of returning HTML stack traces.
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    logEvent('http-error', `400 Invalid JSON on ${req.method} ${req.path}: ${err.message}`, undefined, 'warn');
    return res.status(400).json({ error: 'invalid JSON body' });
  }
  return next(err);
});

// Fallback Express error handler.
app.use((err, req, res, _next) => {
  logEvent('server-error', `${req.method} ${req.path}: ${err.message}`, undefined, 'error');
  res.status(500).json({ error: 'internal server error' });
});

const server = app.listen(config.port, () => {
  const missing = getMissingEnvVars();
  logEvent('startup', `SimBridge test bridge listening on :${config.port}`);
  if (missing.length > 0) {
    logEvent('startup', `Missing .env variables: ${missing.join(', ')}`, undefined, 'warn');
  }
});

function shutdown(signal) {
  logEvent('shutdown', `Received ${signal}, closing HTTP server...`);
  server.close(() => {
    logEvent('shutdown', 'Server closed cleanly');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  logEvent('unhandled-rejection', message, undefined, 'error');
});
