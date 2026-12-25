# CampusSaathi — v1 MVP Build Plan

**Tagline:** Learn Together. Grow Together.

## 1. v1 Scope (Strict MVP)
Only what is needed to complete **one real peer-learning loop on campus**:

- **In Scope (v1)**
  1. **Auth & Student Profile**: Register, login, JWT auth, department, academic year, bio.
  2. **Skills & Goals**: What I want to learn, what I can teach (with proficiency level), what I want to build.
  3. **Availability & Campus Locations**: Free time slots + pre-seeded campus meeting spots (e.g., Library, Seminar Hall, Canteen).
  4. **Matching Engine v1**: Rule-based ranking matching learners ↔ peer tutors and complementary builders.
  5. **Connections & Sessions**: Send/accept connection requests and propose/confirm an in-person session at a campus location.

- **Deferred to v2+ (Do NOT build yet)**
  - Study groups
  - Project team boards & multi-member projects
  - Real-time chat (use session notes / contact info once accepted)
  - AI/ML recommendations
  - React migration (start with clean HTML/CSS/JS, then migrate once API is solid)

## 2. Architecture (v1)
```
Browser (HTML / CSS / JS)
        │  fetch() + JSON
        ▼
Backend (Node.js + Express REST API)
        │  SQL (pg driver)
        ▼
Database (PostgreSQL)
```

## 3. Build Order (Vertical Slices)
| Slice | Deliverable | Engineering Concept Learned |
|---|---|---|
| **0 (Now)** | Git repo, folder layout, Express `/api/health` | Project structure, env vars, HTTP basics |
| **1** | PostgreSQL schema + seed script + DB connection | Normalization, foreign keys, indexes |
| **2** | Auth (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`) | Password hashing (bcrypt), JWT, middleware |
| **3** | Profile, skills, availability & locations API + UI | CRUD, REST conventions, input validation |
| **4** | Matching Engine (`/api/matches`) + UI | SQL joins, scoring/ranking algorithm |
| **5** | Connection requests & session scheduling | State transitions (`pending → accepted → completed`) |
| **6** | Tests, Dockerize, Deploy | Integration tests, Linux, Docker |
