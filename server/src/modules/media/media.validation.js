const Joi = require('joi');
const { MEDIA_TYPES } = require('../../models/MediaAttachment');
const {
  MAX_VOICE_DURATION_MS,
  MAX_WAVEFORM_SAMPLES,
} = require('./media.constants');

const objectId = Joi.string().hex().length(24);

const uploadUrlSchema = Joi.object({
  type: Joi.string()
    .valid(...MEDIA_TYPES)
    .required(),
  chatId: objectId.optional().allow(null, ''),
});

const confirmMediaSchema = Joi.object({
  type: Joi.string()
    .valid(...MEDIA_TYPES)
    .required(),
  chatId: objectId.optional().allow(null, ''),
  publicId: Joi.string().trim().min(8).max(500).required(),
  secureUrl: Joi.string().uri().required(),
  mimeType: Joi.string().trim().max(120).optional().allow(null, ''),
  bytes: Joi.number().integer().min(1).max(50 * 1024 * 1024).optional().allow(null),
  width: Joi.number().integer().min(1).max(10000).optional().allow(null),
  height: Joi.number().integer().min(1).max(10000).optional().allow(null),
  durationMs: Joi.number()
    .integer()
    .min(1)
    .max(MAX_VOICE_DURATION_MS)
    .optional()
    .allow(null),
  waveform: Joi.array()
    .items(Joi.number().min(0).max(1))
    .max(MAX_WAVEFORM_SAMPLES)
    .optional(),
}).custom((value, helpers) => {
  if (value.type === 'voice' && !value.durationMs) {
    return helpers.error('any.custom', { message: 'durationMs is required for voice' });
  }
  return value;
});

const mediaIdParamSchema = Joi.object({
  id: objectId.required(),
});

module.exports = {
  uploadUrlSchema,
  confirmMediaSchema,
  mediaIdParamSchema,
};
