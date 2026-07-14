const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./sync.controller');
const { syncSinceQuerySchema } = require('./sync.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/', validate(syncSinceQuerySchema, 'query'), controller.getSyncEvents);
router.get('/seq', controller.getSyncSeq);

module.exports = router;
