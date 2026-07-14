const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./calls.controller');
const {
  createCallSchema,
  callIdParamSchema,
  historyQuerySchema,
  patchCallSchema,
} = require('./calls.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/ice-servers', controller.getIceServers);
router.get('/history', validate(historyQuerySchema, 'query'), controller.listHistory);
router.post('/', validate(createCallSchema), controller.createCall);
router.get('/:id', validate(callIdParamSchema, 'params'), controller.getCall);
router.patch(
  '/:id',
  validate(callIdParamSchema, 'params'),
  validate(patchCallSchema),
  controller.patchCall,
);

module.exports = router;
