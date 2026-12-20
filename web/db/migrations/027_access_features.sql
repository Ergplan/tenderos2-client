-- The Video tutorial tab, the comments and the help bot's two sides are now things a licence
-- lists, beside the workspace tabs ("Tabs they can open", web/lib/tabs.js FEATURE_CATALOG).
-- Accounts and the default that carry a list from before keep what they had: all four are added.
UPDATE users SET tab_access = tab_access || '["tutorials","comments","helpAsk","helpAgent"]'::jsonb
  WHERE tab_access IS NOT NULL AND jsonb_typeof(tab_access) = 'array' AND NOT tab_access ? 'tutorials';
UPDATE app_settings SET value = value || '["tutorials","comments","helpAsk","helpAgent"]'::jsonb
  WHERE key = 'default_tabs' AND jsonb_typeof(value) = 'array' AND NOT value ? 'tutorials';
