const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./keys.controller');
const {
  uploadBundleSchema,
  topUpPreKeysSchema,
  userIdParamSchema,
  fetchBundleQuerySchema,
} = require('./keys.validation');

const router = express.Router();

router.use(authMiddleware);

router.post('/bundle', validate(uploadBundleSchema), controller.uploadBundle);
router.get('/bundle', controller.getOwnBundle);
router.post('/prekeys', validate(topUpPreKeysSchema), controller.topUpPreKeys);
router.get(
  '/users/:userId',
  validate(userIdParamSchema, 'params'),
  validate(fetchBundleQuerySchema, 'query'),
  controller.getUserBundles,
);

module.exports = router;
