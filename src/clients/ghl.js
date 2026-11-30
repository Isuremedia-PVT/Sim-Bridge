const { config } = require('../config');
const { fetchJson } = require('../http');

function getGhlHeaders() {
  return {
    Authorization: `Bearer ${config.ghl.token}`,
    Version: config.ghl.apiVersion,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

/**
 * Executes a GoHighLevel REST request against the LeadConnector v2 API.
 * @param {string} endpoint
 * @param {RequestInit} [options={}]
 * @returns {Promise<any>}
 */
async function ghlRequest(endpoint, options = {}) {
  const { data } = await fetchJson(`${config.ghl.apiUrl}${endpoint}`, {
    ...options,
    headers: { ...getGhlHeaders(), ...(options.headers || {}) },
  });
  return data;
}

/**
 * Looks up an existing GHL contact ID by phone number. Returns null if not found.
 * @param {string} phone - E.164 phone number.
 * @returns {Promise<string|null>}
 */
async function findContactByPhone(phone) {
  const query = new URLSearchParams({
    locationId: config.ghl.locationId,
    number: phone,
  });
  const data = await ghlRequest(`/contacts/search/duplicate?${query.toString()}`);
  return data?.contact?.id || null;
}

/**
 * Adds a text note to an existing GHL contact.
 * @param {string} contactId
 * @param {string} body
 * @returns {Promise<any>}
 */
function addNote(contactId, body) {
  return ghlRequest(`/contacts/${encodeURIComponent(contactId)}/notes`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

/**
 * Adds one or more tags to an existing GHL contact.
 * @param {string} contactId
 * @param {string[]} tags
 * @returns {Promise<any>}
 */
function addTags(contactId, tags) {
  return ghlRequest(`/contacts/${encodeURIComponent(contactId)}/tags`, {
    method: 'POST',
    body: JSON.stringify({ tags }),
  });
}

module.exports = {
  findContactByPhone,
  addNote,
  addTags,
};

