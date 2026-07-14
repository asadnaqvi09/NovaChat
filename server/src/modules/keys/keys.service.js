const mongoose = require('mongoose');
const DeviceKey = require('../../models/DeviceKey');
const Device = require('../../models/Device');
const User = require('../../models/User');
const ApiError = require('../../utils/ApiError');
const logger = require('../../utils/logger');
const { LOW_OTP_THRESHOLD, MAX_OTP_UPLOAD } = require('./keys.constants');

async function assertActiveDevice(userId, deviceId) {
  if (!mongoose.isValidObjectId(deviceId)) {
    throw new ApiError(400, 'Invalid device id', 'INVALID_DEVICE_ID');
  }

  const device = await Device.findById(deviceId);
  if (!device || device.revokedAt || String(device.userId) !== String(userId)) {
    throw new ApiError(403, 'Device session is not valid for key upload', 'DEVICE_REVOKED');
  }

  return device;
}

function toOwnStatusJSON(doc) {
  return {
    userId: doc.userId.toString(),
    deviceId: doc.deviceId.toString(),
    identityKey: doc.identityKey,
    signingKey: doc.signingKey || null,
    signedPreKey: {
      keyId: doc.signedPreKey.keyId,
      publicKey: doc.signedPreKey.publicKey,
      signature: doc.signedPreKey.signature,
    },
    registrationId: doc.registrationId,
    oneTimePreKeyCount: doc.oneTimePreKeys.length,
    lowOnPreKeys: doc.oneTimePreKeys.length < LOW_OTP_THRESHOLD,
    updatedAt: doc.updatedAt,
  };
}

async function uploadBundle(userId, deviceId, payload) {
  try {
    await assertActiveDevice(userId, deviceId);

    const doc = await DeviceKey.findOneAndUpdate(
      { userId, deviceId },
      {
        $set: {
          identityKey: payload.identityKey,
          signingKey: payload.signingKey || null,
          signedPreKey: payload.signedPreKey,
          oneTimePreKeys: payload.oneTimePreKeys,
          registrationId: payload.registrationId,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );

    logger.info('Device key bundle uploaded', {
      userId: String(userId),
      deviceId: String(deviceId),
      registrationId: payload.registrationId,
      oneTimePreKeyCount: payload.oneTimePreKeys.length,
    });

    return { bundle: toOwnStatusJSON(doc) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.code === 11000) {
      throw new ApiError(409, 'Device key conflict', 'DEVICE_KEY_CONFLICT');
    }
    logger.error('uploadBundle failed', {
      message: error.message,
      userId: String(userId),
      deviceId: String(deviceId),
    });
    throw new ApiError(500, 'Failed to upload key bundle', 'KEY_UPLOAD_FAILED');
  }
}

async function topUpPreKeys(userId, deviceId, payload) {
  try {
    await assertActiveDevice(userId, deviceId);

    const existing = await DeviceKey.findOne({ userId, deviceId });
    if (!existing) {
      throw new ApiError(404, 'Key bundle not found for this device', 'KEY_BUNDLE_NOT_FOUND');
    }

    const existingIds = new Set(existing.oneTimePreKeys.map((k) => k.keyId));
    const toAdd = [];
    for (const key of payload.oneTimePreKeys) {
      if (!existingIds.has(key.keyId)) {
        toAdd.push(key);
        existingIds.add(key.keyId);
      }
    }

    if (!toAdd.length) {
      return { bundle: toOwnStatusJSON(existing), added: 0 };
    }

    const nextCount = existing.oneTimePreKeys.length + toAdd.length;
    if (nextCount > MAX_OTP_UPLOAD) {
      throw new ApiError(
        400,
        `oneTimePreKeys would exceed max of ${MAX_OTP_UPLOAD}`,
        'TOO_MANY_PREKEYS',
      );
    }

    const doc = await DeviceKey.findOneAndUpdate(
      { _id: existing._id },
      { $push: { oneTimePreKeys: { $each: toAdd } } },
      { returnDocument: 'after' },
    );

    logger.info('One-time pre-keys topped up', {
      userId: String(userId),
      deviceId: String(deviceId),
      added: toAdd.length,
      oneTimePreKeyCount: doc.oneTimePreKeys.length,
    });

    return { bundle: toOwnStatusJSON(doc), added: toAdd.length };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('topUpPreKeys failed', {
      message: error.message,
      userId: String(userId),
      deviceId: String(deviceId),
    });
    throw new ApiError(500, 'Failed to top up pre-keys', 'PREKEY_TOPUP_FAILED');
  }
}

async function getOwnBundle(userId, deviceId) {
  try {
    const doc = await DeviceKey.findOne({ userId, deviceId });
    if (!doc) {
      throw new ApiError(404, 'Key bundle not found for this device', 'KEY_BUNDLE_NOT_FOUND');
    }
    return { bundle: toOwnStatusJSON(doc) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('getOwnBundle failed', { message: error.message, userId: String(userId) });
    throw new ApiError(500, 'Failed to load key bundle', 'KEY_BUNDLE_LOAD_FAILED');
  }
}

async function consumeOneTimePreKey(doc) {
  if (!doc || !doc.oneTimePreKeys?.length) {
    return { updated: doc, consumed: null };
  }

  const before = await DeviceKey.findOneAndUpdate(
    {
      _id: doc._id,
      'oneTimePreKeys.0': { $exists: true },
    },
    { $pop: { oneTimePreKeys: -1 } },
    { returnDocument: 'before' },
  );

  if (!before || !before.oneTimePreKeys?.length) {
    return { updated: doc, consumed: null };
  }

  const consumed = {
    keyId: before.oneTimePreKeys[0].keyId,
    publicKey: before.oneTimePreKeys[0].publicKey,
  };

  const updated = await DeviceKey.findById(doc._id);
  return { updated, consumed };
}

async function fetchUserBundles(requesterId, peerUserId, { deviceId = null, consume = true } = {}) {
  try {
    if (!mongoose.isValidObjectId(peerUserId)) {
      throw new ApiError(400, 'Invalid user id', 'INVALID_USER_ID');
    }

    const peer = await User.findById(peerUserId).select('_id');
    if (!peer) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const activeDevices = await Device.find({
      userId: peerUserId,
      revokedAt: null,
    }).select('_id');

    const activeDeviceIds = new Set(activeDevices.map((d) => d._id.toString()));
    if (!activeDeviceIds.size) {
      return { bundles: [], userId: String(peerUserId) };
    }

    const query = { userId: peerUserId };
    if (deviceId) {
      if (!activeDeviceIds.has(String(deviceId))) {
        throw new ApiError(404, 'Device key bundle not found', 'KEY_BUNDLE_NOT_FOUND');
      }
      query.deviceId = deviceId;
    } else {
      query.deviceId = { $in: [...activeDeviceIds] };
    }

    const docs = await DeviceKey.find(query).sort({ updatedAt: -1 });
    if (!docs.length) {
      return { bundles: [], userId: String(peerUserId) };
    }

    const bundles = [];
    for (const doc of docs) {
      let consumed = null;
      let working = doc;

      if (consume && String(requesterId) !== String(peerUserId)) {
        const result = await consumeOneTimePreKey(doc);
        working = result.updated || doc;
        consumed = result.consumed;
      }

      bundles.push(working.toPublicBundleJSON(consumed));
    }

    logger.info('Peer key bundles fetched', {
      requesterId: String(requesterId),
      peerUserId: String(peerUserId),
      bundleCount: bundles.length,
      consume,
    });

    return { bundles, userId: String(peerUserId) };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('fetchUserBundles failed', {
      message: error.message,
      requesterId: String(requesterId),
      peerUserId: String(peerUserId),
    });
    throw new ApiError(500, 'Failed to fetch key bundles', 'KEY_BUNDLE_FETCH_FAILED');
  }
}

module.exports = {
  uploadBundle,
  topUpPreKeys,
  getOwnBundle,
  fetchUserBundles,
  LOW_OTP_THRESHOLD,
};
