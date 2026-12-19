-- The help bot (docs/HELP.md).
-- A comment may carry a picture of the place (the section with the circle the user drew), the
-- elements inside the circle, and how it was made (click, draw, bot, question).
ALTER TABLE comments ADD COLUMN IF NOT EXISTS image   text  NOT NULL DEFAULT '';
ALTER TABLE comments ADD COLUMN IF NOT EXISTS circled jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS via     text  NOT NULL DEFAULT 'click';

-- Every question asked of the help bot, with where its answer came from: a prebuilt answer (faq),
-- the model (claude) or none. The ones the prebuilt set missed are the ones to add to it.
CREATE TABLE IF NOT EXISTS help_questions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  by_email      text NOT NULL DEFAULT '',
  tab           text NOT NULL DEFAULT '',
  question      text NOT NULL,
  source        text NOT NULL DEFAULT 'none',
  faq_id        text NOT NULL DEFAULT '',
  score         real NOT NULL DEFAULT 0,
  answer        text NOT NULL DEFAULT '',
  model         text NOT NULL DEFAULT '',
  input_tokens  integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cached_tokens integer NOT NULL DEFAULT 0,
  error         text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_questions_created ON help_questions (created_at DESC);
CREATE INDEX IF NOT EXISTS help_questions_user ON help_questions (user_id, created_at DESC);
