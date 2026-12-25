const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// Helper: convert "HH:MM:SS" or "HH:MM" to minutes since midnight
function toMinutes(timeStr) {
  const [h, m] = String(timeStr).split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(total) {
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// Compute overlapping weekly slots between two students
function findOverlappingSlots(mySlots, otherSlots) {
  const overlaps = [];
  for (const mine of mySlots) {
    for (const theirs of otherSlots) {
      if (mine.day_of_week !== theirs.day_of_week) continue;
      const start = Math.max(toMinutes(mine.start_time), toMinutes(theirs.start_time));
      const end = Math.min(toMinutes(mine.end_time), toMinutes(theirs.end_time));
      if (end > start) {
        overlaps.push({
          day_of_week: mine.day_of_week,
          start_time: formatMinutes(start),
          end_time: formatMinutes(end),
        });
      }
    }
  }
  return overlaps;
}

// GET /api/matches - rank compatible campus peers for the logged-in student
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;

    // Fetch all students (excluding password_hash & email for privacy), skills, and availability
    const [studentsRes, skillsRes, slotsRes] = await Promise.all([
      pool.query(
        `SELECT id, full_name, department, academic_year, bio, build_goal
         FROM students
         ORDER BY id`
      ),
      pool.query(
        `SELECT ss.student_id, ss.skill_id, s.name, ss.kind, ss.proficiency
         FROM student_skills ss
         JOIN skills s ON s.id = ss.skill_id`
      ),
      pool.query(
        `SELECT student_id, day_of_week, start_time, end_time
         FROM availability_slots
         ORDER BY day_of_week, start_time`
      ),
    ]);

    // Group skills & slots by student_id
    const skillsByStudent = new Map();
    for (const row of skillsRes.rows) {
      if (!skillsByStudent.has(row.student_id)) {
        skillsByStudent.set(row.student_id, { learn: [], teach: [] });
      }
      skillsByStudent.get(row.student_id)[row.kind].push({
        skill_id: row.skill_id,
        name: row.name,
        proficiency: row.proficiency,
      });
    }

    const slotsByStudent = new Map();
    for (const row of slotsRes.rows) {
      if (!slotsByStudent.has(row.student_id)) {
        slotsByStudent.set(row.student_id, []);
      }
      slotsByStudent.get(row.student_id).push(row);
    }

    const mySkills = skillsByStudent.get(myId) || { learn: [], teach: [] };
    const mySlots = slotsByStudent.get(myId) || [];
    const myLearnIds = new Set(mySkills.learn.map((s) => s.skill_id));
    const myTeachIds = new Set(mySkills.teach.map((s) => s.skill_id));

    const matches = [];

    for (const peer of studentsRes.rows) {
      if (peer.id === myId) continue;

      const peerSkills = skillsByStudent.get(peer.id) || { learn: [], teach: [] };
      const peerSlots = slotsByStudent.get(peer.id) || [];

      // 1. Skills the peer can TEACH that I want to LEARN
      const theyCanTeachYou = peerSkills.teach.filter((s) => myLearnIds.has(s.skill_id));

      // 2. Skills I can TEACH that the peer wants to LEARN
      const youCanTeachThem = peerSkills.learn.filter((s) => myTeachIds.has(s.skill_id));

      // 3. Overlapping weekly availability
      const sharedSlots = findOverlappingSlots(mySlots, peerSlots);

      // Transparent scoring formula
      let score = 0;
      for (const s of theyCanTeachYou) {
        score += 20 + s.proficiency * 2;
      }
      score += youCanTeachThem.length * 15;
      score += Math.min(sharedSlots.length, 3) * 12;

      const isMutual = theyCanTeachYou.length > 0 && youCanTeachThem.length > 0;
      if (isMutual) score += 10;

      if (score === 0) continue;

      matches.push({
        student: peer,
        score,
        isMutual,
        theyCanTeachYou,
        youCanTeachThem,
        sharedSlots,
      });
    }

    matches.sort((a, b) => b.score - a.score);

    res.json({
      matches,
      meta: {
        myLearnCount: mySkills.learn.length,
        myTeachCount: mySkills.teach.length,
        mySlotCount: mySlots.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
