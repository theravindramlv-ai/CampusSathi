const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = require('../src/app');
const pool = require('../src/db');

describe('CampusSaathi API Integration Tests', () => {
  let server;
  let baseUrl;
  let authHeader;
  let token;
  let projectId;
  let marathonId;
  const testEmail = `autotest-${Date.now()}@campussaathi.test`;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await pool.query('DELETE FROM students WHERE email = $1', [testEmail]);
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('serves the frontend HTML at GET /', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('CampusSaathi'));
    assert.ok(html.includes('orbitStage'));
  });

  it('responds ok on GET /api/health and /api/health/db', async () => {
    const [h, db] = await Promise.all([
      fetch(`${baseUrl}/api/health`),
      fetch(`${baseUrl}/api/health/db`),
    ]);
    assert.equal(h.status, 200);
    assert.equal(db.status, 200);
  });

  it('serves public skills and campus locations', async () => {
    const [skillsRes, locsRes] = await Promise.all([
      fetch(`${baseUrl}/api/skills`),
      fetch(`${baseUrl}/api/locations`),
    ]);
    assert.equal(skillsRes.status, 200);
    assert.equal(locsRes.status, 200);
    const { skills } = await skillsRes.json();
    const { locations } = await locsRes.json();
    assert.ok(skills.length > 0);
    assert.ok(locations.length > 0);
  });

  it('blocks unauthenticated access to protected routes', async () => {
    for (const p of ['/api/auth/me', '/api/profile/me', '/api/matches', '/api/projects', '/api/marathons']) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 401, `Expected 401 for ${p}`);
    }
  });

  it('registers a student without leaking password_hash', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Auto Tester',
        email: testEmail,
        password: 'password123',
        department: 'CSE',
        academicYear: 2,
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.ok(data.token);
    assert.equal(data.student.password_hash, undefined);
    token = data.token;
    authHeader = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  });

  it('supports Project Collaboration create, WhatsApp URL, status patch, and delete', async () => {
    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({
        title: 'Test Collab App',
        description: 'Testing full project lifecycle',
        techStack: 'Node.js, PostgreSQL',
        whatsappNumber: '9876543210',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    projectId = created.project.id;

    const listRes = await fetch(`${baseUrl}/api/projects`, { headers: authHeader });
    const { projects } = await listRes.json();
    const mine = projects.find((p) => p.id === projectId);
    assert.ok(mine);
    assert.ok(mine.whatsappUrl.startsWith('https://wa.me/919876543210'));

    const patchRes = await fetch(`${baseUrl}/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: authHeader,
      body: JSON.stringify({ status: 'in_progress' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).project.status, 'in_progress');

    const delRes = await fetch(`${baseUrl}/api/projects/${projectId}`, {
      method: 'DELETE',
      headers: authHeader,
    });
    assert.equal(delRes.status, 200);
  });

  it('supports Skill Marathon create, progress update, note post, and delete', async () => {
    const createRes = await fetch(`${baseUrl}/api/marathons`, {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({
        title: 'Test 7-Day SQL Sprint',
        skillName: 'SQL & PostgreSQL',
        stage: 'beginner',
        goal: 'Practice joins and indexes daily',
        durationDays: 7,
        whatsappNumber: '9876543210',
      }),
    });
    assert.equal(createRes.status, 201);
    marathonId = (await createRes.json()).marathon.id;

    const progRes = await fetch(`${baseUrl}/api/marathons/${marathonId}/progress`, {
      method: 'PATCH',
      headers: authHeader,
      body: JSON.stringify({ progressPct: 50 }),
    });
    assert.equal(progRes.status, 200);

    const noteRes = await fetch(`${baseUrl}/api/marathons/${marathonId}/notes`, {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({ message: 'Finished day 3!' }),
    });
    assert.equal(noteRes.status, 201);

    const delRes = await fetch(`${baseUrl}/api/marathons/${marathonId}`, {
      method: 'DELETE',
      headers: authHeader,
    });
    assert.equal(delRes.status, 200);
  });
});
