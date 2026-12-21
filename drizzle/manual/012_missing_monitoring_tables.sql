-- 012_missing_monitoring_tables.sql
-- Schema-də tərif olunmuş, amma DB-də heç vaxt yaradılmamış cədvəllər:
-- audit_logs (admin əməliyyat logları), error_logs (admin error monitor),
-- web_vitals (performans metrikləri). Schema faylları ilə tam uyğun.

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid,
  "user_email" varchar(255) NOT NULL,
  "user_role" varchar(50) NOT NULL,
  "action" varchar(100) NOT NULL,
  "resource" varchar(100) NOT NULL,
  "resource_id" uuid,
  "details" jsonb,
  "ip_address" varchar(45),
  "user_agent" text,
  "success" boolean DEFAULT true,
  "error_message" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
  ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "audit_logs_user_idx" ON "audit_logs" USING btree ("user_id");
CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs" USING btree ("action");
CREATE INDEX IF NOT EXISTS "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource");
CREATE INDEX IF NOT EXISTS "audit_logs_resource_id_idx" ON "audit_logs" USING btree ("resource_id");
CREATE INDEX IF NOT EXISTS "audit_logs_success_idx" ON "audit_logs" USING btree ("success");
CREATE INDEX IF NOT EXISTS "audit_logs_ip_address_idx" ON "audit_logs" USING btree ("ip_address");
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");

CREATE TABLE IF NOT EXISTS "error_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "level" text NOT NULL,
  "message" text NOT NULL,
  "context" text,
  "path" text,
  "method" text,
  "user_id" text,
  "stack_trace" text,
  "metadata" jsonb,
  "resolved" boolean DEFAULT false NOT NULL,
  "resolved_by" text,
  "resolved_at" timestamp,
  "timestamp" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "web_vitals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "metric_name" varchar(50) NOT NULL,
  "value" decimal(10,3) NOT NULL,
  "rating" varchar(20) NOT NULL,
  "url" varchar(500) NOT NULL,
  "user_id" uuid,
  "session_id" varchar(255),
  "device_type" varchar(50),
  "connection_type" varchar(50),
  "metadata" jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "web_vitals_metric_name_idx" ON "web_vitals" USING btree ("metric_name");
CREATE INDEX IF NOT EXISTS "web_vitals_rating_idx" ON "web_vitals" USING btree ("rating");
CREATE INDEX IF NOT EXISTS "web_vitals_created_at_idx" ON "web_vitals" USING btree ("created_at");
CREATE INDEX IF NOT EXISTS "web_vitals_url_idx" ON "web_vitals" USING btree ("url");
