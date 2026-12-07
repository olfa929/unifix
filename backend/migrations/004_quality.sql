-- Quality management: append-only records, audit log, safety flag, equipment and
-- preventive maintenance, corrective actions, KPI targets and monthly snapshots.

CREATE FUNCTION unifix_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'UniFix records are append-only: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END
$$;

-- Report history can never be edited or deleted, and reports cannot be deleted.
CREATE TRIGGER report_events_append_only BEFORE UPDATE OR DELETE ON report_events
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();
CREATE TRIGGER reports_never_deleted BEFORE DELETE ON reports
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();

-- Administrative actions, chained by SHA-256 so any later alteration is detectable.
CREATE TABLE audit_log (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at text NOT NULL,
    actor_id uuid REFERENCES users(id),
    action text NOT NULL CHECK (length(action) BETWEEN 1 AND 60),
    target text NOT NULL DEFAULT '' CHECK (length(target) <= 200),
    details text NOT NULL DEFAULT '{}',
    prev_hash text NOT NULL,
    hash text NOT NULL UNIQUE
);
CREATE INDEX audit_log_by_time ON audit_log (occurred_at);
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();

-- Safety hazards get shorter response targets and immediate alerts.
ALTER TABLE reports ADD COLUMN safety boolean NOT NULL DEFAULT false;
ALTER TABLE report_events DROP CONSTRAINT report_events_kind_check;
ALTER TABLE report_events ADD CONSTRAINT report_events_kind_check CHECK (kind IN
  ('submitted','assigned','reassigned','unassigned','priority','rejected','started','resolved','comment','followed','safety'));
CREATE INDEX reports_safety ON reports (created_at) WHERE safety;

-- Equipment register.
CREATE SEQUENCE equipment_seq;
CREATE TABLE equipment (
    id text PRIMARY KEY DEFAULT ('EQ-' || nextval('equipment_seq')::text),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    category text NOT NULL CHECK (category IN ('Equipment','Electrical','Plumbing','IT & network','Furniture','Other')),
    room text NOT NULL REFERENCES rooms(number),
    inventory_code text NOT NULL DEFAULT '' CHECK (length(inventory_code) <= 60),
    manufacturer text NOT NULL DEFAULT '' CHECK (length(manufacturer) <= 80),
    model text NOT NULL DEFAULT '' CHECK (length(model) <= 80),
    serial text NOT NULL DEFAULT '' CHECK (length(serial) <= 80),
    calibration_required boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'In service' CHECK (status IN ('In service','Out of service','Retired')),
    notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER SEQUENCE equipment_seq OWNED BY equipment.id;
CREATE INDEX equipment_by_room ON equipment (room);
ALTER TABLE reports ADD COLUMN equipment_id text REFERENCES equipment(id);

-- Preventive maintenance, calibration and inspection plans.
CREATE SEQUENCE maintenance_plan_seq;
CREATE TABLE maintenance_plans (
    id text PRIMARY KEY DEFAULT ('PM-' || nextval('maintenance_plan_seq')::text),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
    kind text NOT NULL CHECK (kind IN ('Preventive','Calibration','Inspection')),
    equipment_id text REFERENCES equipment(id),
    room text REFERENCES rooms(number),
    interval_days integer NOT NULL CHECK (interval_days BETWEEN 1 AND 1825),
    next_due date NOT NULL,
    first_due date NOT NULL,
    technician_id uuid REFERENCES users(id),
    instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 2000),
    active boolean NOT NULL DEFAULT true,
    due_notified_for date,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (equipment_id IS NOT NULL OR room IS NOT NULL)
);
ALTER SEQUENCE maintenance_plan_seq OWNED BY maintenance_plans.id;
CREATE INDEX plans_due ON maintenance_plans (next_due) WHERE active;

CREATE TABLE maintenance_records (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_id text NOT NULL REFERENCES maintenance_plans(id),
    performed_by uuid NOT NULL REFERENCES users(id),
    performed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    due_date date NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('Done','Passed','Failed')),
    notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
    certificate text NOT NULL DEFAULT '' CHECK (length(certificate) <= 120)
);
CREATE INDEX records_by_plan ON maintenance_records (plan_id, performed_at);
CREATE TRIGGER maintenance_records_append_only BEFORE UPDATE OR DELETE ON maintenance_records
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();

-- Nonconformities and corrective actions.
CREATE SEQUENCE corrective_action_seq;
CREATE TABLE corrective_actions (
    id text PRIMARY KEY DEFAULT ('CA-' || nextval('corrective_action_seq')::text),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
    source text NOT NULL CHECK (source IN ('Recurring problem','Safety','Calibration','Audit finding','Other')),
    room text REFERENCES rooms(number),
    category text CHECK (category IN ('Equipment','Electrical','Plumbing','IT & network','Furniture','Other')),
    equipment_id text REFERENCES equipment(id),
    report_ids text[] NOT NULL DEFAULT '{}',
    description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 3000),
    root_cause text NOT NULL DEFAULT '' CHECK (length(root_cause) <= 3000),
    action_plan text NOT NULL DEFAULT '' CHECK (length(action_plan) <= 3000),
    owner_id uuid REFERENCES users(id),
    due_date date,
    status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','In progress','Implemented','Closed','Cancelled')),
    reopen_count integer NOT NULL DEFAULT 0,
    created_by uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz
);
ALTER SEQUENCE corrective_action_seq OWNED BY corrective_actions.id;
CREATE INDEX actions_by_status ON corrective_actions (status, due_date);

CREATE TABLE corrective_action_events (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    action_id text NOT NULL REFERENCES corrective_actions(id),
    actor_id uuid NOT NULL REFERENCES users(id),
    occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    kind text NOT NULL,
    note text NOT NULL DEFAULT '',
    data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX action_events_by_action ON corrective_action_events (action_id, seq);
CREATE TRIGGER corrective_action_events_append_only BEFORE UPDATE OR DELETE ON corrective_action_events
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();
CREATE TRIGGER corrective_actions_never_deleted BEFORE DELETE ON corrective_actions
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();

-- KPI targets (defaults live in code) and immutable monthly snapshots.
CREATE TABLE kpi_targets (
    key text PRIMARY KEY CHECK (key ~ '^[a-z_]{1,40}$'),
    target numeric NOT NULL,
    updated_by uuid REFERENCES users(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kpi_snapshots (
    month date NOT NULL,
    key text NOT NULL,
    value numeric,
    target numeric,
    computed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (month, key)
);
CREATE TRIGGER kpi_snapshots_append_only BEFORE UPDATE OR DELETE ON kpi_snapshots
  FOR EACH ROW EXECUTE FUNCTION unifix_append_only();
