const Joi = require('joi');

const sha256Hex = Joi.string().trim().lowercase().hex().length(64);

const listContactsQuerySchema = Joi.object({
  favoritesOnly: Joi.boolean().truthy('true').falsy('false').optional(),
});

const createContactSchema = Joi.object({
  phone: Joi.string().trim().min(5).max(32).optional(),
  contactUserId: Joi.string().hex().length(24).optional(),
  localName: Joi.string().trim().allow('').max(80).optional(),
  defaultCountry: Joi.string().trim().uppercase().length(2).optional(),
  isFavorite: Joi.boolean().optional(),
})
  .or('phone', 'contactUserId')
  .messages({
    'object.missing': 'Provide phone or contactUserId',
  });

const syncContactsSchema = Joi.object({
  hashedNumbers: Joi.array().items(sha256Hex).min(1).max(5000).required(),
});

module.exports = {
  listContactsQuerySchema,
  createContactSchema,
  syncContactsSchema,
};
