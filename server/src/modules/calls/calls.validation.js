const Joi = require('joi');
const { CALL_TYPES } = require('./calls.constants');

const objectId = Joi.string().hex().length(24);

const createCallSchema = Joi.object({
  chatId: objectId.required(),
  type: Joi.string()
    .valid(...CALL_TYPES)
    .default('voice'),
});

const callIdParamSchema = Joi.object({
  id: objectId.required(),
});

const historyQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(40),
});

const patchCallSchema = Joi.object({
  action: Joi.string().valid('accept', 'decline', 'end').required(),
  reason: Joi.string().trim().max(64).optional(),
});

module.exports = {
  createCallSchema,
  callIdParamSchema,
  historyQuerySchema,
  patchCallSchema,
};
