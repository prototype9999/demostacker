-- Exclusive booth mode — booth_enabled means "THE stack the booth shows".
--
-- The app treats booth_enabled as a per-user singleton: enabling a stack
-- un-booths the previous one (clear-then-set, so the partial unique index
-- below never sees two flags in flight). Existing data predates that rule —
-- the legacy import used to flag every 'event'-purpose stack — so backfill
-- exclusivity first, then harden the invariant at the DB level.

-- 1) Backfill: per user, keep the flag only on the most recently updated
--    booth-enabled hub (id is a deterministic tie-break). The subquery reads
--    the statement's snapshot, so the newest flagged row always survives.
-- updated_at is left untouched: bumping it would shuffle the hub list order
-- for rows the user didn't actually edit.
update public.hubs h
set booth_enabled = false
where h.booth_enabled
  and exists (
    select 1
    from public.hubs k
    where k.user_id = h.user_id
      and k.booth_enabled
      and (k.updated_at > h.updated_at
        or (k.updated_at = h.updated_at and k.id > h.id))
  );

-- 2) At most one booth stack per user.
create unique index if not exists hubs_one_booth_per_user
  on public.hubs (user_id)
  where booth_enabled;
