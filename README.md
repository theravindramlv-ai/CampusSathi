# CampusSaathi

**Learn Together. Grow Together.**

**Live Demo:** https://campussathi-df9p.onrender.com/

A campus-based peer-learning and collaboration platform built with **Node.js, Express, PostgreSQL (Neon), and vanilla HTML/CSS/JS** — featuring an interactive **Animated Orbital Circle Hub**, **Project Collaboration (with direct WhatsApp chat)**, **Skill Marathons (same-stage peer sprints)**, a **Rule-Based Matching Engine**, and **In-Person Session Scheduling**.

## Features
- **Auth & Profiles:** Register/login with `bcryptjs` hashing + signed JWT sessions, editable bio, department, academic year, and build goal.
- **Animated Orbital Circle Hub:** Interactive concentric glass rings with clickable circular nodes and dynamic browser tab favicons.
- **Project Collaboration:** Post project ideas with tech stack tags & WhatsApp number, search/filter by status & tech, pick a role to join, update status, or discuss directly via `wa.me`.
- **Skill Marathons:** Same-stage learning sprints (`Beginner`, `Intermediate`, `Advanced`) with animated SVG progress rings, participant pace bars, daily check-in notes with timestamps, and WhatsApp links.
- **Matching Engine:** Ranks compatible peers by complementary learn/teach skills, proficiency, overlapping weekly slots, and mutual skill swaps.
- **Connections & Sessions:** Send/accept/decline/cancel connection requests and schedule in-person sessions at seeded campus locations.

## Quick Start
```bash
# 1. Install backend dependencies
cd backend
npm install

# 2. Configure environment (Neon automatically creates .env.local at repo root)
#    Ensure JWT_SECRET is set in backend/.env or .env.local

# 3. Initialize schema & seed starter data (run once)
node src/scripts/init-db.js
node src/scripts/seed-peers.js
node src/scripts/init-v2.js

# 4. Run the app
npm run dev
```

Open **http://localhost:3000/**

## Automated Integration Tests
```bash
cd backend
npm test
```

## API Overview
| Group | Endpoints |
|---|---|
| Health & Catalog | `GET /api/health`, `/api/health/db`, `/api/skills`, `/api/locations` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Profile & Skills | `GET/PUT /api/profile/me`, `POST/DELETE /api/profile/skills`, `POST/DELETE /api/profile/availability` |
| Matching | `GET /api/matches` |
| Connections & Sessions | `GET/POST /api/connections`, `PATCH /api/connections/:id`, `GET/POST /api/sessions`, `PATCH /api/sessions/:id` |
| Project Collab | `GET/POST /api/projects`, `PATCH/DELETE /api/projects/:id`, `POST/DELETE /api/projects/:id/join` |
| Skill Marathons | `GET/POST /api/marathons`, `DELETE /api/marathons/:id`, `POST/DELETE /api/marathons/:id/join`, `PATCH /api/marathons/:id/progress`, `POST /api/marathons/:id/notes` |

## Docs
- [MVP Build Plan](docs/MVP_PLAN.md)
- [Core PostgreSQL Schema](docs/SCHEMA.sql)
- [v2 Features Migration](docs/MIGRATION_V2.sql)
