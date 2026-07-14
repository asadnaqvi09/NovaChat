const crypto = require('crypto');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const ApiError = require('./ApiError');

function normalizeToE164(phone, defaultCountry = 'US') {
  if (!phone || typeof phone !== 'string') {
    throw new ApiError(400, 'Phone number is required', 'INVALID_PHONE');
  }

  const trimmed = phone.trim();
  const parsed = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, defaultCountry);

  if (!parsed || !parsed.isValid()) {
    throw new ApiError(400, 'Invalid phone number', 'INVALID_PHONE');
  }

  return parsed.format('E.164');
}

function maskPhoneNumber(e164) {
  if (!e164 || e164.length < 6) return '****';
  return `${e164.slice(0, 3)}***${e164.slice(-4)}`;
}

function hashPhoneNumber(e164) {
  if (!e164 || typeof e164 !== 'string') {
    throw new ApiError(400, 'Phone number is required', 'INVALID_PHONE');
  }
  return crypto.createHash('sha256').update(e164.trim()).digest('hex');
}

module.exports = { normalizeToE164, maskPhoneNumber, hashPhoneNumber };
