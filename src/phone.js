/**
 * Normalizes a phone number into E.164 format.
 * Converts local leading-zero numbers (e.g. `089797 62297`) to `+91...`
 * and filters out short/alphanumeric sender IDs (e.g. `AW-AIRTEL-P`).
 * @param {unknown} input
 * @returns {string|null}
 */
function normalizePhone(input) {
  if (!input) return null;
  const cleaned = String(input).replace(/[^\d+]/g, '');
  if (!cleaned) return null;

  const normalized = cleaned.startsWith('0')
    ? `+91${cleaned.slice(1)}`
    : cleaned.startsWith('+')
      ? cleaned
      : `+${cleaned}`;

  // Reject short codes or alphanumeric promo IDs whose stripped digits are < 8 digits.
  const digits = normalized.slice(1);
  if (!/^\d{8,15}$/.test(digits)) return null;

  return normalized;
}

/**
 * Extracts and normalizes `phone`, `name`, and `message` from a GHL webhook body.
 * Supports both top-level keys and case-insensitive `customData` keys.
 * @param {Record<string, any>} body
 * @returns {{ phone: string|null, name: string, message: string|null }}
 */
function extractSendPayload(body = {}) {
  const custom = Object.fromEntries(
    Object.entries(body.customData || {}).map(([k, v]) => [String(k).trim().toLowerCase(), v])
  );

  const rawPhone =
    custom.phone ??
    custom.phone_no ??
    custom.phonenumber ??
    custom['phone no.'] ??
    body.phone;

  const name = String(
    custom.name ?? body.name ?? body.first_name ?? body.full_name ?? ''
  ).trim();

  let message = custom.message ?? body.message ?? null;
  if (message !== null && message !== undefined) {
    message = String(message);
    if (name) {
      message = message.replace(/\{\{?\s*name\s*\}\}?/gi, name);
    }
    message = message.trim();
  }

  return {
    phone: normalizePhone(rawPhone),
    name,
    message: message || null,
  };
}

module.exports = { normalizePhone, extractSendPayload };

