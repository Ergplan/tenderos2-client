-- The help bot (docs/HELP.md): whether the user said an answer helped (null: not said).
ALTER TABLE help_questions ADD COLUMN IF NOT EXISTS helpful boolean;
