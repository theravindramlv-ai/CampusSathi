const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function main() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set');

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  const migrationSql = fs.readFileSync(
    path.resolve(__dirname, '../../../docs/MIGRATION_V2.sql'),
    'utf8'
  );
  await client.query(migrationSql);
  console.log('Applied docs/MIGRATION_V2.sql.');

  const peersRes = await client.query(
    `SELECT id, email FROM students WHERE email = ANY($1)`,
    [[
      'aarav.demo@campussaathi.local',
      'priya.demo@campussaathi.local',
      'rohan.demo@campussaathi.local',
      'ananya.demo@campussaathi.local',
    ]]
  );
  const peerId = new Map(peersRes.rows.map((r) => [r.email, r.id]));
  const aarav = peerId.get('aarav.demo@campussaathi.local');
  const priya = peerId.get('priya.demo@campussaathi.local');
  const rohan = peerId.get('rohan.demo@campussaathi.local');
  const ananya = peerId.get('ananya.demo@campussaathi.local');

  // Seed Projects (only if table is empty)
  const projCount = (await client.query('SELECT COUNT(*)::int AS c FROM projects')).rows[0].c;
  if (projCount === 0 && aarav && priya) {
    const p1 = (await client.query(
      `INSERT INTO projects (creator_id, title, description, tech_stack, whatsapp_number, status)
       VALUES ($1, $2, $3, $4, $5, 'open') RETURNING id`,
      [
        aarav,
        'Campus Hackathon Team Finder',
        'Building a fast web app where college students post hackathon ideas, list needed roles, and form balanced teams overnight.',
        ['Node.js', 'PostgreSQL', 'React', 'REST API'],
        '919876543210',
      ]
    )).rows[0].id;
    await client.query(
      `INSERT INTO project_members (project_id, student_id, role) VALUES ($1, $2, 'Lead'), ($1, $3, 'UI/UX') ON CONFLICT DO NOTHING`,
      [p1, aarav, priya]
    );

    const p2 = (await client.query(
      `INSERT INTO projects (creator_id, title, description, tech_stack, whatsapp_number, status)
       VALUES ($1, $2, $3, $4, $5, 'in_progress') RETURNING id`,
      [
        ananya || priya,
        'Smart Library Seat Tracker',
        'Lightweight dashboard helping students check quiet study table availability and coordinate group study rooms before exams.',
        ['Python', 'FastAPI', 'JavaScript', 'Docker'],
        '919811223344',
      ]
    )).rows[0].id;
    await client.query(
      `INSERT INTO project_members (project_id, student_id, role) VALUES ($1, $2, 'Lead') ON CONFLICT DO NOTHING`,
      [p2, ananya || priya]
    );
    console.log('Seeded 2 demo collaborative projects.');
  }

  // Seed Skill Marathons (only if table is empty)
  const marCount = (await client.query('SELECT COUNT(*)::int AS c FROM skill_marathons')).rows[0].c;
  if (marCount === 0 && rohan && priya) {
    const m1 = (await client.query(
      `INSERT INTO skill_marathons (creator_id, skill_name, title, stage, goal, duration_days, whatsapp_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        rohan,
        'Data Structures & Algorithms',
        '21-Day DSA Consistency Sprint',
        'intermediate',
        'Solve 2 medium graph/DP problems every day and discuss approaches together every evening at 6 PM.',
        21,
        '919822334455',
      ]
    )).rows[0].id;
    await client.query(
      `INSERT INTO marathon_participants (marathon_id, student_id, progress_pct)
       VALUES ($1, $2, 45), ($1, $3, 35) ON CONFLICT DO NOTHING`,
      [m1, rohan, priya]
    );
    await client.query(
      `INSERT INTO marathon_notes (marathon_id, student_id, message)
       VALUES
         ($1, $2, 'Day 6 done! Finished BFS/DFS grid problems — anyone want to compare clean solutions?'),
         ($1, $3, 'Wrapping up Day 5 tonight, let us review Dijkstra together tomorrow!')`,
      [m1, rohan, priya]
    );

    const m2 = (await client.query(
      `INSERT INTO skill_marathons (creator_id, skill_name, title, stage, goal, duration_days, whatsapp_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        aarav || priya,
        'React',
        '14-Day React Zero-to-App Marathon',
        'beginner',
        'Starting from components & props together — build 3 mini apps side-by-side and debug hooks in real time.',
        14,
        '919876543210',
      ]
    )).rows[0].id;
    await client.query(
      `INSERT INTO marathon_participants (marathon_id, student_id, progress_pct)
       VALUES ($1, $2, 25) ON CONFLICT DO NOTHING`,
      [m2, aarav || priya]
    );
    await client.query(
      `INSERT INTO marathon_notes (marathon_id, student_id, message)
       VALUES ($1, $2, 'Just built a counter & todo app with useState! Looking for fellow beginners to stay accountable.')`,
      [m2, aarav || priya]
    );
    console.log('Seeded 2 demo skill marathons.');
  }

  await client.end();
}

main().catch((err) => {
  console.error('v2 migration failed:', err.message || err);
  process.exit(1);
});
