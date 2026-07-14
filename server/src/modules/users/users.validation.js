const Joi = require('joi');

const hexColor = Joi.string().trim().pattern(/^#[0-9A-Fa-f]{6}$/);

const updateMeSchema = Joi.object({
  displayName: Joi.string().trim().min(1).max(25).optional(),
  aboutText: Joi.string().trim().allow('').max(140).optional(),
  avatarColor: hexColor.optional(),
  username: Joi.string()
    .trim()
    .lowercase()
    .min(3)
    .max(24)
    .pattern(/^[a-z0-9._]+$/)
    .allow(null, '')
    .optional(),
  lastSeenVisible: Joi.boolean().optional(),
  profilePhotoVisible: Joi.boolean().optional(),
  aboutVisible: Joi.boolean().optional(),
  readReceiptsEnabled: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'Provide at least one field to update',
  });

const confirmAvatarSchema = Joi.object({
  publicId: Joi.string().trim().required(),
  secureUrl: Joi.string().uri().required(),
});

const userIdParamSchema = Joi.object({
  id: Joi.string().hex().length(24).required(),
});

module.exports = {
  updateMeSchema,
  confirmAvatarSchema,
  userIdParamSchema,
};
