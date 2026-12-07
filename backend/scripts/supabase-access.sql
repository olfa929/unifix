-- Run with the database owner after the application migrations in schema unifix.
-- LOGIN credentials can be issued independently and granted this role.
-- Safe to re-run: run it again after every migration that adds tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'unifix_app') THEN
    CREATE ROLE unifix_app NOLOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;
GRANT USAGE ON SCHEMA unifix TO unifix_app;
GRANT SELECT ON ALL TABLES IN SCHEMA unifix TO unifix_app;
GRANT INSERT ON unifix.users, unifix.reports, unifix.report_photos, unifix.report_events,
                unifix.sessions, unifix.invites, unifix.auth_rate_limits, unifix.rooms,
                unifix.report_followers, unifix.password_resets, unifix.email_outbox, unifix.audit_log,
                unifix.equipment, unifix.maintenance_plans, unifix.maintenance_records, unifix.corrective_actions,
                unifix.corrective_action_events, unifix.kpi_targets, unifix.kpi_snapshots TO unifix_app;
GRANT UPDATE ON unifix.users, unifix.reports, unifix.invites, unifix.auth_rate_limits, unifix.rooms,
                unifix.email_outbox, unifix.equipment, unifix.maintenance_plans, unifix.corrective_actions,
                unifix.kpi_targets TO unifix_app;
GRANT DELETE ON unifix.sessions, unifix.invites, unifix.auth_rate_limits, unifix.report_followers,
                unifix.password_resets, unifix.email_outbox, unifix.kpi_targets TO unifix_app;
-- audit_log, report_events, maintenance_records, corrective_action_events and kpi_snapshots
-- are append-only: no UPDATE or DELETE is granted, and triggers refuse them for every role.
GRANT USAGE ON ALL SEQUENCES IN SCHEMA unifix TO unifix_app;
