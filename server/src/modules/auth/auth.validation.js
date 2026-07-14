const Joi = require('joi');

const requestOtpSchema = Joi.object({
  phone: Joi.string().trim().min(5).max(20).required(),
  defaultCountry: Joi.string().trim().length(2).uppercase().optional(),
});

const verifyOtpSchema = Joi.object({
  phone: Joi.string().trim().min(5).max(20).required(),
  otp: Joi.string().trim().pattern(/^\d{6}$/).required().messages({
    'string.pattern.base': 'OTP must be a 6-digit code',
  }),
  defaultCountry: Joi.string().trim().length(2).uppercase().optional(),
  device: Joi.object({
    platform: Joi.string().valid('ios', 'android', 'web', 'unknown').optional(),
    pushToken: Joi.string().allow(null, '').optional(),
    appVersion: Joi.string().allow(null, '').optional(),
    deviceName: Joi.string().allow(null, '').max(80).optional(),
  }).default({}),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().trim().required(),
});

const completeProfileSchema = Joi.object({
  displayName: Joi.string().trim().min(1).max(25).required(),
  aboutText: Joi.string().trim().allow('').max(140).optional(),
  avatarColor: Joi.string()
    .trim()
    .pattern(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

module.exports = {
  requestOtpSchema,
  verifyOtpSchema,
  refreshTokenSchema,
  completeProfileSchema,
};
