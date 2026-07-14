const crypto = require('crypto');
const config = require('../config');

function generateOtpCode(length = 6) {
  const max = 10 ** length;
  const num = crypto.randomInt(0, max);
  return String(num).padStart(length, '0');
}

function hashOtp(otp) {
  const salt = config.otp.salt;
  return crypto.createHash('sha256').update(`${otp}:${salt}`).digest('hex');
}

function compareOtp(otp, hash) {
  const computed = hashOtp(otp);
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(hash));
  } catch {
    return false;
  }
}

module.exports = { generateOtpCode, hashOtp, compareOtp };
