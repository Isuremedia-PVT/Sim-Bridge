const { config } = require('./config');

/**
 * Represents a non-2xx HTTP response or transport failure from an upstream API.
 */
class HttpError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   * @param {unknown} [body]
   */
  constructor(message, status, body = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

/**
 * Executes an HTTP request with an AbortController timeout and safe JSON parsing.
 * Throws HttpError on non-2xx responses, timeouts, or network errors.
 * @param {string} url
 * @param {RequestInit} [options={}]
 * @param {number} [timeoutMs=config.httpTimeoutMs]
 * @returns {Promise<{ status: number, data: any }>}
 */
async function fetchJson(url, options = {}, timeoutMs = config.httpTimeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new HttpError(`Request timed out after ${timeoutMs}ms`, 504);
    }
    throw new HttpError(`Network error: ${err.message}`, 502);
  } finally {
    clearTimeout(timer);
  }

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = { raw };
    }
  }

  if (!response.ok) {
    throw new HttpError(
      `Upstream HTTP ${response.status}: ${raw || response.statusText}`,
      response.status,
      data
    );
  }

  return { status: response.status, data };
}

module.exports = { HttpError, fetchJson };

