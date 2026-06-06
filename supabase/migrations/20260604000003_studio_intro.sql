-- Demo Studio: optional welcome card shown before the first step in the player.
alter table public.demos add column if not exists intro jsonb;
