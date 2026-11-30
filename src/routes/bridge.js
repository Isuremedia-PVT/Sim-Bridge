const crypto = require('node:crypto');
const express = require('express');
const { config, isGhlConfigured } = require('../config');
const { logEvent } = require('../logger');
const { normalizePhone, extractSendPayload } = require('../phone');
const { HttpError } = require('../http');
const { sendSms } = require('../clients/smsGateway');
const { findContactByPhone, addNote, addTags } = require('../clients/ghl');

/**
 * Bounded Set that evicts the oldest key once capacity is reached,
 * preventing unbounded memory growth during long-running test sessions.
 */
const seenReplies = new Set();

function rememberReply(key) {
  if (seenReplies.has(key)) return false;
  if (seenReplies.size >= config.dedupMaxEntries) {
    const oldest = seenReplies.values().next().value;
    seenReplies.delete(oldest);
  }
  seenReplies.add(key);
  return true;
}

function isAuthorized(providedSecret) {
  if (!config.testSecret || typeof providedSecret !== 'string') return false;
  const expectedBuf = Buffer.from(config.testSecret);
  const providedBuf = Buffer.from(providedSecret);
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Processes an inbound SMS reply asynchronously after acknowledging the webhook.
 * Skips non-numeric senders and unknown GHL contacts without creating contacts/notes/tags.
 * @param {Record<string, any>} body
 */
async function processInboundReply(body) {
  const { event, deviceId, payload } = body;
  if (event !== 'sms:received' || !payload) return;

  const dedupKey = `${deviceId || ''}|${payload.phoneNumber || ''}|${payload.receivedAt || ''}|${payload.message || ''}`;
  if (!rememberReply(dedupKey)) {
    logEvent('reply', 'Duplicate reply ignored');
    return;
  }

  const from = normalizePhone(payload.phoneNumber);
  const text = String(payload.message ?? '');
  logEvent('reply', `Received SMS from ${from || payload.phoneNumber || 'unknown'}: "${text}"`);

  if (!from) {
    logEvent('reply', 'Sender is not a numeric phone number — skipping GHL lookup');
    return;
  }

  if (!isGhlConfigured()) {
    logEvent('reply', 'GHL not configured in .env yet — skipping GHL note and tag', undefined, 'warn');
    return;
  }

  const contactId = await findContactByPhone(from);
  if (!contactId) {
    logEvent('reply', `No GHL contact found for ${from} — skipping note and tag`);
    return;
  }

  await addNote(contactId, `SMS reply from ${from}:\n${text}`);
  logEvent('reply', `Note added to GHL contact ${contactId}`);

  await addTags(contactId, [config.replyTag]);
  logEvent('reply', `Tag "${config.replyTag}" added to GHL contact ${contactId}`);
}

const router = express.Router();

router.get('/', (_req, res) => {
  res.send('SimBridge test bridge is running');
});

// Outbound: GoHighLevel workflow -> SMS Gateway -> Android phone
router.post('/send', async (req, res) => {
  if (!isAuthorized(req.query.secret)) {
    logEvent('send', '401 Unauthorized request (invalid or missing ?secret=)', undefined, 'warn');
    return res.status(401).json({ error: 'unauthorized' });
  }

  const body = req.body || {};
  logEvent('ghl-webhook', 'Incoming /send webhook data', body);

  const { phone, name, message } = extractSendPayload(body);
  if (!phone || !message) {
    logEvent('send', '400 Rejected: valid phone and message required', { phone, message }, 'warn');
    return res.status(400).json({ error: 'phone and message required' });
  }

  try {
    const { status, data } = await sendSms({ phone, message });
    logEvent(
      'send',
      `Sent SMS -> ${phone}${name ? ` (${name})` : ''} | text: "${message}" | status ${status} | id ${data?.id || '-'}`,
      data
    );
    return res.status(status).json(data);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const payload = err instanceof HttpError && err.body ? err.body : { error: err.message };
    logEvent('send-error', `Failed (${status}): ${err.message}`, payload, 'error');
    return res.status(status).json(payload);
  }
});

// Inbound: Android phone -> SMS Gateway -> /reply -> GHL note + tag (existing contacts only)
router.post('/reply', (req, res) => {
  // Acknowledge immediately so SMS Gateway does not retry while GHL API calls run.
  res.sendStatus(200);
  const body = req.body || {};
  logEvent('reply-webhook', 'Incoming /reply webhook data', body);

  processInboundReply(body).catch((err) => {
    logEvent('reply-error', err.message, err instanceof HttpError ? err.body : undefined, 'error');
  });
});

// Delivery status: Android phone -> SMS Gateway -> /status
router.post('/status', (req, res) => {
  res.sendStatus(200);
  const body = req.body || {};
  const { event, payload } = body;
  logEvent(
    'status-webhook',
    `${event || 'unknown'} | id ${payload?.messageId || '-'} | phone ${payload?.phoneNumber || '-'}`,
    body
  );
});

module.exports = router;

