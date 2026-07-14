const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./search.controller');
const { searchQuerySchema } = require('./search.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/', validate(searchQuerySchema, 'query'), controller.search);

module.exports = router;
