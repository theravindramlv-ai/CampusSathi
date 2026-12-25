const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const catalogRouter = require('./routes/catalog');
const authRouter = require('./routes/auth');
const profileRouter = require('./routes/profile');
const matchesRouter = require('./routes/matches');
const connectionsRouter = require('./routes/connections');
const collabRouter = require('./routes/collab');

const app = express();

// Core middleware
app.use(cors());
app.use(express.json());

// Serve frontend static files (so http://localhost:3000/ loads CampusSaathi UI)
app.use(express.static(path.resolve(__dirname, '../../frontend')));

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'campussaathi-api',
    timestamp: new Date().toISOString(),
  });
});

// Database connectivity check
app.get('/api/health/db', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT NOW() AS server_time');
    res.json({ status: 'ok', database: 'connected', serverTime: result.rows[0].server_time });
  } catch (err) {
    next(err);
  }
});

// Auth routes
app.use('/api/auth', authRouter);

// Profile, skills & availability routes (protected)
app.use('/api/profile', profileRouter);

// Matching engine routes (protected)
app.use('/api/matches', matchesRouter);

// Connections & sessions routes (protected)
app.use('/api', connectionsRouter);

// Project Collaboration & Skill Marathons routes (protected)
app.use('/api', collabRouter);

// Catalog routes (skills & campus locations)
app.use('/api', catalogRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Centralized error handler
app.use((err, req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error' : err.message,
  });
});

module.exports = app;
