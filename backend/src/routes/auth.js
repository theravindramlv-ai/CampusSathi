const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

function signToken(student) {
  return jwt.sign(
    { sub: student.id, email: student.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const department = String(req.body.department || '').trim();
    const academicYear = Number(req.body.academicYear);

    if (!fullName || !email || !password || !department) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (!email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (!Number.isInteger(academicYear) || academicYear < 1 || academicYear > 5) {
      return res.status(400).json({ error: 'Academic year must be between 1 and 5' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO students (full_name, email, password_hash, department, academic_year)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, department, academic_year, bio, build_goal, created_at`,
      [fullName, email, passwordHash, department, academicYear]
    );

    const student = result.rows[0];
    const token = signToken(student);

    res.status(201).json({ token, student });
  } catch (err) {
    // PostgreSQL unique violation (duplicate email)
    if (err.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, department, academic_year, bio, build_goal, created_at
       FROM students
       WHERE email = $1`,
      [email]
    );

    const row = result.rows[0];
    if (!row) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const passwordMatch = await bcrypt.compare(password, row.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Never send password_hash back to the client
    const { password_hash: _hidden, ...student } = row;
    const token = signToken(student);

    res.json({ token, student });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me (protected)
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, department, academic_year, bio, build_goal, created_at
       FROM students
       WHERE id = $1`,
      [req.user.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Student account not found' });
    }

    res.json({ student: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
