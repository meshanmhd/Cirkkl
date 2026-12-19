-- Add announcements.edit permission to existing system roles that can create/manage announcements
UPDATE org_roles
SET permissions = permissions || '["announcements.edit"]'::jsonb,
    updated_at = now()
WHERE slug IN ('owner', 'ceo', 'lead', 'co-lead')
  AND NOT (permissions ? 'announcements.edit');
