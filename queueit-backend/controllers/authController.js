const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const PHONE_REGEX = /^[6-9]\d{9}$/; // 10-digit Indian mobile number, starts 6-9
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// POST /api/auth/register
// Works for both regular users and vendors — role is passed in from the
// registration form the frontend is showing (User signup vs Vendor signup).
// Email is mandatory: it's the login identifier AND where every notification
// (approval decisions, heads-up alerts, "you're up") actually gets sent.
const register = async (req, res) => {
  try {
    const { name, email, phone, password, city, role } = req.body;

    if (!name || name.trim().length < 2) {
      return res.status(400).json({ message: 'Please enter a valid name' });
    }

    if (!email || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    if (!phone || !PHONE_REGEX.test(phone.trim())) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit phone number' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ $or: [{ email: email.trim().toLowerCase() }, { phone: phone.trim() }] });
    if (existing) {
      return res.status(409).json({
        message: existing.email === email.trim().toLowerCase()
          ? 'An account with this email already exists'
          : 'An account with this phone number already exists'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password: hashedPassword,
      city,
      role: role === 'vendor' ? 'vendor' : 'user' // staff/admin are created separately, not via public signup
    });

    const token = signToken(user);

    console.log(`[register] created ${user.role} account for ${user.email}`);

    res.status(201).json({
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const firstError = Object.values(err.errors)[0]?.message || 'Invalid input';
      return res.status(400).json({ message: firstError });
    }
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
};

// POST /api/auth/login — authenticates by email. Also accepts a legacy `phone`
// field as a fallback lookup (in case anything still calls this with the old
// contract), and logs *why* a login failed server-side (never to the client —
// the response always stays a generic "Invalid credentials") so this is easy
// to diagnose from the terminal instead of guessing blind.
const login = async (req, res) => {
  try {
    const { email, phone, password } = req.body;

    if ((!email && !phone) || !password) {
      return res.status(400).json({ message: 'Please enter your email and password' });
    }

    const lookup = email ? { email: email.trim().toLowerCase() } : { phone: phone.trim() };
    const user = await User.findOne(lookup);

    if (!user) {
      console.log(`[login] no account found for ${JSON.stringify(lookup)}`);
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    if (!user.password) {
      console.log(`[login] account ${user.email} has no password set (Google-only account?)`);
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      console.log(`[login] password mismatch for ${user.email}`);
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = signToken(user);

    res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
};

module.exports = { register, login };
