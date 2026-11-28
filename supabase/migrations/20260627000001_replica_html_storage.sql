-- Replica Mode: store captured screen HTML in Storage instead of a Postgres column.
--
-- Asset-dense apps (e.g. analytics library apps) produce self-contained HTML far
-- larger than the Edge Function request-body limit, which rejected the upload. The
-- extension now uploads the HTML to the public `media` bucket and records the
-- object URL here; `html` stays for backward-compat / small inline captures.

alter table public.replica_screens
  add column if not exists html_url text;                                       -- public Storage URL of the captured HTML

-- `html` is no longer required when the bytes live in Storage. Keep the column for
-- existing rows and tiny inline captures, but drop the NOT NULL so html_url-only
-- rows are valid.
alter table public.replica_screens
  alter column html drop not null;

-- The `media` bucket holds screenshots, videos and now full-page captures. Raise
-- the per-file limit to 200 MB so heavy replica screens upload. (Also confirm the
-- project-wide global upload limit in the Supabase dashboard is at least this.)
update storage.buckets
  set file_size_limit = 209715200
  where id = 'media';
