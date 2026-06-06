-- Demo Studio: optional exit card shown after the last step in the player.
alter table public.demos add column if not exists outro jsonb;
