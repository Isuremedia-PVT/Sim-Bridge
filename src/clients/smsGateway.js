const { config, isSmsGateConfigured } = require('../config');
const { HttpError, fetchJson } = require('../http');

function getAuthHeaders() {
  if (!isSmsGateConfigured()) {
    throw new HttpError('SMS Gateway credentials (SMSGATE_USER / SMSGATE_PASS) are not configured', 500);
  }
  const encoded = Buffer.from(`${config.smsGate.user}:${config.smsGate.pass}`).toString('base64');
  return {
    'Content-Type': 'application/json',
    Authorization: `Basic ${encoded}`,
  };
}

/**
 * Sends an SMS message through the SMS Gateway API.
 * @param {{ phone: string, message: string }} params
 * @returns {Promise<{ status: number, data: any }>}
 */
function sendSms({ phone, message }) {
  const payload = {
    textMessage: { text: message },
    phoneNumbers: [phone],
  };
  if (config.smsGate.simNumber) {
    payload.simNumber = config.smsGate.simNumber;
  }

  return fetchJson(`${config.smsGate.baseUrl}/messages`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
}

/**
 * Lists all webhooks currently registered on the SMS Gateway account.
 * @returns {Promise<Array<{ id: string, event: string, url: string }>>}
 */
async function listWebhooks() {
  const { data } = await fetchJson(`${config.smsGate.baseUrl}/webhooks`, {
    headers: getAuthHeaders(),
  });
  return Array.isArray(data) ? data : [];
}

/**
 * Registers a single event webhook on the SMS Gateway API.
 * @param {{ event: string, url: string }} webhook
 * @returns {Promise<any>}
 */
async function registerWebhook(webhook) {
  const { data } = await fetchJson(`${config.smsGate.baseUrl}/webhooks`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(webhook),
  });
  return data;
}

module.exports = {
  sendSms,
  listWebhooks,
  registerWebhook,
};
