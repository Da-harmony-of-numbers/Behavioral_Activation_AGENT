ALTER TABLE sessions ADD COLUMN state_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE approvals ADD COLUMN ended_at TEXT;
ALTER TABLE activity_logs ADD COLUMN received_at TEXT;
UPDATE activity_logs SET received_at=created_at;
ALTER TABLE effects ADD COLUMN target TEXT NOT NULL DEFAULT 'app';
ALTER TABLE effects ADD COLUMN expires_at TEXT;
ALTER TABLE effects ADD COLUMN policy_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE effects ADD COLUMN last_result TEXT;
ALTER TABLE effects ADD COLUMN retryable INTEGER NOT NULL DEFAULT 0;
UPDATE approvals SET ended_at=created_at WHERE plan_id IN (SELECT plan_id FROM plans WHERE status NOT IN ('CONFIRMED','COMPLETED'));
UPDATE effects SET target='clicker' WHERE kind='DEVICE_OFF';
UPDATE effects SET target='notification' WHERE kind IN ('SCHEDULE_NOTIFICATION','CANCEL_NOTIFICATIONS');
UPDATE effects SET status='EXPIRED' WHERE status='PENDING' AND kind NOT IN ('DEVICE_OFF','CANCEL_NOTIFICATIONS');
CREATE TABLE effect_receipts (
 session_id TEXT NOT NULL REFERENCES sessions(session_id), request_id TEXT NOT NULL,
 effect_id TEXT NOT NULL REFERENCES effects(effect_id), fingerprint TEXT NOT NULL,
 result_json TEXT NOT NULL, PRIMARY KEY(session_id,request_id)
);
CREATE TRIGGER revision_session AFTER UPDATE OF profile_json,current_plan_id,active_plan_id,support_hold,support_reason,epoch,message,weekly_json ON sessions
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_plans_insert AFTER INSERT ON plans
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_plans_update AFTER UPDATE ON plans
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_plans_delete AFTER DELETE ON plans
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_preferences_insert AFTER INSERT ON preferences
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_preferences_update AFTER UPDATE ON preferences
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_preferences_delete AFTER DELETE ON preferences
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_activity_logs_insert AFTER INSERT ON activity_logs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_activity_logs_update AFTER UPDATE ON activity_logs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_activity_logs_delete AFTER DELETE ON activity_logs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_growth_records_insert AFTER INSERT ON growth_records
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_growth_records_update AFTER UPDATE ON growth_records
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_growth_records_delete AFTER DELETE ON growth_records
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_checkins_insert AFTER INSERT ON checkins
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_checkins_update AFTER UPDATE ON checkins
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_checkins_delete AFTER DELETE ON checkins
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_assessments_insert AFTER INSERT ON assessments
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_assessments_update AFTER UPDATE ON assessments
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_assessments_delete AFTER DELETE ON assessments
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_conversations_insert AFTER INSERT ON conversations
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_conversations_update AFTER UPDATE ON conversations
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_conversations_delete AFTER DELETE ON conversations
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_notification_jobs_insert AFTER INSERT ON notification_jobs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_notification_jobs_update AFTER UPDATE ON notification_jobs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_notification_jobs_delete AFTER DELETE ON notification_jobs
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_device_events_insert AFTER INSERT ON device_events
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_device_events_update AFTER UPDATE ON device_events
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_device_events_delete AFTER DELETE ON device_events
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
CREATE TRIGGER revision_traces_insert AFTER INSERT ON traces
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_traces_update AFTER UPDATE ON traces
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=NEW.session_id; END;
CREATE TRIGGER revision_traces_delete AFTER DELETE ON traces
BEGIN UPDATE sessions SET state_revision=state_revision+1 WHERE session_id=OLD.session_id; END;
PRAGMA user_version = 4;
