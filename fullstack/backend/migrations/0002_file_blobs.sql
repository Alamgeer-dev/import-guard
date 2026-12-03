-- D1-backed temporary file storage (used when R2 is not configured).
-- Files are stored in 1.5 MB chunks because D1 caps a BLOB/row at 2 MB.

CREATE TABLE IF NOT EXISTS file_blobs (
  id             TEXT PRIMARY KEY,
  content_type   TEXT,
  size           INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS file_chunks (
  blob_id        TEXT NOT NULL,
  seq            INTEGER NOT NULL,
  data           BLOB NOT NULL,
  PRIMARY KEY (blob_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_file_chunks_blob ON file_chunks(blob_id);
