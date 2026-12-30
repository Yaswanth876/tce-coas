/**
 * Authentication Middleware
 */

const { sessionVersion, jwtSecret } = require('../config/security');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

/**
 * Verify JWT token and user status
 */
const authMiddleware = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    
    // Check if user is active in DB
    const dbUser = await User.findByPk(decoded.id);
    if (!dbUser || !dbUser.is_active || decoded.version !== sessionVersion(dbUser)) {
      return res.status(401).json({ error: 'Account is inactive or does not exist' });
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      full_name: dbUser.full_name
    };
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Check admin role
 */
const adminMiddleware = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

module.exports = {
  authMiddleware,
  adminMiddleware
};
