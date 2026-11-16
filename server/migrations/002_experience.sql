CREATE TABLE IF NOT EXISTS preferences (
    session_id TEXT PRIMARY KEY REFERENCES sessions(session_id),
    settings_json TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    resting INTEGER NOT NULL DEFAULT 0,
    barrier_plan_id TEXT
);
CREATE TABLE IF NOT EXISTS checkins (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    local_date TEXT NOT NULL,
    energy INTEGER,
    mood INTEGER,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    answers_json TEXT NOT NULL,
    total INTEGER NOT NULL,
    item9 INTEGER NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS record_details (
    event_id TEXT PRIMARY KEY REFERENCES activity_logs(event_id),
    details_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS record_edits (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES activity_logs(event_id),
    before_json TEXT NOT NULL,
    after_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_links (
    plan_id TEXT PRIMARY KEY REFERENCES plans(plan_id),
    previous_plan_id TEXT NOT NULL REFERENCES plans(plan_id)
);
CREATE TABLE IF NOT EXISTS notification_jobs (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    plan_id TEXT NOT NULL REFERENCES plans(plan_id),
    plan_version INTEGER NOT NULL,
    due_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS device_events (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    payload_json TEXT NOT NULL,
    resolution TEXT NOT NULL,
    created_at TEXT NOT NULL
);
PRAGMA user_version = 2;
