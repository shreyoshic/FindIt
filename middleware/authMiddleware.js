const jwt = require('jsonwebtoken');
const { pool } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required.');
}

/**
 * Extracts a Bearer token from the Authorization header if present.
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

/**
 * Verifies a JWT and loads the current user row from MySQL so role changes
 * or deleted accounts are respected immediately.
 */
async function resolveUserFromToken(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  const [rows] = await pool.query(
    'SELECT user_id, name, email, role, created_at FROM users WHERE user_id = ?',
    [payload.userId]
  );
  return rows[0] || null;
}

/**
 * Middleware: requires a valid authenticated user.
 */
async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid or expired session token. Please log in again.' });
    }
    next(err);
  }
}

/**
 * Middleware: attaches req.user when a valid token is provided, or leaves it null.
 */
async function optionalAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    req.user = await resolveUserFromToken(token);
    next();
  } catch {
    req.user = null;
    next();
  }
}

/**
 * Middleware: restricts access to users with the 'admin' role.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges are required for this action.' });
  }
  next();
}

module.exports = {
  authenticate,
  optionalAuth,
  requireAdmin,
};
