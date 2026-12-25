-- CampusSaathi v2 Feature Migration: Project Collaboration & Skill Marathons

-- 1. Collaborative student projects (with optional WhatsApp direct contact)
CREATE TABLE IF NOT EXISTS projects (
    id              SERIAL PRIMARY KEY,
    creator_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    title           VARCHAR(120) NOT NULL,
    description     TEXT NOT NULL,
    tech_stack      TEXT[] NOT NULL DEFAULT '{}',
    whatsapp_number VARCHAR(20) DEFAULT '',
    status          VARCHAR(20) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'in_progress', 'completed')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_members (
    id              SERIAL PRIMARY KEY,
    project_id      INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    role            VARCHAR(60) NOT NULL DEFAULT 'Collaborator',
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, student_id)
);

-- 2. Skill Marathons (same-stage peer learning sprints + discussions)
CREATE TABLE IF NOT EXISTS skill_marathons (
    id              SERIAL PRIMARY KEY,
    creator_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    skill_id        INT REFERENCES skills(id) ON DELETE SET NULL,
    skill_name      VARCHAR(80) NOT NULL,
    title           VARCHAR(120) NOT NULL,
    stage           VARCHAR(20) NOT NULL DEFAULT 'beginner'
                    CHECK (stage IN ('beginner', 'intermediate', 'advanced')),
    goal            TEXT NOT NULL,
    duration_days   SMALLINT NOT NULL DEFAULT 14 CHECK (duration_days BETWEEN 3 AND 90),
    whatsapp_number VARCHAR(20) DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marathon_participants (
    id              SERIAL PRIMARY KEY,
    marathon_id     INT NOT NULL REFERENCES skill_marathons(id) ON DELETE CASCADE,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    progress_pct    SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (marathon_id, student_id)
);

CREATE TABLE IF NOT EXISTS marathon_notes (
    id              SERIAL PRIMARY KEY,
    marathon_id     INT NOT NULL REFERENCES skill_marathons(id) ON DELETE CASCADE,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    message         TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_status         ON projects(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_members_proj    ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_marathons_stage         ON skill_marathons(stage, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marathon_notes_marathon ON marathon_notes(marathon_id, created_at ASC);
