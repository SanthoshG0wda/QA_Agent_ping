const pino = require('pino');
const { Writable } = require('stream');

const ringBuffer = [];
const MAX_LOGS = 500;
const subscribers = new Set();

const captureStream = new Writable({
  write(chunk, _enc, cb) {
    const line = chunk.toString().trim();
    if (!line) return cb();
    try {
      const entry = JSON.parse(line);
      entry.id = ringBuffer.length;
      ringBuffer.push(entry);
      if (ringBuffer.length > MAX_LOGS) ringBuffer.shift();
      for (const sub of subscribers) sub(entry);
    } catch {}
    cb();
  },
});

const logger = pino(
  {
    level: process.env.LOG_LEVEL || 'info',
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  },
  pino.multistream([
    { stream: process.stdout },
    { stream: captureStream },
  ]),
);

function subscribe(cb) {
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}

function getRecentLogs(n = 100) {
  return ringBuffer.slice(-n);
}

module.exports = { logger, subscribe, getRecentLogs };
