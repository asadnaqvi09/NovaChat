const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./notifications.controller');
const {
  registerTokenSchema,
  updatePreferencesSchema,
} = require('./notifications.validation');

const router = express.Router();

router.get('/health', controller.health);

router.use(authMiddleware);

router.post('/token', validate(registerTokenSchema), controller.registerToken);
router.delete('/token', controller.clearToken);
router.get('/preferences', controller.getPreferences);
router.patch(
  '/preferences',
  validate(updatePreferencesSchema),
  controller.updatePreferences,
);

module.exports = router;
