-- ============================================================================
-- 0085: what each article really cost, per day.
--
-- Run after 0084_marketing_events.sql (main project). Idempotent. NOT RUN YET:
-- the owner runs it in the SQL editor before the deploy that adds the
-- /api/prices/log cron (vercel.json).
--
-- A crossed-out price may only be our own lowest price of the 30 days before
-- the reduction (Besluit prijsaanduiding producten). The shop kept no price
-- history, so it could not show one. One row per article per day, written by
-- the cron; no personal data. A price that is changed and changed back between
-- two runs is not seen.
--
-- The reference price for a reduction that starts on :start, usable only when
-- the article has 30 logged days before it:
--   select slug, min(price) from public.price_history
--    where day >= :start::date - 30 and day < :start::date
--    group by slug having count(*) = 30;
-- ============================================================================

create table if not exists public.price_history (
  slug  text not null,
  day   date not null,                 -- date in the Netherlands
  price numeric(10,2) not null check (price > 0),  -- consumer price incl. btw
  primary key (slug, day)
);

alter table public.price_history enable row level security;
revoke all on public.price_history from anon, authenticated;
grant select on public.price_history to authenticated;
grant select, insert on public.price_history to service_role;
drop policy if exists price_history_office_read on public.price_history;
create policy price_history_office_read on public.price_history
  for select to authenticated using (public.crm_role() in ('owner', 'kantoor'));
notify pgrst, 'reload schema';
