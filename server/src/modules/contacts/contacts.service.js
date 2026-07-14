const Contact = require('../../models/Contact');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { normalizeToE164, hashPhoneNumber } = require('../../utils/phone');

function resolveDisplayName(contact, userPayload) {
  if (contact.localName) return contact.localName;
  if (userPayload?.displayName) return userPayload.displayName;
  return 'NovaChat user';
}

async function mapContactWithUser(contact, viewerId) {
  let userPayload = null;
  if (contact.contactUserId) {
    const user =
      contact.contactUserId.displayName !== undefined
        ? contact.contactUserId
        : await User.findById(contact.contactUserId);

    if (user) {
      const isSelf = String(viewerId) === String(user._id);
      userPayload = user.toPublicJSON({ includePrivateFields: isSelf });
    }
  }

  const payload = contact.toListJSON(userPayload);
  payload.displayName = resolveDisplayName(contact, userPayload);
  return payload;
}

async function listContacts(ownerId, { favoritesOnly = false } = {}) {
  try {
    const filter = { ownerId, contactUserId: { $ne: null } };
    if (favoritesOnly) {
      filter.isFavorite = true;
    }

    const contacts = await Contact.find(filter)
      .populate('contactUserId')
      .sort({ isFavorite: -1, localName: 1, updatedAt: -1 })
      .lean(false);

    const items = await Promise.all(contacts.map((c) => mapContactWithUser(c, ownerId)));
    return { contacts: items };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('listContacts failed', { message: error.message, ownerId });
    throw new ApiError(500, 'Failed to load contacts', 'CONTACTS_LIST_FAILED');
  }
}

async function upsertMatchedContact({
  ownerId,
  contactUserId,
  rawPhoneHash,
  localName,
  isFavorite,
  preserveLocalName = false,
}) {
  const existing = await Contact.findOne({ ownerId, rawPhoneHash });

  if (existing) {
    existing.contactUserId = contactUserId;
    if (localName !== undefined) {
      const nextName = String(localName || '').trim().slice(0, 80);
      if (!preserveLocalName || !existing.localName) {
        existing.localName = nextName;
      }
    }
    if (isFavorite !== undefined) {
      existing.isFavorite = Boolean(isFavorite);
    }
    await existing.save();
    return { contact: existing, created: false };
  }

  const contact = await Contact.create({
    ownerId,
    contactUserId,
    rawPhoneHash,
    localName: String(localName || '').trim().slice(0, 80),
    isFavorite: Boolean(isFavorite),
  });
  return { contact, created: true };
}

async function createContact(ownerId, payload) {
  try {
    let matchedUser = null;
    let rawPhoneHash = null;
    let localName = payload.localName;

    if (payload.contactUserId) {
      if (String(payload.contactUserId) === String(ownerId)) {
        throw new ApiError(400, 'You cannot add yourself as a contact', 'CANNOT_ADD_SELF');
      }
      matchedUser = await User.findById(payload.contactUserId);
      if (!matchedUser) {
        throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
      }
      if (!matchedUser.phoneHash && matchedUser.phoneNumber) {
        matchedUser.phoneHash = hashPhoneNumber(matchedUser.phoneNumber);
        await matchedUser.save();
      }
      rawPhoneHash = matchedUser.phoneHash;
    } else {
      const phoneE164 = normalizeToE164(payload.phone, payload.defaultCountry || 'US');
      rawPhoneHash = hashPhoneNumber(phoneE164);
      matchedUser = await User.findOne({
        $or: [{ phoneHash: rawPhoneHash }, { phoneNumber: phoneE164 }],
      });
      if (!matchedUser) {
        throw new ApiError(
          404,
          'No NovaChat user found with that phone number',
          'CONTACT_NOT_ON_NOVACHAT',
        );
      }
      if (String(matchedUser._id) === String(ownerId)) {
        throw new ApiError(400, 'You cannot add yourself as a contact', 'CANNOT_ADD_SELF');
      }
      if (!matchedUser.phoneHash) {
        matchedUser.phoneHash = rawPhoneHash;
        await matchedUser.save();
      }
    }

    if (!localName && matchedUser.displayName) {
      localName = matchedUser.displayName;
    }

    const { contact, created } = await upsertMatchedContact({
      ownerId,
      contactUserId: matchedUser._id,
      rawPhoneHash,
      localName,
      isFavorite: payload.isFavorite,
    });

    logger.info('Contact upserted', {
      ownerId: String(ownerId),
      contactUserId: String(matchedUser._id),
      created,
    });

    const item = await mapContactWithUser(contact, ownerId);
    return { contact: item, created };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      throw new ApiError(409, 'Contact already exists', 'CONTACT_EXISTS');
    }
    logger.error('createContact failed', { message: error.message, ownerId });
    throw new ApiError(500, 'Failed to add contact', 'CONTACT_CREATE_FAILED');
  }
}

async function syncContactsByPhoneHashes(ownerId, hashedNumbers) {
  try {
    const uniqueHashes = [...new Set(hashedNumbers.map((h) => String(h).toLowerCase()))];

    const matchedUsers = await User.find({
      phoneHash: { $in: uniqueHashes },
      _id: { $ne: ownerId },
    });

    let created = 0;
    let updated = 0;
    const matchedContacts = [];

    for (const user of matchedUsers) {
      const { contact, created: wasCreated } = await upsertMatchedContact({
        ownerId,
        contactUserId: user._id,
        rawPhoneHash: user.phoneHash,
        localName: user.displayName || '',
        preserveLocalName: true,
      });
      if (wasCreated) created += 1;
      else updated += 1;
      matchedContacts.push(await mapContactWithUser(contact, ownerId));
    }

    logger.info('Contacts synced', {
      ownerId: String(ownerId),
      submitted: uniqueHashes.length,
      matched: matchedUsers.length,
      created,
      updated,
    });

    return {
      matchedCount: matchedUsers.length,
      created,
      updated,
      contacts: matchedContacts,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('syncContactsByPhoneHashes failed', { message: error.message, ownerId });
    throw new ApiError(500, 'Failed to sync contacts', 'CONTACTS_SYNC_FAILED');
  }
}

module.exports = {
  listContacts,
  createContact,
  syncContactsByPhoneHashes,
};
