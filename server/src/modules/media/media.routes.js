const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./media.controller');
const {
  uploadUrlSchema,
  confirmMediaSchema,
  mediaIdParamSchema,
} = require('./media.validation');
const { mediaUploadLimiter } = require('../../middleware/rateLimiter');

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/upload-url',
  mediaUploadLimiter,
  validate(uploadUrlSchema),
  controller.createUploadUrl,
);
router.post(
  '/confirm',
  mediaUploadLimiter,
  validate(confirmMediaSchema),
  controller.confirmMedia,
);
router.get('/:id', validate(mediaIdParamSchema, 'params'), controller.getMedia);

module.exports = router;
