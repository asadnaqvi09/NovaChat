const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./status.controller');
const {
  createStatusSchema,
  statusIdParamSchema,
  userIdParamSchema,
} = require('./status.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/feed', controller.getFeed);
router.post('/', validate(createStatusSchema), controller.createStatus);
router.get(
  '/user/:userId',
  validate(userIdParamSchema, 'params'),
  controller.getUserStatuses,
);
router.delete(
  '/:id',
  validate(statusIdParamSchema, 'params'),
  controller.deleteStatus,
);
router.post(
  '/:id/view',
  validate(statusIdParamSchema, 'params'),
  controller.markViewed,
);
router.get(
  '/:id/views',
  validate(statusIdParamSchema, 'params'),
  controller.listViews,
);

module.exports = router;
