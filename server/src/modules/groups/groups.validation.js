const Joi = require('joi');

const objectId = Joi.string().hex().length(24);

const createGroupSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60).required(),
  description: Joi.string().trim().max(200).allow('').optional(),
  memberIds: Joi.array().items(objectId).max(49).default([]),
});

const chatIdParamSchema = Joi.object({
  chatId: objectId.required(),
});

const memberParamSchema = Joi.object({
  chatId: objectId.required(),
  userId: objectId.required(),
});

const inviteCodeParamSchema = Joi.object({
  code: Joi.string().trim().min(6).max(64).required(),
});

const patchGroupSchema = Joi.object({
  name: Joi.string().trim().min(1).max(60).optional(),
  description: Joi.string().trim().max(200).allow('').optional(),
  adminsOnlyMessaging: Joi.boolean().optional(),
  adminsOnlyEditInfo: Joi.boolean().optional(),
}).min(1);

const addMembersSchema = Joi.object({
  userIds: Joi.array().items(objectId).min(1).max(50).required(),
});

const confirmIconSchema = Joi.object({
  publicId: Joi.string().trim().min(1).max(500).required(),
  secureUrl: Joi.string().uri().required(),
});

module.exports = {
  createGroupSchema,
  chatIdParamSchema,
  memberParamSchema,
  inviteCodeParamSchema,
  patchGroupSchema,
  addMembersSchema,
  confirmIconSchema,
};
