const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// Clean phone number to digits for safe wa.me links (returns '' if invalid)
function normalizeWhatsApp(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // If user entered a 10-digit Indian mobile number, prepend 91
  const full = digits.length === 10 ? `91${digits}` : digits;
  if (full.length < 10 || full.length > 15) return null;
  return full;
}

function buildWhatsAppUrl(phone, text) {
  if (!phone) return '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

// Parse comma-separated tech stack or array into clean unique tags
function parseTechStack(input) {
  const raw = Array.isArray(input) ? input : String(input || '').split(',');
  const seen = new Set();
  const tags = [];
  for (const item of raw) {
    const clean = String(item || '').trim().slice(0, 40);
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      tags.push(clean);
    }
  }
  return tags.slice(0, 12);
}

// ================= PROJECT COLLABORATION =================

// GET /api/projects - list all collaborative projects with members & WhatsApp link
router.get('/projects', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const [projRes, memRes] = await Promise.all([
      pool.query(
        `SELECT
           p.id, p.creator_id, p.title, p.description, p.tech_stack,
           p.whatsapp_number, p.status, p.created_at,
           s.full_name AS creator_name, s.department AS creator_department, s.academic_year AS creator_year
         FROM projects p
         JOIN students s ON s.id = p.creator_id
         ORDER BY p.created_at DESC`
      ),
      pool.query(
        `SELECT pm.project_id, pm.student_id, pm.role, s.full_name, s.department
         FROM project_members pm
         JOIN students s ON s.id = pm.student_id
         ORDER BY pm.joined_at ASC`
      ),
    ]);

    const membersByProject = new Map();
    for (const m of memRes.rows) {
      if (!membersByProject.has(m.project_id)) membersByProject.set(m.project_id, []);
      membersByProject.get(m.project_id).push({
        student_id: m.student_id,
        full_name: m.full_name,
        department: m.department,
        role: m.role,
      });
    }

    const projects = projRes.rows.map((p) => {
      const members = membersByProject.get(p.id) || [];
      const isMember = members.some((m) => m.student_id === myId);
      const isCreator = p.creator_id === myId;
      return {
        id: p.id,
        title: p.title,
        description: p.description,
        tech_stack: p.tech_stack || [],
        status: p.status,
        created_at: p.created_at,
        creator: {
          id: p.creator_id,
          full_name: p.creator_name,
          department: p.creator_department,
          academic_year: p.creator_year,
        },
        members,
        isMember,
        isCreator,
        hasWhatsApp: Boolean(p.whatsapp_number),
        whatsappUrl: buildWhatsAppUrl(
          p.whatsapp_number,
          `Hi ${p.creator_name}! I saw your project "${p.title}" on CampusSaathi and would love to collaborate.`
        ),
      };
    });

    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects - publish a new project idea for collaboration
router.post('/projects', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const title = String(req.body.title || '').trim().slice(0, 120);
    const description = String(req.body.description || '').trim().slice(0, 1000);
    const techStack = parseTechStack(req.body.techStack);
    const phone = normalizeWhatsApp(req.body.whatsappNumber);

    if (!title || !description) {
      return res.status(400).json({ error: 'Project title and description are required' });
    }
    if (!techStack.length) {
      return res.status(400).json({ error: 'Add at least one technology (comma-separated)' });
    }
    if (phone === null) {
      return res.status(400).json({ error: 'Enter a valid WhatsApp number (10–15 digits) or leave blank' });
    }

    const result = await pool.query(
      `INSERT INTO projects (creator_id, title, description, tech_stack, whatsapp_number, status)
       VALUES ($1, $2, $3, $4, $5, 'open')
       RETURNING id, title, description, tech_stack, status, created_at`,
      [myId, title, description, techStack, phone]
    );
    const project = result.rows[0];

    // Auto-add creator as Project Lead
    await pool.query(
      `INSERT INTO project_members (project_id, student_id, role)
       VALUES ($1, $2, 'Lead')
       ON CONFLICT (project_id, student_id) DO NOTHING`,
      [project.id, myId]
    );

    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/join - join a project as collaborator
router.post('/projects/:id/join', requireAuth, async (req, res, next) => {
  try {
    const projectId = Number(req.params.id);
    const role = String(req.body?.role || 'Collaborator').trim().slice(0, 60) || 'Collaborator';
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Invalid project id' });
    }

    await pool.query(
      `INSERT INTO project_members (project_id, student_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (project_id, student_id) DO UPDATE SET role = EXCLUDED.role`,
      [projectId, req.user.id, role]
    );

    res.status(201).json({ joined: true, projectId });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Project not found' });
    next(err);
  }
});

// DELETE /api/projects/:id/join - leave a project team
router.delete('/projects/:id/join', requireAuth, async (req, res, next) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Invalid project id' });
    }

    await pool.query(
      'DELETE FROM project_members WHERE project_id = $1 AND student_id = $2',
      [projectId, req.user.id]
    );

    res.json({ left: true, projectId });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/projects/:id - update own project status (open / in_progress / completed)
router.patch('/projects/:id', requireAuth, async (req, res, next) => {
  try {
    const projectId = Number(req.params.id);
    const status = String(req.body.status || '').trim();
    const valid = ['open', 'in_progress', 'completed'];

    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Invalid project id' });
    }
    if (!valid.includes(status)) {
      return res.status(400).json({ error: "Status must be 'open', 'in_progress', or 'completed'" });
    }

    const result = await pool.query(
      `UPDATE projects
       SET status = $1
       WHERE id = $2 AND creator_id = $3
       RETURNING id, title, status`,
      [status, projectId, req.user.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Project not found or not owned by you' });
    }
    res.json({ project: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id - delete own project
router.delete('/projects/:id', requireAuth, async (req, res, next) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Invalid project id' });
    }
    const result = await pool.query(
      'DELETE FROM projects WHERE id = $1 AND creator_id = $2 RETURNING id',
      [projectId, req.user.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Project not found or not owned by you' });
    }
    res.json({ deletedId: result.rows[0].id });
  } catch (err) {
    next(err);
  }
});

// ================= SKILL MARATHONS =================

// GET /api/marathons - list all skill marathons (optional ?stage=beginner)
router.get('/marathons', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const stageFilter = String(req.query.stage || '').trim();
    const validStages = ['beginner', 'intermediate', 'advanced'];

    const [marRes, partRes, noteRes] = await Promise.all([
      validStages.includes(stageFilter)
        ? pool.query(
            `SELECT m.*, s.full_name AS creator_name, s.department AS creator_department
             FROM skill_marathons m
             JOIN students s ON s.id = m.creator_id
             WHERE m.stage = $1
             ORDER BY m.created_at DESC`,
            [stageFilter]
          )
        : pool.query(
            `SELECT m.*, s.full_name AS creator_name, s.department AS creator_department
             FROM skill_marathons m
             JOIN students s ON s.id = m.creator_id
             ORDER BY m.created_at DESC`
          ),
      pool.query(
        `SELECT mp.marathon_id, mp.student_id, mp.progress_pct, s.full_name, s.department
         FROM marathon_participants mp
         JOIN students s ON s.id = mp.student_id
         ORDER BY mp.progress_pct DESC, mp.joined_at ASC`
      ),
      pool.query(
        `SELECT mn.id, mn.marathon_id, mn.student_id, mn.message, mn.created_at, s.full_name
         FROM marathon_notes mn
         JOIN students s ON s.id = mn.student_id
         ORDER BY mn.created_at ASC`
      ),
    ]);

    const partsByM = new Map();
    for (const p of partRes.rows) {
      if (!partsByM.has(p.marathon_id)) partsByM.set(p.marathon_id, []);
      partsByM.get(p.marathon_id).push(p);
    }

    const notesByM = new Map();
    for (const n of noteRes.rows) {
      if (!notesByM.has(n.marathon_id)) notesByM.set(n.marathon_id, []);
      notesByM.get(n.marathon_id).push(n);
    }

    const marathons = marRes.rows.map((m) => {
      const participants = partsByM.get(m.id) || [];
      const notes = notesByM.get(m.id) || [];
      const myEntry = participants.find((p) => p.student_id === myId);
      const avgProgress = participants.length
        ? Math.round(participants.reduce((sum, p) => sum + p.progress_pct, 0) / participants.length)
        : 0;

      return {
        id: m.id,
        title: m.title,
        skill_id: m.skill_id,
        skill_name: m.skill_name,
        stage: m.stage,
        goal: m.goal,
        duration_days: m.duration_days,
        created_at: m.created_at,
        creator: {
          id: m.creator_id,
          full_name: m.creator_name,
          department: m.creator_department,
        },
        participants,
        notes: notes.slice(-8),
        isJoined: Boolean(myEntry),
        isCreator: m.creator_id === myId,
        myProgress: myEntry ? myEntry.progress_pct : 0,
        avgProgress,
        hasWhatsApp: Boolean(m.whatsapp_number),
        whatsappUrl: buildWhatsAppUrl(
          m.whatsapp_number,
          `Hi ${m.creator_name}! I joined the "${m.title}" (${m.stage} ${m.skill_name}) Skill Marathon on CampusSaathi!`
        ),
      };
    });

    res.json({ marathons });
  } catch (err) {
    next(err);
  }
});

// POST /api/marathons - start a new Skill Marathon
router.post('/marathons', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const title = String(req.body.title || '').trim().slice(0, 120);
    const skillName = String(req.body.skillName || '').trim().slice(0, 80);
    const skillId = req.body.skillId ? Number(req.body.skillId) : null;
    const stage = String(req.body.stage || 'beginner').trim();
    const goal = String(req.body.goal || '').trim().slice(0, 600);
    const durationDays = Number(req.body.durationDays || 14);
    const phone = normalizeWhatsApp(req.body.whatsappNumber);

    if (!title || !skillName || !goal) {
      return res.status(400).json({ error: 'Title, skill, and marathon goal are required' });
    }
    if (!['beginner', 'intermediate', 'advanced'].includes(stage)) {
      return res.status(400).json({ error: 'Stage must be beginner, intermediate, or advanced' });
    }
    if (!Number.isInteger(durationDays) || durationDays < 3 || durationDays > 90) {
      return res.status(400).json({ error: 'Duration must be between 3 and 90 days' });
    }
    if (phone === null) {
      return res.status(400).json({ error: 'Enter a valid WhatsApp number (10–15 digits) or leave blank' });
    }

    const result = await pool.query(
      `INSERT INTO skill_marathons (creator_id, skill_id, skill_name, title, stage, goal, duration_days, whatsapp_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [myId, skillId, skillName, title, stage, goal, durationDays, phone]
    );
    const marathon = result.rows[0];

    await pool.query(
      `INSERT INTO marathon_participants (marathon_id, student_id, progress_pct)
       VALUES ($1, $2, 0)
       ON CONFLICT (marathon_id, student_id) DO NOTHING`,
      [marathon.id, myId]
    );

    res.status(201).json({ marathon });
  } catch (err) {
    next(err);
  }
});

// POST /api/marathons/:id/join - join a Skill Marathon
router.post('/marathons/:id/join', requireAuth, async (req, res, next) => {
  try {
    const marathonId = Number(req.params.id);
    if (!Number.isInteger(marathonId) || marathonId <= 0) {
      return res.status(400).json({ error: 'Invalid marathon id' });
    }

    await pool.query(
      `INSERT INTO marathon_participants (marathon_id, student_id, progress_pct)
       VALUES ($1, $2, 0)
       ON CONFLICT (marathon_id, student_id) DO NOTHING`,
      [marathonId, req.user.id]
    );

    res.status(201).json({ joined: true, marathonId });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Marathon not found' });
    next(err);
  }
});

// DELETE /api/marathons/:id/join - leave a Skill Marathon
router.delete('/marathons/:id/join', requireAuth, async (req, res, next) => {
  try {
    const marathonId = Number(req.params.id);
    if (!Number.isInteger(marathonId) || marathonId <= 0) {
      return res.status(400).json({ error: 'Invalid marathon id' });
    }
    await pool.query(
      'DELETE FROM marathon_participants WHERE marathon_id = $1 AND student_id = $2',
      [marathonId, req.user.id]
    );
    res.json({ left: true, marathonId });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/marathons/:id - delete own Skill Marathon
router.delete('/marathons/:id', requireAuth, async (req, res, next) => {
  try {
    const marathonId = Number(req.params.id);
    if (!Number.isInteger(marathonId) || marathonId <= 0) {
      return res.status(400).json({ error: 'Invalid marathon id' });
    }
    const result = await pool.query(
      'DELETE FROM skill_marathons WHERE id = $1 AND creator_id = $2 RETURNING id',
      [marathonId, req.user.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Marathon not found or not owned by you' });
    }
    res.json({ deletedId: result.rows[0].id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/marathons/:id/progress - update your own progress ring %
router.patch('/marathons/:id/progress', requireAuth, async (req, res, next) => {
  try {
    const marathonId = Number(req.params.id);
    const progressPct = Number(req.body.progressPct);
    if (!Number.isInteger(marathonId) || marathonId <= 0) {
      return res.status(400).json({ error: 'Invalid marathon id' });
    }
    if (!Number.isInteger(progressPct) || progressPct < 0 || progressPct > 100) {
      return res.status(400).json({ error: 'Progress must be between 0 and 100' });
    }

    const result = await pool.query(
      `UPDATE marathon_participants
       SET progress_pct = $1
       WHERE marathon_id = $2 AND student_id = $3
       RETURNING progress_pct`,
      [progressPct, marathonId, req.user.id]
    );
    if (!result.rows[0]) {
      return res.status(400).json({ error: 'Join this marathon first to update progress' });
    }
    res.json({ marathonId, progressPct: result.rows[0].progress_pct });
  } catch (err) {
    next(err);
  }
});

// POST /api/marathons/:id/notes - post a discussion check-in inside a marathon
router.post('/marathons/:id/notes', requireAuth, async (req, res, next) => {
  try {
    const marathonId = Number(req.params.id);
    const message = String(req.body.message || '').trim().slice(0, 400);
    if (!Number.isInteger(marathonId) || marathonId <= 0) {
      return res.status(400).json({ error: 'Invalid marathon id' });
    }
    if (!message) {
      return res.status(400).json({ error: 'Write a quick note or question first' });
    }

    const memberCheck = await pool.query(
      'SELECT 1 FROM marathon_participants WHERE marathon_id = $1 AND student_id = $2',
      [marathonId, req.user.id]
    );
    if (!memberCheck.rows[0]) {
      return res.status(403).json({ error: 'Join this marathon to post in the discussion' });
    }

    const result = await pool.query(
      `INSERT INTO marathon_notes (marathon_id, student_id, message)
       VALUES ($1, $2, $3)
       RETURNING id, marathon_id, student_id, message, created_at`,
      [marathonId, req.user.id, message]
    );

    res.status(201).json({ note: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
