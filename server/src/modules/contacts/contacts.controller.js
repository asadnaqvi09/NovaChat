const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const contactsService = require('./contacts.service');

const listContacts = asyncHandler(async (req, res) => {
  const data = await contactsService.listContacts(req.userId, {
    favoritesOnly: req.query.favoritesOnly === true,
  });
  return success(res, data);
});

const createContact = asyncHandler(async (req, res) => {
  const data = await contactsService.createContact(req.userId, req.body);
  return success(res, data, data.created ? 201 : 200);
});

const syncContacts = asyncHandler(async (req, res) => {
  const data = await contactsService.syncContactsByPhoneHashes(
    req.userId,
    req.body.hashedNumbers,
  );
  return success(res, data);
});

module.exports = {
  listContacts,
  createContact,
  syncContacts,
};
