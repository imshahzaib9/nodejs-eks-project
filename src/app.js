// src/app.js
const express = require('express');
const logger = require('./logger');
const { register, metricsMiddleware, itemsProcessed } = require('./metrics');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Middleware ---
app.use(express.json());
app.use(metricsMiddleware);

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('user-agent'),
      ip: req.ip
    });
  });
  next();
});

// --- Routes ---

// Home
app.get('/', (req, res) => {
  logger.info('Home page accessed');
  res.json({
    status: 'success',
    message: 'Welcome to Node.js EKS App!',
    version: process.env.APP_VERSION || '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Health check — used by Kubernetes liveness probe
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Readiness check — used by Kubernetes readiness probe
app.get('/ready', (req, res) => {
  // Add your readiness logic here (e.g., DB connection check)
  res.json({ status: 'ready' });
});

// Prometheus metrics endpoint — scraped by Prometheus
app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    logger.error('Error generating metrics', { error: err.message });
    res.status(500).end(err.message);
  }
});

// Sample API routes
app.get('/api/items', (req, res) => {
  const items = [
    { id: 1, name: 'Item Alpha', status: 'active' },
    { id: 2, name: 'Item Beta', status: 'active' },
    { id: 3, name: 'Item Gamma', status: 'inactive' }
  ];
  itemsProcessed.inc({ type: 'read' });
  logger.info('Items fetched', { count: items.length });
  res.json({ status: 'success', data: items });
});

app.post('/api/items', (req, res) => {
  const { name } = req.body;
  if (!name) {
    logger.warn('Item creation failed — missing name field');
    return res.status(400).json({ status: 'error', message: 'Name is required' });
  }
  itemsProcessed.inc({ type: 'create' });
  logger.info('Item created', { name });
  res.status(201).json({
    status: 'success',
    data: { id: Date.now(), name, status: 'active' }
  });
});

// Simulate random errors (for testing monitoring)
app.get('/api/random-error', (req, res) => {
  if (Math.random() > 0.5) {
    logger.error('Random error triggered!', { endpoint: '/api/random-error' });
    return res.status(500).json({ status: 'error', message: 'Something went wrong!' });
  }
  logger.info('Random error endpoint — success this time');
  res.json({ status: 'success', message: 'Lucky! No error this time.' });
});

// --- 404 handler ---
app.use((req, res) => {
  logger.warn('Route not found', { method: req.method, path: req.path });
  res.status(404).json({ status: 'error', message: 'Route not found' });
});

// --- Error handler ---
app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ status: 'error', message: 'Internal server error' });
});

// --- Start Server ---
app.listen(PORT, '0.0.0.0', () => {
  logger.info(`Server started on port ${PORT}`, {
    port: PORT,
    nodeEnv: process.env.NODE_ENV || 'development',
    nodeVersion: process.version
  });
});

module.exports = app;
