const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./contacts.controller');
const {
  listContactsQuerySchema,
  createContactSchema,
  syncContactsSchema,
} = require('./contacts.validation');

const router = express.Router();

router.use(authMiddleware);

router.get('/', validate(listContactsQuerySchema, 'query'), controller.listContacts);
router.post('/', validate(createContactSchema), controller.createContact);
router.post('/sync', validate(syncContactsSchema), controller.syncContacts);

module.exports = router;
