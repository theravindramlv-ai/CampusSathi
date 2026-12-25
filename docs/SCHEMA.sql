-- CampusSaathi v1 MVP PostgreSQL Schema
-- Covers: students, skills, student_skills (learn/teach), availability,
--         campus_locations, connection_requests, sessions.

-- 1. Students (profiles + auth)
CREATE TABLE students (
    id              SERIAL PRIMARY KEY,
    full_name       VARCHAR(100) NOT NULL,
    email           VARCHAR(150) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    department      VARCHAR(100) NOT NULL,
    academic_year   SMALLINT NOT NULL CHECK (academic_year BETWEEN 1 AND 5),
    bio             TEXT DEFAULT '',
    build_goal      TEXT DEFAULT '', -- "What I want to build"
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Canonical skills catalog (prevents "React" vs "reactjs" duplicates)
CREATE TABLE skills (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(80) NOT NULL UNIQUE,
    category        VARCHAR(50) NOT NULL DEFAULT 'general'
);

-- 3. Many-to-many: what each student wants to LEARN or can TEACH
CREATE TABLE student_skills (
    id              SERIAL PRIMARY KEY,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    skill_id        INT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    kind            VARCHAR(10) NOT NULL CHECK (kind IN ('learn', 'teach')),
    proficiency     SMALLINT NOT NULL CHECK (proficiency BETWEEN 1 AND 5),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, skill_id, kind)
);

-- 4. Weekly recurring availability slots
CREATE TABLE availability_slots (
    id              SERIAL PRIMARY KEY,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    day_of_week     SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Sun
    start_time      TIME NOT NULL,
    end_time        TIME NOT NULL,
    CHECK (end_time > start_time)
);

-- 5. Pre-seeded campus meeting locations
CREATE TABLE campus_locations (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL UNIQUE,
    building        VARCHAR(100) NOT NULL,
    description     TEXT DEFAULT ''
);

-- 6. Connection requests between two students
CREATE TABLE connection_requests (
    id              SERIAL PRIMARY KEY,
    requester_id    INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    receiver_id     INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    message         TEXT DEFAULT '',
    status          VARCHAR(15) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (requester_id <> receiver_id)
);

-- Prevents duplicate requests in either direction (A->B and B->A)
CREATE UNIQUE INDEX idx_connections_unique_pair
    ON connection_requests (LEAST(requester_id, receiver_id), GREATEST(requester_id, receiver_id));

-- 7. In-person learning sessions (only between connected students)
CREATE TABLE sessions (
    id              SERIAL PRIMARY KEY,
    connection_id   INT NOT NULL REFERENCES connection_requests(id) ON DELETE CASCADE,
    location_id     INT REFERENCES campus_locations(id) ON DELETE SET NULL,
    topic           VARCHAR(150) NOT NULL,
    scheduled_at    TIMESTAMPTZ NOT NULL,
    duration_mins   SMALLINT NOT NULL DEFAULT 60 CHECK (duration_mins BETWEEN 15 AND 240),
    status          VARCHAR(15) NOT NULL DEFAULT 'proposed'
                    CHECK (status IN ('proposed', 'confirmed', 'completed', 'cancelled')),
    notes           TEXT DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for matching & lookups
CREATE INDEX idx_student_skills_skill_kind ON student_skills(skill_id, kind);
CREATE INDEX idx_student_skills_student    ON student_skills(student_id);
CREATE INDEX idx_availability_student_day  ON availability_slots(student_id, day_of_week);
CREATE INDEX idx_connections_receiver      ON connection_requests(receiver_id, status);
CREATE INDEX idx_sessions_connection       ON sessions(connection_id, scheduled_at);
