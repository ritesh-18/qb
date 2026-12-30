-- Activity events, partitioned by month. Partitions for upcoming months are created by the
-- daily "maintenance" job (see jobs/maintenance); the DEFAULT partition catches anything else.
CREATE TABLE IF NOT EXISTS "events" (
  "id" bigint GENERATED ALWAYS AS IDENTITY,
  "user_id" uuid NOT NULL,
  "type" text NOT NULL,
  "question_id" text,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("id", "created_at")
) PARTITION BY RANGE ("created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "events_default" PARTITION OF "events" DEFAULT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "events_user_created_idx" ON "events" ("user_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "events_type_created_idx" ON "events" ("type", "created_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION ensure_event_partition(month_start date) RETURNS void AS $$
DECLARE
  name text := 'events_' || to_char(month_start, 'YYYY_MM');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = name) THEN
    EXECUTE format(
      'CREATE TABLE %I PARTITION OF events FOR VALUES FROM (%L) TO (%L)',
      name, month_start, (month_start + interval '1 month')::date
    );
  END IF;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
SELECT ensure_event_partition(date_trunc('month', now())::date);
--> statement-breakpoint
SELECT ensure_event_partition((date_trunc('month', now()) + interval '1 month')::date);
