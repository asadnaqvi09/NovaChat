const mongoose = require('mongoose');
const logger = require('../utils/logger');
const config = require('./index');

async function connectDatabase() {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(config.mongodbUri);
    logger.info('MongoDB connected', { uri: config.mongodbUri.replace(/\/\/.*@/, '//***@') });
  } catch (error) {
    logger.error('MongoDB connection failed', { message: error.message });
    throw error;
  }
}

module.exports = { connectDatabase };