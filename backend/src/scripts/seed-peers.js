const path = require('path');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const pool = require('../db');

const DEMO_PEERS = [
  {
    fullName: 'Aarav Verma',
    email: 'aarav.demo@campussaathi.local',
    department: 'Computer Science',
    academicYear: 3,
    bio: 'Love building REST APIs and explaining backend concepts.',
    buildGoal: 'A campus hackathon team-finder app',
    teach: [
      ['Node.js', 5],
      ['SQL & PostgreSQL', 4],
      ['Git & GitHub', 5],
    ],
    learn: [
      ['React', 2],
      ['UI/UX Design', 1],
    ],
    slots: [
      [1, '16:00', '18:00'],
      [3, '15:30', '17:30'],
      [5, '14:00', '16:00'],
    ],
  },
  {
    fullName: 'Priya Nair',
    email: 'priya.demo@campussaathi.local',
    department: 'Information Technology',
    academicYear: 4,
    bio: 'Frontend enthusiast & DSA mentor for juniors.',
    buildGoal: 'Interactive algorithm visualizer for campus labs',
    teach: [
      ['React', 5],
      ['HTML & CSS', 5],
      ['JavaScript', 4],
      ['UI/UX Design', 4],
    ],
    learn: [
      ['Docker', 2],
      ['Linux', 2],
      ['Node.js', 3],
    ],
    slots: [
      [2, '16:00', '18:00'],
      [4, '16:00', '17:30'],
      [6, '10:00', '12:00'],
    ],
  },
  {
    fullName: 'Rohan Kulkarni',
    email: 'rohan.demo@campussaathi.local',
    department: 'Computer Science',
    academicYear: 2,
    bio: 'Preparing for internships with C++ and core CS subjects.',
    buildGoal: 'Peer-reviewed DSA sheet tracker',
    teach: [
      ['C++', 5],
      ['Data Structures & Algorithms', 4],
      ['Operating Systems', 3],
    ],
    learn: [
      ['JavaScript', 2],
      ['SQL & PostgreSQL', 2],
      ['Git & GitHub', 2],
    ],
    slots: [
      [1, '16:30', '18:30'],
      [2, '17:00', '18:30'],
      [5, '15:00', '17:00'],
    ],
  },
  {
    fullName: 'Ananya Deshmukh',
    email: 'ananya.demo@campussaathi.local',
    department: 'AI & Data Science',
    academicYear: 3,
    bio: 'Python & ML nerd who enjoys whiteboarding concepts at the library.',
    buildGoal: 'Smart campus study-group recommender',
    teach: [
      ['Python', 5],
      ['Machine Learning', 4],
      ['Linux', 4],
    ],
    learn: [
      ['HTML & CSS', 2],
      ['Docker', 2],
      ['React', 1],
    ],
    slots: [
      [3, '16:00', '18:00'],
      [4, '15:00', '17:00'],
      [6, '11:00', '13:00'],
    ],
  },
];

async function main() {
  const skillsRes = await pool.query('SELECT id, name FROM skills');
  const skillIdByName = new Map(skillsRes.rows.map((r) => [r.name, r.id]));
  const demoHash = await bcrypt.hash('demo-peer-not-for-login', 10);

  let inserted = 0;

  for (const peer of DEMO_PEERS) {
    const existing = await pool.query('SELECT id FROM students WHERE email = $1', [peer.email]);
    let studentId;

    if (existing.rows[0]) {
      studentId = existing.rows[0].id;
    } else {
      const res = await pool.query(
        `INSERT INTO students (full_name, email, password_hash, department, academic_year, bio, build_goal)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [peer.fullName, peer.email, demoHash, peer.department, peer.academicYear, peer.bio, peer.buildGoal]
      );
      studentId = res.rows[0].id;
      inserted++;
    }

    for (const [name, level] of peer.teach) {
      const skillId = skillIdByName.get(name);
      if (!skillId) continue;
      await pool.query(
        `INSERT INTO student_skills (student_id, skill_id, kind, proficiency)
         VALUES ($1, $2, 'teach', $3)
         ON CONFLICT (student_id, skill_id, kind) DO UPDATE SET proficiency = EXCLUDED.proficiency`,
        [studentId, skillId, level]
      );
    }

    for (const [name, level] of peer.learn) {
      const skillId = skillIdByName.get(name);
      if (!skillId) continue;
      await pool.query(
        `INSERT INTO student_skills (student_id, skill_id, kind, proficiency)
         VALUES ($1, $2, 'learn', $3)
         ON CONFLICT (student_id, skill_id, kind) DO UPDATE SET proficiency = EXCLUDED.proficiency`,
        [studentId, skillId, level]
      );
    }

    const slotCountRes = await pool.query(
      'SELECT COUNT(*)::int AS count FROM availability_slots WHERE student_id = $1',
      [studentId]
    );
    if (slotCountRes.rows[0].count === 0) {
      for (const [day, start, end] of peer.slots) {
        await pool.query(
          `INSERT INTO availability_slots (student_id, day_of_week, start_time, end_time)
           VALUES ($1, $2, $3, $4)`,
          [studentId, day, start, end]
        );
      }
    }
  }

  console.log(`Demo peers ready (${inserted} newly added, ${DEMO_PEERS.length} total demo accounts).`);
  await pool.end();
}

main().catch((err) => {
  console.error('Failed to seed demo peers:', err.message || err);
  process.exit(1);
});
