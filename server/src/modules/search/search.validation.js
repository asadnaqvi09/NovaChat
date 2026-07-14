const Joi = require('joi');

const searchQuerySchema = Joi.object({
  q: Joi.string().trim().min(1).max(80).required(),
  limit: Joi.number().integer().min(1).max(40).default(20),
});

module.exports = {
  searchQuerySchema,
};
