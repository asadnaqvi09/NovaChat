const Joi = require('joi');
const { STATUS_TYPES, STATUS_PRIVACY } = require('../../models/StatusUpdate');

const objectId = Joi.string().hex().length(24);

const createStatusSchema = Joi.object({
  type: Joi.string()
    .valid(...STATUS_TYPES)
    .required(),
  text: Joi.when('type', {
    is: 'text',
    then: Joi.string().trim().min(1).max(700).required(),
    otherwise: Joi.string().trim().max(700).allow('').optional(),
  }),
  backgroundColor: Joi.string()
    .trim()
    .pattern(/^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/)
    .optional(),
  mediaAttachmentId: Joi.when('type', {
    is: 'image',
    then: objectId.required(),
    otherwise: objectId.optional().allow(null, ''),
  }),
  privacy: Joi.string()
    .valid(...STATUS_PRIVACY)
    .default('contacts'),
});

const statusIdParamSchema = Joi.object({
  id: objectId.required(),
});

const userIdParamSchema = Joi.object({
  userId: objectId.required(),
});

module.exports = {
  createStatusSchema,
  statusIdParamSchema,
  userIdParamSchema,
};
