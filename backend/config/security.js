const { createHmac } = require('node:crypto');

const jwtSecret = process.env.JWT_SECRET || '';
if (!/^[\x21-\x7e]{32,256}$/.test(jwtSecret) ||
    new Set(jwtSecret).size < 16 || /^(.*)\1+$/.test(jwtSecret) ||
    /change.?me|placeholder|example|your.?secret|0123456789|abcdefghij/i.test(jwtSecret)) {
  throw new Error('Set JWT_SECRET to a fresh randomly generated secret of at least 32 characters');
}

// Password changes invalidate existing tokens without a schema migration.
const sessionVersion = user => createHmac('sha256', jwtSecret)
  .update(user.password_hash).digest('base64url');
const validPassword = value => typeof value === 'string' &&
  value.trim().length >= 12 && Buffer.byteLength(value) <= 72;

module.exports = { jwtSecret, sessionVersion, validPassword };
