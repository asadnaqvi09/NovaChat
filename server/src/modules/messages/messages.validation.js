const Joi = require('joi');
const config = require('../../config');
const { MESSAGE_TYPES } = require('../../constants/messageTypes');
const { ALLOWED_REACTION_EMOJIS, MAX_FORWARD_CHATS } = require('./messages.constants');

const objectId = Joi.string().hex().length(24);

const listMessagesQuerySchema = Joi.object({
  before: objectId.optional(),
  limit: Joi.number().integer().min(1).max(100).default(40),
});

const sendMessageSchema = Joi.object({
  clientMessageId: Joi.string().trim().min(8).max(80).required(),
  type: Joi.string()
    .valid(...MESSAGE_TYPES)
    .default('text'),
  text: Joi.string().trim().allow('').max(2000).optional(),
  ciphertext: Joi.string().allow(null, '').max(20000).optional(),
  metadata: Joi.object().unknown(true).optional(),
  replyToMessageId: objectId.allow(null).optional(),
  forwardedFromMessageId: objectId.allow(null).optional(),
}).custom((value, helpers) => {
  const type = value.type || 'text';
  const e2eEnabled = Boolean(config.e2e?.enabled);
  const hasCiphertext = Boolean(String(value.ciphertext || '').trim());
  const hasText = Boolean(String(value.text || '').trim());

  if (e2eEnabled && type === 'text' && !hasCiphertext) {
    return helpers.message('ciphertext is required for text messages when E2E is enabled');
  }

  if (type === 'text' && !hasText && !(e2eEnabled && hasCiphertext)) {
    return helpers.message('text is required for text messages');
  }

  if (type === 'image' || type === 'voice') {
    const mediaId = value.metadata?.mediaAttachmentId;
    if (!mediaId || !/^[a-fA-F0-9]{24}$/.test(String(mediaId))) {
      return helpers.message('metadata.mediaAttachmentId is required for media messages');
    }
  }
  return value;
});

const deliveredSchema = Joi.object({
  chatId: objectId.required(),
  messageIds: Joi.array().items(objectId).min(1).max(100).required(),
});

const seenSchema = Joi.object({
  chatId: objectId.required(),
  upToMessageId: objectId.optional(),
});

const messageIdParamSchema = Joi.object({
  id: objectId.required(),
});

const reactionBodySchema = Joi.object({
  emoji: Joi.string()
    .valid(...ALLOWED_REACTION_EMOJIS)
    .required(),
});

const forwardBodySchema = Joi.object({
  toChatIds: Joi.array().items(objectId).min(1).max(MAX_FORWARD_CHATS).required(),
});

const deleteQuerySchema = Joi.object({
  scope: Joi.string().valid('me', 'everyone').default('me'),
});

module.exports = {
  listMessagesQuerySchema,
  sendMessageSchema,
  deliveredSchema,
  seenSchema,
  messageIdParamSchema,
  reactionBodySchema,
  forwardBodySchema,
  deleteQuerySchema,
};
