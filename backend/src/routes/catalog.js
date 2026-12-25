const express = require('express');
const pool = require('../db');

const router = express.Router();

// GET /api/skills - list all canonical skills (optional ?category=web)
router.get('/skills', async (req, res, next) => {
  try {
    const { category } = req.query;

    const result = category
      ? await pool.query(
          'SELECT id, name, category FROM skills WHERE category = $1 ORDER BY name',
          [category]
        )
      : await pool.query('SELECT id, name, category FROM skills ORDER BY category, name');

    res.json({ skills: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/locations - list campus meeting spots
router.get('/locations', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, name, building, description FROM campus_locations ORDER BY building, name'
    );
    res.json({ locations: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
