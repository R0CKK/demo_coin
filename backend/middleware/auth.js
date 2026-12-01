const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set (>= 16 chars) in production.');
  }
  return 'dev_carboncoin_jwt_secret_change_me';
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role || 'farmer',
      kycVerified: Boolean(user.kyc_verified ?? user.isIdentityVerified)
    },
    getJwtSecret(),
    { algorithm: 'HS256', expiresIn: '12h' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing Bearer token.', code: 'AUTH_REQUIRED' });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256']
    });
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role || 'farmer',
      kycVerified: Boolean(payload.kycVerified)
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token.', code: 'INVALID_TOKEN' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions.', code: 'FORBIDDEN' });
    }
    return next();
  };
}

module.exports = { getJwtSecret, signToken, requireAuth, requireRole };
