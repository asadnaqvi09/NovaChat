const Joi = require('joi');
const { SYNC_PAGE_DEFAULT, SYNC_PAGE_MAX } = require('./sync.constants');

const syncSinceQuerySchema = Joi.object({
  since: Joi.number().integer().min(0).default(0),
  limit: Joi.number().integer().min(1).max(SYNC_PAGE_MAX).default(SYNC_PAGE_DEFAULT),
});

module.exports = {
  syncSinceQuerySchema,
};
