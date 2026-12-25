const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// All routes in this file require a valid JWT
router.use(requireAuth);

// GET /api/profile/me - full profile, learn/teach skills, and availability
router.get('/me', async (req, res, next) => {
  try {
    const studentId = req.user.id;

    const [studentRes, skillsRes, availRes] = await Promise.all([
      pool.query(
        `SELECT id, full_name, email, department, academic_year, bio, build_goal, created_at, updated_at
         FROM students
         WHERE id = $1`,
        [studentId]
      ),
      pool.query(
        `SELECT ss.id, ss.skill_id, s.name, s.category, ss.kind, ss.proficiency
         FROM student_skills ss
         JOIN skills s ON s.id = ss.skill_id
         WHERE ss.student_id = $1
         ORDER BY s.name`,
        [studentId]
      ),
      pool.query(
        `SELECT id, day_of_week, start_time, end_time
         FROM availability_slots
         WHERE student_id = $1
         ORDER BY day_of_week, start_time`,
        [studentId]
      ),
    ]);

    if (!studentRes.rows[0]) {
      return res.status(404).json({ error: 'Student account not found' });
    }

    const learnSkills = skillsRes.rows.filter((row) => row.kind === 'learn');
    const teachSkills = skillsRes.rows.filter((row) => row.kind === 'teach');

    res.json({
      student: studentRes.rows[0],
      learnSkills,
      teachSkills,
      availability: availRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/profile/me - update bio, build_goal, department, academic_year, full_name
router.put('/me', async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const fullName = String(req.body.fullName || '').trim();
    const department = String(req.body.department || '').trim();
    const academicYear = Number(req.body.academicYear);
    const bio = String(req.body.bio || '').trim().slice(0, 500);
    const buildGoal = String(req.body.buildGoal || '').trim().slice(0, 500);

    if (!fullName || !department) {
      return res.status(400).json({ error: 'Full name and department are required' });
    }
    if (!Number.isInteger(academicYear) || academicYear < 1 || academicYear > 5) {
      return res.status(400).json({ error: 'Academic year must be between 1 and 5' });
    }

    const result = await pool.query(
      `UPDATE students
       SET full_name = $1,
           department = $2,
           academic_year = $3,
           bio = $4,
           build_goal = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, full_name, email, department, academic_year, bio, build_goal, updated_at`,
      [fullName, department, academicYear, bio, buildGoal, studentId]
    );

    res.json({ student: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/profile/skills - add or update a learn/teach skill
router.post('/skills', async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const skillId = Number(req.body.skillId);
    const kind = String(req.body.kind || '').trim();
    const proficiency = Number(req.body.proficiency);

    if (!Number.isInteger(skillId) || skillId <= 0) {
      return res.status(400).json({ error: 'Select a valid skill' });
    }
    if (kind !== 'learn' && kind !== 'teach') {
      return res.status(400).json({ error: "Skill kind must be 'learn' or 'teach'" });
    }
    if (!Number.isInteger(proficiency) || proficiency < 1 || proficiency > 5) {
      return res.status(400).json({ error: 'Proficiency must be between 1 and 5' });
    }

    const result = await pool.query(
      `INSERT INTO student_skills (student_id, skill_id, kind, proficiency)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (student_id, skill_id, kind)
       DO UPDATE SET proficiency = EXCLUDED.proficiency
       RETURNING id, skill_id, kind, proficiency`,
      [studentId, skillId, kind, proficiency]
    );

    const skillInfo = await pool.query(
      'SELECT name, category FROM skills WHERE id = $1',
      [skillId]
    );

    res.status(201).json({
      skill: { ...result.rows[0], ...skillInfo.rows[0] },
    });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(400).json({ error: 'Selected skill does not exist' });
    }
    next(err);
  }
});

// DELETE /api/profile/skills/:id - remove one of your own learn/teach skills
router.delete('/skills/:id', async (req, res, next) => {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return res.status(400).json({ error: 'Invalid skill entry id' });
    }

    const result = await pool.query(
      'DELETE FROM student_skills WHERE id = $1 AND student_id = $2 RETURNING id',
      [entryId, req.user.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Skill entry not found' });
    }

    res.json({ deletedId: result.rows[0].id });
  } catch (err) {
    next(err);
  }
});

// POST /api/profile/availability - add a weekly time slot
router.post('/availability', async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const dayOfWeek = Number(req.body.dayOfWeek);
    const startTime = String(req.body.startTime || '').trim();
    const endTime = String(req.body.endTime || '').trim();

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      return res.status(400).json({ error: 'Day of week must be between 0 (Sun) and 6 (Sat)' });
    }
    if (!startTime || !endTime) {
      return res.status(400).json({ error: 'Start time and end time are required' });
    }
    if (endTime <= startTime) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const result = await pool.query(
      `INSERT INTO availability_slots (student_id, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4)
       RETURNING id, day_of_week, start_time, end_time`,
      [studentId, dayOfWeek, startTime, endTime]
    );

    res.status(201).json({ slot: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/profile/availability/:id - delete one of your own slots
router.delete('/availability/:id', async (req, res, next) => {
  try {
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      return res.status(400).json({ error: 'Invalid slot id' });
    }

    const result = await pool.query(
      'DELETE FROM availability_slots WHERE id = $1 AND student_id = $2 RETURNING id',
      [slotId, req.user.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Availability slot not found' });
    }

    res.json({ deletedId: result.rows[0].id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
