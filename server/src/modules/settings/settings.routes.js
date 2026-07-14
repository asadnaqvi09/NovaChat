const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./settings.controller');
const { updatePreferencesSchema } = require('../notifications/notifications.validation');

const router = express.Router();

router.get('/health', controller.health);

router.use(authMiddleware);

router.get('/notifications', controller.getNotifications);
router.patch(
  '/notifications',
  validate(updatePreferencesSchema),
  controller.patchNotifications,
);
router.get('/privacy', controller.getPrivacy);

module.exports = router;
