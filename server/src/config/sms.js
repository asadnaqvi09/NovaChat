const config = require('./index');
const logger = require('../utils/logger');

let twilioClient = null;

function isSmsConfigured() {
  return Boolean(
    config.twilio.accountSid && config.twilio.authToken && config.twilio.fromNumber,
  );
}

function getTwilioClient() {
  if (twilioClient) return twilioClient;
  if (!isSmsConfigured()) return null;
  const twilio = require('twilio');
  twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);
  return twilioClient;
}

async function sendOtpSms(phoneE164, otpCode) {
  try {
    if (!isSmsConfigured()) {
      logger.warn('SMS provider not configured — OTP not sent via Twilio', {
        phone: phoneE164.replace(/.(?=.{4})/g, '*'),
        channel: 'dev',
      });
      return { delivered: false, channel: 'dev' };
    }

    const client = getTwilioClient();
    await client.messages.create({
      to: phoneE164,
      from: config.twilio.fromNumber,
      body: `Your NovaChat code is ${otpCode}. It expires in ${Math.floor(config.otp.ttlSeconds / 60)} minutes.`,
    });

    logger.info('OTP SMS queued', {
      phone: phoneE164.replace(/.(?=.{4})/g, '*'),
      channel: 'twilio',
    });
    return { delivered: true, channel: 'twilio' };
  } catch (error) {
    logger.error('Failed to send OTP SMS', { message: error.message });
    throw error;
  }
}

module.exports = { sendOtpSms, isSmsConfigured };
