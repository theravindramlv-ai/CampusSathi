const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// GET /api/connections - list all connection requests involving the logged-in student
router.get('/connections', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const result = await pool.query(
      `SELECT
         c.id,
         c.requester_id,
         c.receiver_id,
         c.message,
         c.status,
         c.created_at,
         c.updated_at,
         p.id AS peer_id,
         p.full_name AS peer_name,
         p.department AS peer_department,
         p.academic_year AS peer_year
       FROM connection_requests c
       JOIN students p
         ON p.id = CASE WHEN c.requester_id = $1 THEN c.receiver_id ELSE c.requester_id END
       WHERE c.requester_id = $1 OR c.receiver_id = $1
       ORDER BY c.updated_at DESC`,
      [myId]
    );

    const connections = result.rows.map((row) => ({
      id: row.id,
      status: row.status,
      message: row.message,
      direction: row.requester_id === myId ? 'sent' : 'received',
      created_at: row.created_at,
      updated_at: row.updated_at,
      peer: {
        id: row.peer_id,
        full_name: row.peer_name,
        department: row.peer_department,
        academic_year: row.peer_year,
      },
    }));

    res.json({ connections });
  } catch (err) {
    next(err);
  }
});

// POST /api/connections - send a connection request to a peer
router.post('/connections', requireAuth, async (req, res, next) => {
  try {
    const requesterId = req.user.id;
    const receiverId = Number(req.body.receiverId);
    const message = String(req.body.message || '').trim().slice(0, 300);

    if (!Number.isInteger(receiverId) || receiverId <= 0) {
      return res.status(400).json({ error: 'Valid receiverId is required' });
    }
    if (receiverId === requesterId) {
      return res.status(400).json({ error: 'You cannot connect with yourself' });
    }

    const result = await pool.query(
      `INSERT INTO connection_requests (requester_id, receiver_id, message, status)
       VALUES ($1, $2, $3, 'pending')
       RETURNING id, requester_id, receiver_id, message, status, created_at`,
      [requesterId, receiverId, message]
    );

    res.status(201).json({ connection: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A connection request already exists with this student' });
    }
    if (err.code === '23503') {
      return res.status(404).json({ error: 'Student not found' });
    }
    next(err);
  }
});

// PATCH /api/connections/:id - accept, decline, or cancel a pending request
router.patch('/connections/:id', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const connId = Number(req.params.id);
    const action = String(req.body.action || '').trim();

    if (!Number.isInteger(connId) || connId <= 0) {
      return res.status(400).json({ error: 'Invalid connection id' });
    }

    const existingRes = await pool.query(
      'SELECT id, requester_id, receiver_id, status FROM connection_requests WHERE id = $1',
      [connId]
    );
    const conn = existingRes.rows[0];
    if (!conn) {
      return res.status(404).json({ error: 'Connection request not found' });
    }
    if (conn.requester_id !== myId && conn.receiver_id !== myId) {
      return res.status(403).json({ error: 'Not authorized to modify this connection' });
    }
    if (conn.status !== 'pending') {
      return res.status(400).json({ error: `Cannot update a request that is already ${conn.status}` });
    }

    let nextStatus;
    if (action === 'accept' || action === 'decline') {
      if (conn.receiver_id !== myId) {
        return res.status(403).json({ error: 'Only the recipient can accept or decline' });
      }
      nextStatus = action === 'accept' ? 'accepted' : 'declined';
    } else if (action === 'cancel') {
      if (conn.requester_id !== myId) {
        return res.status(403).json({ error: 'Only the sender can cancel a pending request' });
      }
      nextStatus = 'cancelled';
    } else {
      return res.status(400).json({ error: "Action must be 'accept', 'decline', or 'cancel'" });
    }

    const updated = await pool.query(
      `UPDATE connection_requests
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, requester_id, receiver_id, status, updated_at`,
      [nextStatus, connId]
    );

    res.json({ connection: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions - list upcoming & past sessions for logged-in student
router.get('/sessions', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const result = await pool.query(
      `SELECT
         s.id,
         s.connection_id,
         s.location_id,
         s.topic,
         s.scheduled_at,
         s.duration_mins,
         s.status,
         s.notes,
         s.created_at,
         l.name AS location_name,
         l.building AS location_building,
         p.id AS peer_id,
         p.full_name AS peer_name,
         p.department AS peer_department
       FROM sessions s
       JOIN connection_requests c ON c.id = s.connection_id
       JOIN students p
         ON p.id = CASE WHEN c.requester_id = $1 THEN c.receiver_id ELSE c.requester_id END
       LEFT JOIN campus_locations l ON l.id = s.location_id
       WHERE c.requester_id = $1 OR c.receiver_id = $1
       ORDER BY s.scheduled_at ASC`,
      [myId]
    );

    res.json({ sessions: result.rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions - propose an in-person session on an accepted connection
router.post('/sessions', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const connectionId = Number(req.body.connectionId);
    const locationId = req.body.locationId ? Number(req.body.locationId) : null;
    const topic = String(req.body.topic || '').trim().slice(0, 150);
    const scheduledAt = String(req.body.scheduledAt || '').trim();
    const durationMins = Number(req.body.durationMins || 60);
    const notes = String(req.body.notes || '').trim().slice(0, 400);

    if (!Number.isInteger(connectionId) || connectionId <= 0) {
      return res.status(400).json({ error: 'Valid connectionId is required' });
    }
    if (!topic) {
      return res.status(400).json({ error: 'Session topic is required' });
    }
    if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
      return res.status(400).json({ error: 'Valid date and time are required' });
    }
    if (!Number.isInteger(durationMins) || durationMins < 15 || durationMins > 240) {
      return res.status(400).json({ error: 'Duration must be between 15 and 240 minutes' });
    }

    const connRes = await pool.query(
      'SELECT id, requester_id, receiver_id, status FROM connection_requests WHERE id = $1',
      [connectionId]
    );
    const conn = connRes.rows[0];
    if (!conn) {
      return res.status(404).json({ error: 'Connection not found' });
    }
    if (conn.requester_id !== myId && conn.receiver_id !== myId) {
      return res.status(403).json({ error: 'Not authorized for this connection' });
    }
    if (conn.status !== 'accepted') {
      return res.status(400).json({ error: 'You can only schedule sessions after the connection is accepted' });
    }

    const result = await pool.query(
      `INSERT INTO sessions (connection_id, location_id, topic, scheduled_at, duration_mins, status, notes)
       VALUES ($1, $2, $3, $4, $5, 'proposed', $6)
       RETURNING id, connection_id, location_id, topic, scheduled_at, duration_mins, status, notes, created_at`,
      [connectionId, locationId, topic, scheduledAt, durationMins, notes]
    );

    res.status(201).json({ session: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/sessions/:id - update session status (confirm, complete, cancel)
router.patch('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const sessionId = Number(req.params.id);
    const nextStatus = String(req.body.status || '').trim();
    const allowed = ['confirmed', 'completed', 'cancelled'];

    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({ error: 'Invalid session id' });
    }
    if (!allowed.includes(nextStatus)) {
      return res.status(400).json({ error: "Status must be 'confirmed', 'completed', or 'cancelled'" });
    }

    const existing = await pool.query(
      `SELECT s.id, s.status, c.requester_id, c.receiver_id
       FROM sessions s
       JOIN connection_requests c ON c.id = s.connection_id
       WHERE s.id = $1`,
      [sessionId]
    );
    const row = existing.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (row.requester_id !== myId && row.receiver_id !== myId) {
      return res.status(403).json({ error: 'Not authorized to update this session' });
    }

    const updated = await pool.query(
      `UPDATE sessions
       SET status = $1
       WHERE id = $2
       RETURNING id, connection_id, topic, scheduled_at, duration_mins, status`,
      [nextStatus, sessionId]
    );

    res.json({ session: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
