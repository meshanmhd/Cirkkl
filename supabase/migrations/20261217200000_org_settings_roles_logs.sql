-- Community Settings, Join Requests, Custom Roles, and Administrative Activity Logs

ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS hidden_from_discovery boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_disabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS disabled_at timestamptz,
  ADD COLUMN IF NOT EXISTS joining_method text NOT NULL DEFAULT 'direct',
  ADD COLUMN IF NOT EXISTS registrations_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS join_requests_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS join_request_approval_mode text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS default_role text NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS settings_updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS org_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reviewer_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_join_requests_org_status
  ON org_join_requests(org_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_org_join_requests_org_user
  ON org_join_requests(org_id, user_id);

CREATE TABLE IF NOT EXISTS org_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  color text NOT NULL DEFAULT '#6E6E73',
  is_system boolean NOT NULL DEFAULT false,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(org_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_org_roles_org_id ON org_roles(org_id);

CREATE TABLE IF NOT EXISTS org_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  actor_user_id uuid,
  actor_name text,
  actor_email text,
  action text NOT NULL,
  target_type text,
  target_id text,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_activity_logs_org_created
  ON org_activity_logs(org_id, created_at DESC);
