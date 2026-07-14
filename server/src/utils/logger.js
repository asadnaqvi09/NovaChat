const winston = require('winston');
const config = require('../config');

const { combine, timestamp, printf, colorize, errors, json } = winston.format;

const devFormat = combine(
  colorize(),
  timestamp(),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return stack
      ? `${ts} [${level}]: ${message}${extra}\n${stack}`
      : `${ts} [${level}]: ${message}${extra}`;
  }),
);

const prodFormat = combine(timestamp(), errors({ stack: true }), json());

const logger = winston.createLogger({
  level: config.logLevel || 'info',
  format: config.env === 'production' ? prodFormat : devFormat,
  defaultMeta: { service: 'novachat-server' },
  transports: [new winston.transports.Console()],
});

module.exports = logger;
