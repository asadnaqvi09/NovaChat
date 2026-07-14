import { parsePhoneNumberFromString } from 'libphonenumber-js';

export function normalizePhoneInput(nationalNumber, dialCode, defaultCountry = 'US') {
  const digits = String(nationalNumber || '').replace(/\D/g, '');
  if (!digits) return null;

  const withPlus = dialCode
    ? `+${String(dialCode).replace(/\D/g, '')}${digits}`
    : digits;

  const parsed = withPlus.startsWith('+')
    ? parsePhoneNumberFromString(withPlus)
    : parsePhoneNumberFromString(withPlus, defaultCountry);

  if (!parsed || !parsed.isValid()) return null;
  return parsed.format('E.164');
}

export function formatPhoneDisplay(e164) {
  try {
    const parsed = parsePhoneNumberFromString(e164);
    if (!parsed) return e164;
    return parsed.formatInternational();
  } catch {
    return e164;
  }
}

export function formatNationalInput(value) {
  return String(value || '').replace(/[^\d\s()-]/g, '').slice(0, 18);
}

export default {
  normalizePhoneInput,
  formatPhoneDisplay,
  formatNationalInput,
};
