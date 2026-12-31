-- Months of the year are 1-12. A task id is either the name of a built-in task or an own_task.id.

CREATE TABLE own_task (
  id TEXT PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES home ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  months TEXT NOT NULL, -- JSON array, in order
  months_set_at INTEGER NOT NULL, -- Nothing is expected from months before this
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX own_task_home ON own_task (home_id);

CREATE TABLE hidden_task (
  home_id TEXT NOT NULL REFERENCES home ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  PRIMARY KEY (home_id, task_id)
) STRICT;

CREATE TABLE completion (
  home_id TEXT NOT NULL REFERENCES home ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  year INTEGER NOT NULL, -- The month it was meant for, not when it was done
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  status TEXT NOT NULL CHECK (status IN ('done', 'skipped')),
  person_id TEXT REFERENCES person ON DELETE SET NULL,
  completed_at INTEGER NOT NULL,
  PRIMARY KEY (home_id, task_id, year, month)
) STRICT;
CREATE INDEX completion_person ON completion (person_id);
