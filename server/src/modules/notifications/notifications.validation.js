const Joi = require('joi');

const objectId = Joi.string().hex().length(24);

const registerTokenSchema = Joi.object({
  pushToken: Joi.string().trim().min(8).max(512).required(),
  platform: Joi.string().valid('ios', 'android', 'web', 'unknown').optional(),
});

const clearTokenSchema = Joi.object({
  deviceId: objectId.optional(),
}).unknown(false);

const updatePreferencesSchema = Joi.object({
  messagePushEnabled: Joi.boolean().optional(),
  callPushEnabled: Joi.boolean().optional(),
  showMessagePreview: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'Provide at least one preference field',
  });

module.exports = {
  registerTokenSchema,
  clearTokenSchema,
  updatePreferencesSchema,
};
