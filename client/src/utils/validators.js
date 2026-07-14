export function isValidOtp(otp) {
  return /^\d{6}$/.test(String(otp || '').trim());
}

export function isValidDisplayName(name) {
  const trimmed = String(name || '').trim();
  return trimmed.length >= 1 && trimmed.length <= 25;
}

export function isValidPhoneDigits(digits) {
  const cleaned = String(digits || '').replace(/\D/g, '');
  return cleaned.length >= 7 && cleaned.length <= 15;
}

export default {
  isValidOtp,
  isValidDisplayName,
  isValidPhoneDigits,
};
