-- Demo Studio: optional guided tour (chapter navigator over sections) per demo.
alter table public.demos add column if not exists tour jsonb;
