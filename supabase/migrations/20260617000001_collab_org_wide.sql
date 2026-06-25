-- ─────────────────────────────────────────────────────────────────────────────
-- Org-wide collab shares ("Everyone at <company>").
--
-- A single broadcast row (recipient_id null, scope = 'org') makes a demo visible
-- to everyone in the sharer's organization, surfaced in their "Shared with me"
-- list. Unlike individual collab shares, this writes NO notifications — the app
-- never invokes notify-colleague for org-wide shares.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.collab_shares
  alter column recipient_id drop not null;

alter table public.collab_shares
  add column if not exists scope text not null default 'user'; -- 'user' | 'org'

-- A row is either an individual share (recipient set) or an org-wide broadcast.
alter table public.collab_shares
  drop constraint if exists collab_scope_chk;
alter table public.collab_shares
  add constraint collab_scope_chk check (
    (scope = 'user' and recipient_id is not null) or
    (scope = 'org'  and recipient_id is null)
  );

-- One broadcast row per demo per org (idempotent toggle).
create unique index if not exists collab_org_demo_uniq
  on public.collab_shares (organization_id, demo_id)
  where scope = 'org' and target_kind = 'demo';

-- ─── RLS: allow org-wide insert/select ───────────────────────────────────────
-- Recreate the insert/select policies so the broadcast row (recipient_id null)
-- is insertable by the sharer and readable by everyone in the same org.

drop policy if exists "collab_insert_sharer" on public.collab_shares;
create policy "collab_insert_sharer"
  on public.collab_shares for insert
  with check (
    auth.uid() = sharer_id
    and organization_id = (select organization_id from public.profiles where id = auth.uid())
    and (
      (scope = 'user' and public.can_collab_share_to(recipient_id)) or
      (scope = 'org'  and recipient_id is null)
    )
  );

drop policy if exists "collab_select_party" on public.collab_shares;
create policy "collab_select_party"
  on public.collab_shares for select
  using (
    auth.uid() = sharer_id
    or auth.uid() = recipient_id
    or (scope = 'org' and organization_id = (select organization_id from public.profiles where id = auth.uid()))
  );
-- collab_delete_party is unchanged: the sharer can delete the broadcast row.

-- ─── Demo + steps read access for org-wide shares ────────────────────────────
-- Mirror demos_select_collab / demo_steps_select_collab but match the org-wide
-- broadcast row (scope='org', same org) instead of recipient_id = auth.uid().

create policy "demos_select_org_collab"
  on public.demos for select
  using (exists (
    select 1 from public.collab_shares c
    where c.demo_id = demos.id and c.target_kind = 'demo' and c.scope = 'org'
      and c.organization_id = (select organization_id from public.profiles where id = auth.uid())
  ));

create policy "demo_steps_select_org_collab"
  on public.demo_steps for select
  using (exists (
    select 1 from public.demos d
    join public.collab_shares c on c.demo_id = d.id
    where d.id = demo_steps.demo_id and c.target_kind = 'demo' and c.scope = 'org'
      and c.organization_id = (select organization_id from public.profiles where id = auth.uid())
  ));
