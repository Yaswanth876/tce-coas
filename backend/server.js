/**
 * CO Attainment Automation Backend Server
 * Main entry point for Express application
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
process.umask(0o077);
require('./config/security');
const path = require('path');

const { sequelize } = require('./models');
const { authMiddleware } = require('./middleware/auth');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { ensureDir } = require('./utils/fileManager');

// Route imports
const authRoutes = require('./routes/auth');
const subjectRoutes = require('./routes/subjects');
const uploadsRoutes = require('./routes/uploads');
const processingRoutes = require('./routes/processing');
const reportRoutes = require('./routes/reports');
const configRoutes = require('./routes/configuration');
const adminRoutes = require('./routes/admin');

const app = express();
const backendRoot = path.resolve(__dirname);

function resolveBackendPath(configuredPath, fallbackPath) {
  const targetPath = configuredPath || fallbackPath;
  return path.isAbsolute(targetPath) ? targetPath : path.resolve(backendRoot, targetPath);
}

// ============================================================
// MIDDLEWARE SETUP
// ============================================================

// Logging
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// CORS
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
];

if (process.env.CORS_ORIGIN) {
  process.env.CORS_ORIGIN.split(',').forEach(origin => {
    const trimmed = origin.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

if (process.env.FRONTEND_URL) {
  const trimmedFrontendUrl = process.env.FRONTEND_URL.trim();
  if (trimmedFrontendUrl && !allowedOrigins.includes(trimmedFrontendUrl)) {
    allowedOrigins.push(trimmedFrontendUrl);
  }
}

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true);
    
    const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (isLocalhost || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    return callback(null, false);
  },
  credentials: true
}));

// Body parsing
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ limit: '64kb', extended: true }));

// Ensure upload/output directories exist
ensureDir(resolveBackendPath(process.env.UPLOADS_DIR, 'uploads'));
ensureDir(resolveBackendPath(process.env.OUTPUTS_DIR, 'outputs'));

// ============================================================
// PUBLIC ROUTES (No authentication required)
// ============================================================

app.use('/api/auth', authRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ============================================================
// PROTECTED ROUTES (Authentication required)
// ============================================================

app.use('/api/subjects', authMiddleware, subjectRoutes);
app.use('/api/uploads', authMiddleware, uploadsRoutes);
app.use('/api/processing', authMiddleware, processingRoutes);
app.use('/api/reports', authMiddleware, reportRoutes);
app.use('/api/configuration', authMiddleware, configRoutes);
app.use('/api/admin', adminRoutes);

// ============================================================
// ERROR HANDLING
// ============================================================

app.use(notFoundHandler);
app.use(errorHandler);

// ============================================================
// DATABASE SYNC & SERVER START
// ============================================================

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    // Sync database
    await sequelize.sync();
    const server = app.listen(PORT, () => {
      console.log('Listening on port ' + server.address().port);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, () => server.close(async () => {
        await sequelize.close();
        process.exit(0);
      }));
    }
  } catch (error) {
    console.error('Server startup failed. Check storage and configuration.');
    process.exit(1);
  }
}

if (require.main === module) start();

module.exports = app;
