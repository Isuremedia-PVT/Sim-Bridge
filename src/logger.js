const fs = require('node:fs');
const { config } = require('./config');

/**
 * Writes a timestamped log entry to stdout/stderr and appends it to events.log.
 * @param {string} tag - Short category label (e.g. 'send', 'reply', 'status-webhook').
 * @param {string} summary - Human-readable event summary.
 * @param {unknown} [data] - Optional structured payload to serialize as JSON.
 * @param {'info'|'warn'|'error'} [level='info'] - Output stream level.
 */
function logEvent(tag, summary, data, level = 'info') {
  const ts = new Date().toISOString();
  const line = `[${ts}] [${tag}] ${summary}`;
  const writer = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;

  writer(line);

  let block = `${line}\n`;
  if (data !== undefined) {
    const formatted = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    writer(formatted);
    block += `${formatted}\n`;
  }

  fs.appendFile(config.logFile, block, (err) => {
    if (err) console.error(`[${ts}] [log-error] Failed writing events.log: ${err.message}`);
  });
}

module.exports = { logEvent };

