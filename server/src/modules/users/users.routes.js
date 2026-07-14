const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./users.controller');
const {
  updateMeSchema,
  confirmAvatarSchema,
  userIdParamSchema,
} = require('./users.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/me', controller.getMe);
router.patch('/me', validate(updateMeSchema), controller.updateMe);
router.post('/me/avatar', controller.createAvatarUploadUrl);
router.post(
  '/me/avatar/confirm',
  validate(confirmAvatarSchema),
  controller.confirmAvatar,
);
router.get('/:id', validate(userIdParamSchema, 'params'), controller.getPublicProfile);

module.exports = router;
