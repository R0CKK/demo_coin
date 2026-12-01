const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { requireAuth, signToken } = require('../middleware/auth');

const signupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,15}$/, 'Invalid phone number'),
  password: z.string().min(6).max(128)
});

const loginSchema = z.object({
  emailOrPhone: z.string().trim().min(3),
  password: z.string().min(1)
});

function createAuthRouter({ pool }) {
  const router = express.Router();

  router.post('/signup', async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'All fields (name, valid email, phone, password >= 6 chars) are required.',
        details: parsed.error.flatten()
      });
    }

    const { name, email, phone, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);

    try {
      const { rows } = await pool.query(
        `INSERT INTO users (name, email, phone, password_hash, role)
         VALUES ($1, $2, $3, $4, 'farmer')
         RETURNING id, name, email, phone, role, kyc_verified, created_at`,
        [name, normalizedEmail, phone, passwordHash]
      );
      const user = rows[0];
      const token = signToken(user);
      return res.status(201).json({
        message: 'Account created successfully!',
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isIdentityVerified: user.kyc_verified,
          carbonCoins: 0
        }
      });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'User with this email already exists.' });
      }
      throw err;
    }
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Email/Phone and password are required.' });
    }

    const { emailOrPhone, password } = parsed.data;
    const { rows } = await pool.query(
      `SELECT u.*, COALESCE(SUM(cb.tco2e_available) FILTER (WHERE cb.status IN ('ACTIVE', 'PARTIALLY_RETIRED')), 0) AS carbon_coins
       FROM users u
       LEFT JOIN credit_batches cb ON cb.owner_id = u.id
       WHERE LOWER(u.email) = LOWER($1) OR u.phone = $1
       GROUP BY u.id
       LIMIT 1`,
      [emailOrPhone]
    );

    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        error: 'Invalid credentials. Please verify your email/phone and password.'
      });
    }

    const token = signToken(user);
    return res.json({
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isIdentityVerified: user.kyc_verified,
        carbonCoins: Number(Number(user.carbon_coins || 0).toFixed(3))
      }
    });
  });

  router.get('/me', requireAuth, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.kyc_verified,
              COALESCE(SUM(cb.tco2e_available) FILTER (WHERE cb.status IN ('ACTIVE', 'PARTIALLY_RETIRED')), 0) AS carbon_coins
       FROM users u
       LEFT JOIN credit_batches cb ON cb.owner_id = u.id
       WHERE u.id = $1
       GROUP BY u.id`,
      [req.user.id]
    );
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isIdentityVerified: user.kyc_verified,
        carbonCoins: Number(Number(user.carbon_coins || 0).toFixed(3))
      }
    });
  });

  return router;
}

module.exports = { createAuthRouter };
