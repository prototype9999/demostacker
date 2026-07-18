-- Demo settings → Style tab: demo-wide default element accent + beacon style
-- (elements without their own color/beaconStyle inherit it; also tints the
-- player chrome). Nullable jsonb, mirroring intro/outro/tour.
alter table public.demos add column if not exists style jsonb;
