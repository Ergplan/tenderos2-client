-- Demo licences (docs/LICENCES.md): every sign-in account gets a workspace, a licence end and an
-- on/off switch.
--   org         the workspace: the company a client licence is for. Users of the operator's own team
--               have '' and share one workspace, as before; a client sees only what its own
--               workspace made (saved bids, tender readings, uploaded profiles) and built-in content.
--   expires_at  the licence ends at this moment (NULL: no end); sign-in and every request stop then
--   disabled    switched off by an administrator
--   note        the administrator's note (e.g. the deal or the contact)
--   created_by  the administrator who gave the licence
ALTER TABLE users ADD COLUMN IF NOT EXISTS org text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- The first administrator is created by the installer (deploy/bootstrap.sh, through /api/auth/setup):
-- this copy carries no account of its own.
