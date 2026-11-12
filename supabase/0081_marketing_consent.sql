-- E-mail marketing: consent on shop orders, the suppression list, the send log.
-- Run once in Supabase (SQL editor). Additive and idempotent: safe to run twice,
-- changes no existing row, removes nothing. The shop works before and after it.
--
-- Numbered 0081 because 0080 is taken by 0080_order_source.sql (another branch).
--
-- 1. Consent on the order: the same four columns the CRM keeps on `leads`
--    (supabase/migrations/0001_leads_sellable.sql in the CRM). Written by
--    /api/checkout only when the customer ticked the (unticked) box.

alter table public.orders add column if not exists consent_marketing    boolean not null default false;
alter table public.orders add column if not exists consent_at           timestamptz;
alter table public.orders add column if not exists consent_text_version text;
alter table public.orders add column if not exists consent_ip           inet;

create index if not exists orders_consent_marketing_idx
  on public.orders (lower(email))
  where consent_marketing = true;

-- 2. Suppression list: one row per address that must never get marketing mail
--    again — unsubscribed (link or one-click button), complained (marked as
--    spam) or hard-bounced (Resend webhook). Lower-case address as the key.
--    Removing a row is a manual, deliberate act by the office.

create table if not exists public.marketing_suppressions (
  email      text primary key check (email = lower(email)),
  reason     text not null check (reason in ('unsubscribed', 'complained', 'bounced')),
  source     text,
  created_at timestamptz not null default now()
);

-- 3. Send log: what went to whom, once per flow per order/lead.
--    The unique key is what stops a double send when two runs overlap.

create table if not exists public.marketing_sends (
  id       uuid primary key default gen_random_uuid(),
  flow     text not null,
  ref      text not null,            -- 'o-<order id>' or 'l-<lead id>'
  email    text not null,
  status   text not null default 'sent' check (status in ('sent', 'failed')),
  sent_at  timestamptz not null default now(),
  unique (flow, ref)
);
create index if not exists marketing_sends_email_idx on public.marketing_sends (email, sent_at desc);

-- 4. Access: the shop writes with the service role. The office can read both
--    tables in the CRM; the public cannot see them at all.

alter table public.marketing_suppressions enable row level security;
alter table public.marketing_sends        enable row level security;
revoke all on public.marketing_suppressions from anon, authenticated;
revoke all on public.marketing_sends        from anon, authenticated;

grant select on public.marketing_suppressions to authenticated;
grant select on public.marketing_sends        to authenticated;

drop policy if exists marketing_suppressions_office_read on public.marketing_suppressions;
create policy marketing_suppressions_office_read on public.marketing_suppressions
  for select to authenticated using (public.crm_role() in ('owner', 'kantoor'));

drop policy if exists marketing_sends_office_read on public.marketing_sends;
create policy marketing_sends_office_read on public.marketing_sends
  for select to authenticated using (public.crm_role() in ('owner', 'kantoor'));

notify pgrst, 'reload schema';
