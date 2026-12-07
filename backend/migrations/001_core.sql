CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
    role text NOT NULL CHECK (role IN ('Administrator', 'Professor', 'Student', 'Technician')),
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE report_reference_seq;
CREATE TABLE reports (
    id text PRIMARY KEY DEFAULT ('UF-' || nextval('report_reference_seq')::text),
    owner_id uuid NOT NULL REFERENCES users(id),
    technician_id uuid REFERENCES users(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
    category text NOT NULL CHECK (category IN ('Equipment','Electrical','Plumbing','IT & network','Furniture','Other')),
    room text NOT NULL CHECK (room ~ '^[0-9]{1,6}$'),
    description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 3000),
    status text NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted','Assigned','In progress','Resolved','Rejected')),
    priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low','Medium','High')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((technician_id IS NOT NULL) = (status IN ('Assigned','In progress','Resolved')))
);
ALTER SEQUENCE report_reference_seq OWNED BY reports.id;
CREATE INDEX reports_by_owner ON reports (owner_id, created_at DESC);
CREATE INDEX reports_by_technician ON reports (technician_id, status) WHERE technician_id IS NOT NULL;

CREATE TABLE report_events (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id text NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    actor_id uuid NOT NULL REFERENCES users(id),
    occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    message text NOT NULL
);
CREATE INDEX events_by_report ON report_events (report_id, seq);

CREATE TABLE report_photos (
    report_id text PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
    mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/gif','image/webp')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152)
);
