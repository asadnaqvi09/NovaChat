const Joi = require('joi');
const {
  MIN_BASE64_KEY_LEN,
  MAX_BASE64_KEY_LEN,
  MAX_SIGNATURE_LEN,
  MAX_OTP_UPLOAD,
  MIN_OTP_UPLOAD,
  MAX_REGISTRATION_ID,
} = require('./keys.constants');

const objectId = Joi.string().hex().length(24);

const publicKeySchema = Joi.string()
  .trim()
  .min(MIN_BASE64_KEY_LEN)
  .max(MAX_BASE64_KEY_LEN)
  .required();

const signedPreKeySchema = Joi.object({
  keyId: Joi.number().integer().min(0).max(16777215).required(),
  publicKey: publicKeySchema,
  signature: Joi.string().trim().min(MIN_BASE64_KEY_LEN).max(MAX_SIGNATURE_LEN).required(),
}).required();

const oneTimePreKeySchema = Joi.object({
  keyId: Joi.number().integer().min(0).max(16777215).required(),
  publicKey: publicKeySchema,
}).required();

const uploadBundleSchema = Joi.object({
  identityKey: publicKeySchema,
  signingKey: Joi.string()
    .trim()
    .min(MIN_BASE64_KEY_LEN)
    .max(MAX_BASE64_KEY_LEN)
    .optional()
    .allow(null, ''),
  signedPreKey: signedPreKeySchema,
  oneTimePreKeys: Joi.array()
    .items(oneTimePreKeySchema)
    .min(MIN_OTP_UPLOAD)
    .max(MAX_OTP_UPLOAD)
    .required(),
  registrationId: Joi.number().integer().min(1).max(MAX_REGISTRATION_ID).required(),
}).custom((value, helpers) => {
  const keyIds = value.oneTimePreKeys.map((k) => k.keyId);
  const unique = new Set(keyIds);
  if (unique.size !== keyIds.length) {
    return helpers.message('oneTimePreKeys keyId values must be unique');
  }
  return value;
});

const topUpPreKeysSchema = Joi.object({
  oneTimePreKeys: Joi.array()
    .items(oneTimePreKeySchema)
    .min(MIN_OTP_UPLOAD)
    .max(MAX_OTP_UPLOAD)
    .required(),
}).custom((value, helpers) => {
  const keyIds = value.oneTimePreKeys.map((k) => k.keyId);
  const unique = new Set(keyIds);
  if (unique.size !== keyIds.length) {
    return helpers.message('oneTimePreKeys keyId values must be unique');
  }
  return value;
});

const userIdParamSchema = Joi.object({
  userId: objectId.required(),
});

const fetchBundleQuerySchema = Joi.object({
  deviceId: objectId.optional(),
  consume: Joi.boolean().truthy('true').falsy('false').default(true),
});

module.exports = {
  uploadBundleSchema,
  topUpPreKeysSchema,
  userIdParamSchema,
  fetchBundleQuerySchema,
};
