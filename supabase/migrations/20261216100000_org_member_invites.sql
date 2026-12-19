CREATE TABLE IF NOT EXISTS org_member_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  invited_by uuid,
  role text NOT NULL DEFAULT 'member',
  department text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_org_member_invites_org_status ON org_member_invites (org_id, status);
CREATE INDEX IF NOT EXISTS idx_org_member_invites_user_status ON org_member_invites (user_id, status);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS org_id uuid;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS invite_id uuid;
