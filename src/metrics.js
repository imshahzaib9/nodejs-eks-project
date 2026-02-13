// src/metrics.js
const client = require('prom-client');

// Create a custom registry
const register = new client.Registry();

// Add default Node.js metrics (CPU, memory, event loop, GC, etc.)
client.collectDefaultMetrics({
  register,
  prefix: 'nodejs_app_',
  labels: { app: 'nodejs-eks-app' }
});

// --- Custom Metrics ---

// 1. HTTP request duration histogram
const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5]
});
register.registerMetric(httpRequestDuration);

// 2. HTTP request counter
const httpRequestTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});
register.registerMetric(httpRequestTotal);

// 3. Active connections gauge
const activeConnections = new client.Gauge({
  name: 'http_active_connections',
  help: 'Number of active HTTP connections'
});
register.registerMetric(activeConnections);

// 4. Business metric example: items processed
const itemsProcessed = new client.Counter({
  name: 'business_items_processed_total',
  help: 'Total number of business items processed',
  labelNames: ['type']
});
register.registerMetric(itemsProcessed);

// Middleware to track request metrics
function metricsMiddleware(req, res, next) {
  // Skip metrics endpoint itself
  if (req.path === '/metrics') return next();

  activeConnections.inc();
  const end = httpRequestDuration.startTimer();

  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    const labels = {
      method: req.method,
      route: route,
      status_code: res.statusCode
    };
    end(labels);
    httpRequestTotal.inc(labels);
    activeConnections.dec();
  });

  next();
}

module.exports = {
  register,
  metricsMiddleware,
  httpRequestDuration,
  httpRequestTotal,
  activeConnections,
  itemsProcessed
};
