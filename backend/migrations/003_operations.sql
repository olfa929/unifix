-- Room catalogue. Reports must reference a catalogued salle.
CREATE TABLE rooms (
    number text PRIMARY KEY CHECK (number ~ '^[0-9]{1,6}$'),
    building text NOT NULL DEFAULT '' CHECK (length(building) <= 80),
    floor text NOT NULL DEFAULT '' CHECK (length(floor) <= 40),
    label text NOT NULL DEFAULT '' CHECK (length(label) <= 120),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO rooms (number) SELECT DISTINCT room FROM reports;
ALTER TABLE reports ADD CONSTRAINT reports_room_catalogue FOREIGN KEY (room) REFERENCES rooms(number);
CREATE INDEX reports_by_room ON reports (room, status);

-- Workflow timestamps used for response-time targets and analytics.
ALTER TABLE reports
    ADD COLUMN assigned_at timestamptz,
    ADD COLUMN started_at timestamptz,
    ADD COLUMN closed_at timestamptz,
    ADD COLUMN overdue_notified_at timestamptz;
UPDATE reports r SET
    assigned_at = (SELECT min(e.occurred_at) FROM report_events e WHERE e.report_id = r.id AND e.message LIKE 'Assigned to %'),
    started_at = (SELECT min(e.occurred_at) FROM report_events e WHERE e.report_id = r.id AND e.message = 'Repair started.'),
    closed_at = CASE WHEN r.status IN ('Resolved', 'Rejected') THEN r.updated_at END;
UPDATE reports SET assigned_at = updated_at
    WHERE assigned_at IS NULL AND status IN ('Assigned', 'In progress', 'Resolved');

-- Structured history so the interface and emails can be translated.
ALTER TABLE report_events
    ADD COLUMN kind text CHECK (kind IN ('submitted','assigned','reassigned','unassigned','priority','rejected','started','resolved','comment','followed')),
    ADD COLUMN data jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE report_events SET kind = 'submitted' WHERE message = 'Report submitted.';
UPDATE report_events SET kind = 'started' WHERE message = 'Repair started.';

-- Several photos per report: "before" from the reporter, "after" from the technician.
ALTER TABLE report_photos DROP CONSTRAINT report_photos_pkey;
ALTER TABLE report_photos
    ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY,
    ADD COLUMN kind text NOT NULL DEFAULT 'before' CHECK (kind IN ('before', 'after')),
    ADD COLUMN added_by uuid REFERENCES users(id),
    ADD COLUMN added_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE report_photos ADD PRIMARY KEY (id);
CREATE INDEX photos_by_report ON report_photos (report_id, id);

-- Members who confirm an existing report instead of filing a duplicate.
CREATE TABLE report_followers (
    report_id text NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (report_id, user_id)
);
CREATE INDEX followers_by_user ON report_followers (user_id);

-- Member preferences, technician specialties and deactivation.
ALTER TABLE users
    ADD COLUMN language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'en', 'ar')),
    ADD COLUMN email_notifications boolean NOT NULL DEFAULT true,
    ADD COLUMN specialties text[] NOT NULL DEFAULT '{}'
        CHECK (specialties <@ ARRAY['Equipment','Electrical','Plumbing','IT & network','Furniture','Other']::text[]),
    ADD COLUMN deactivated_at timestamptz;
ALTER TABLE invites ADD COLUMN specialties text[] NOT NULL DEFAULT '{}';

CREATE TABLE password_resets (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz
);
CREATE INDEX password_resets_by_user ON password_resets (user_id);

-- Notification emails are queued in the same transaction as the change they describe.
CREATE TABLE email_outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient text NOT NULL,
    subject text NOT NULL,
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz,
    failed_at timestamptz,
    last_error text
);
CREATE INDEX email_outbox_pending ON email_outbox (next_attempt_at) WHERE sent_at IS NULL AND failed_at IS NULL;
