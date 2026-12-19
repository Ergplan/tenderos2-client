-- Comments on any section of any page (docs/COMMENTS.md, web/lib/comments.js): kept here and emailed
-- to the people who maintain this installation. Any signed-in user may send one.
CREATE TABLE IF NOT EXISTS comments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq           integer GENERATED ALWAYS AS IDENTITY,
  user_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  by_name       text NOT NULL DEFAULT '',
  by_email      text NOT NULL DEFAULT '',
  org           text NOT NULL DEFAULT '',
  tab           text NOT NULL DEFAULT '',
  tab_label     text NOT NULL DEFAULT '',
  step          text NOT NULL DEFAULT '',
  step_label    text NOT NULL DEFAULT '',
  section_key   text NOT NULL DEFAULT '',
  section_index text NOT NULL DEFAULT '',
  section_title text NOT NULL DEFAULT '',
  boxes         jsonb NOT NULL DEFAULT '[]',
  page_url      text NOT NULL DEFAULT '',
  element_kind  text NOT NULL DEFAULT '',
  element_label text NOT NULL DEFAULT '',
  element_value text NOT NULL DEFAULT '',
  element_key   text NOT NULL DEFAULT '',
  comment       text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  emailed_at    timestamptz,
  email_error   text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS comments_created_idx ON comments (created_at DESC);
