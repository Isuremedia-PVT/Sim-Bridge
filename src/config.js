const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const DEFAULT_SMSGATE_URL = 'https://api.sms-gate.app/3rdparty/v1';
const DEFAULT_GHL_API_URL = 'https://services.leadconnectorhq.com';

/**
 * Parses an optional dual-SIM slot selection (`1` or `2`).
 * Returns null when unset so the device uses its OS default SIM.
 * @param {string|undefined} value
 * @returns {1|2|null}
 */
function parseSimNumber(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return null;
  if (trimmed === '1' || trimmed === '2') return Number(trimmed);
  throw new Error(`Invalid SMSGATE_SIM_NUMBER "${trimmed}": must be 1, 2, or empty`);
}

const config = {
  port: Number(process.env.PORT) || 3000,
  testSecret: process.env.TEST_SECRET || '',
  replyTag: 'Android message reply',
  httpTimeoutMs: 15_000,
  dedupMaxEntries: 5_000,
  logFile: path.resolve(__dirname, '..', 'events.log'),

  smsGate: {
    baseUrl: (process.env.SMSGATE_URL || DEFAULT_SMSGATE_URL).replace(/\/+$/, ''),
    user: process.env.SMSGATE_USER || '',
    pass: process.env.SMSGATE_PASS || '',
    simNumber: parseSimNumber(process.env.SMSGATE_SIM_NUMBER),
  },

  ghl: {
    apiUrl: DEFAULT_GHL_API_URL,
    apiVersion: '2021-07-28',
    token: process.env.GHL_TOKEN || '',
    locationId: process.env.GHL_LOCATION_ID || '',
  },
};

/**
 * Returns true when GoHighLevel credentials are populated (not placeholders).
 * @returns {boolean}
 */
function isGhlConfigured() {
  return Boolean(
    config.ghl.token &&
      config.ghl.token !== 'pit-xxxxxxxx' &&
      config.ghl.locationId
  );
}

/**
 * Returns true when SMS Gateway Cloud Server credentials are populated.
 * @returns {boolean}
 */
function isSmsGateConfigured() {
  return Boolean(config.smsGate.user && config.smsGate.pass);
}

/**
 * Returns a list of required environment variable names that are unset.
 * @returns {string[]}
 */
function getMissingEnvVars() {
  const missing = [];
  if (!config.smsGate.user) missing.push('SMSGATE_USER');
  if (!config.smsGate.pass) missing.push('SMSGATE_PASS');
  if (!config.ghl.token || config.ghl.token === 'pit-xxxxxxxx') missing.push('GHL_TOKEN');
  if (!config.ghl.locationId) missing.push('GHL_LOCATION_ID');
  if (!config.testSecret) missing.push('TEST_SECRET');
  return missing;
}

module.exports = {
  config,
  isGhlConfigured,
  isSmsGateConfigured,
  getMissingEnvVars,
};

