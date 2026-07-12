-- Demo settings dialog: free-form tags + player autoplay behaviour.
alter table public.demos add column if not exists tags jsonb not null default '[]'::jsonb;
alter table public.demos add column if not exists autoplay boolean not null default true;
