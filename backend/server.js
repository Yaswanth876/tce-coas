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

// Response protections and proxy boundaries
const { rateLimit } = require('express-rate-limit');
const hops = process.env.TRUST_PROXY_HOPS || '0';
if (!/^[01]$/.test(hops)) throw new Error('TRUST_PROXY_HOPS must be 0 or 1');
app.set('trust proxy', Number(hops));
app.use(require('helmet')({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// CORS
const production = process.env.NODE_ENV === 'production';
const origins = (process.env.CORS_ORIGIN || (production ? '' : 'http://localhost:3000'))
  .split(',').map(s => s.trim());
for (const origin of origins) {
  let valid = false;
  try {
    const url = new URL(origin);
    valid = url.origin === origin && !origin.includes('*') &&
      (url.protocol === 'https:' || (!production && url.protocol === 'http:'));
  } catch {}
  if (!valid) throw new Error('CORS_ORIGIN requires explicit origins and HTTPS in production');
}
app.use(cors({ origin: origins, allowedHeaders: ['Authorization', 'Content-Type'] }));

// Body parsing
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ limit: '64kb', extended: true }));

// Ensure upload/output directories exist
ensureDir(resolveBackendPath(process.env.UPLOADS_DIR, 'uploads'));
ensureDir(resolveBackendPath(process.env.OUTPUTS_DIR, 'outputs'));

// ============================================================
// PUBLIC ROUTES (No authentication required)
// ============================================================

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true,
  standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in 15 minutes.' }
});
app.use('/api/auth/login', loginLimit);
app.use('/api/auth/change-password', loginLimit);
app.use('/api/auth', authRoutes);

// Health check
app.get('/api/health', async (req, res, next) => {
  try {
    await sequelize.query('SELECT 1 FROM users LIMIT 1');
    res.json({ status: 'ok' });
  } catch (error) {
    next(error);
  }
});

// ============================================================
// PROTECTED ROUTES (Authentication required)
// ============================================================

app.use('/api/subjects', authMiddleware, subjectRoutes);
const workLimit = rateLimit({
  windowMs: 60000, limit: 30, keyGenerator: req => String(req.user.id),
  standardHeaders: 'draft-8', legacyHeaders: false
});
app.use('/api/uploads', authMiddleware, workLimit, uploadsRoutes);
app.use('/api/processing', authMiddleware, workLimit, processingRoutes);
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
    require('./scripts/backup').schedule();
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
