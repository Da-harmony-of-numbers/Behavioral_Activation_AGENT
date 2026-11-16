ALTER TABLE sessions ADD COLUMN active_plan_id TEXT;
ALTER TABLE sessions ADD COLUMN context_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN weekly_json TEXT;
UPDATE sessions SET active_plan_id = current_plan_id WHERE current_plan_id IN (SELECT plan_id FROM plans WHERE status='CONFIRMED');
CREATE TABLE request_journal (
 session_id TEXT NOT NULL REFERENCES sessions(session_id), request_id TEXT NOT NULL,
 fingerprint TEXT NOT NULL, thread_id TEXT, plan_id TEXT, status TEXT NOT NULL DEFAULT 'RUNNING',
 response_json TEXT, PRIMARY KEY(session_id, request_id)
);
CREATE TABLE applied_operations (
 session_id TEXT NOT NULL REFERENCES sessions(session_id), operation_key TEXT NOT NULL,
 result_json TEXT NOT NULL, PRIMARY KEY(session_id, operation_key)
);
CREATE TABLE model_outputs (
 session_id TEXT NOT NULL REFERENCES sessions(session_id), cache_key TEXT NOT NULL,
 output_json TEXT NOT NULL, PRIMARY KEY(session_id, cache_key)
);
CREATE TABLE approvals (
 plan_id TEXT NOT NULL REFERENCES plans(plan_id), version INTEGER NOT NULL,
 request_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(plan_id, version)
);
CREATE TABLE guidance (
 session_id TEXT PRIMARY KEY REFERENCES sessions(session_id), question_id TEXT NOT NULL,
 stage TEXT NOT NULL, data_json TEXT NOT NULL
);
CREATE TABLE effects (
 effect_id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(session_id),
 plan_id TEXT, plan_version INTEGER, kind TEXT NOT NULL, payload_json TEXT NOT NULL,
 epoch INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', created_at TEXT NOT NULL
);
CREATE INDEX effects_session_status ON effects(session_id,status);
PRAGMA user_version = 3;
