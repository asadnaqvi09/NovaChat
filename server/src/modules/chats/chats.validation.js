const Joi = require('joi');

const objectId = Joi.string().hex().length(24);

const listChatsQuerySchema = Joi.object({
  filter: Joi.string().valid('active', 'archived').default('active'),
});

const createChatSchema = Joi.object({
  type: Joi.string().valid('direct').required(),
  userId: objectId.required(),
});

const chatIdParamSchema = Joi.object({
  id: objectId.required(),
});

const muteChatSchema = Joi.object({
  mutedUntil: Joi.date().iso().allow(null).optional(),
  durationHours: Joi.number().integer().min(1).max(24 * 365).optional(),
})
  .oxor('mutedUntil', 'durationHours')
  .messages({
    'object.oxor': 'Provide mutedUntil or durationHours, not both',
  });

module.exports = {
  listChatsQuerySchema,
  createChatSchema,
  chatIdParamSchema,
  muteChatSchema,
};
