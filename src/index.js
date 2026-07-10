const express = require('express');
const path = require('path');
const cron = require('node-cron');
const config = require('./config');
const { logger, subscribe, getRecentLogs } = require('./logger');
const { checkHealth, getStatus, getCheckHistory, getCheckHistory2, getStats, getStats2 } = require('./healthChecker');

const app = express();

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/status', (_req, res) => {
  const status = getStatus();
  const httpStatus = status.backend_status === 'healthy' ? 200 : 503;
  res.status(httpStatus).json(status);
});

app.get('/api/checks', (_req, res) => {
  res.json({ checks: getCheckHistory() });
});

app.get('/api/checks2', (_req, res) => {
  res.json({ checks: getCheckHistory2() });
});

app.get('/api/stats', (_req, res) => {
  res.json(getStats());
});

app.get('/api/stats2', (_req, res) => {
  res.json(getStats2());
});

app.post('/api/trigger-check', (_req, res) => {
  logger.info({ event: 'health_check_manual_trigger' });
  checkHealth().then((result) => {
    res.json({ triggered: true, result });
  });
});

app.get('/api/logs/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const recent = getRecentLogs(50);
  for (const entry of recent) {
    res.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
  }

  res.write('event: connected\ndata: {}\n\n');

  function safeWrite(data) {
    try { res.write(data); } catch { cleanup(); }
  }

  const unsub = subscribe((entry) => {
    safeWrite(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    safeWrite(':keepalive\n\n');
  }, 3000);

  function cleanup() {
    unsub();
    clearInterval(keepAlive);
  }

  req.on('close', cleanup);
  req.on('error', cleanup);
});

app.listen(config.port, () => {
  logger.info({
    event: 'server_start',
    port: config.port,
    url: config.backendUrl,
    url2: config.backendUrl2,
    checkIntervalMinutes: config.checkIntervalMinutes,
  });

  checkHealth();

  const cronExpression = `*/${config.checkIntervalMinutes} * * * *`;
  if (cron.validate(cronExpression)) {
    cron.schedule(cronExpression, () => {
      checkHealth();
    });
    logger.info({ event: 'cron_scheduled', expression: cronExpression });
  } else {
    logger.error({ event: 'cron_invalid', expression: cronExpression });
    process.exit(1);
  }
});
