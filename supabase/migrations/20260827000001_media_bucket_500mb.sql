-- Library/hub uploads promise "up to 500 MB", but the media bucket was still
-- capped at 200 MB (20260627000001_replica_html_storage.sql), so a 300 MB file
-- 413'd even after the project's GLOBAL upload limit was raised to 500 MB in
-- the dashboard — the effective cap is the smaller of the two. Align the
-- bucket with the promised limit. (The global limit lives in project settings,
-- not SQL — keep it at 500 MB or higher in the Supabase dashboard.)
update storage.buckets
  set file_size_limit = 524288000
  where id = 'media';
