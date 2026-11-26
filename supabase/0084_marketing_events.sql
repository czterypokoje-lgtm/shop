-- What happened to each marketing mail after it left: Resend reports
-- delivered / opened / clicked / bounced / complained through the signed
-- webhook; the shop keeps them here so the CRM can show a funnel per flow,
-- not only "sent". The send row keeps Resend's message id so events can be
-- joined back to the flow and the order they came from.
alter table public.marketing_sends add column if not exists provider_id text;
create index if not exists marketing_sends_provider_idx on public.marketing_sends (provider_id) where provider_id is not null;

create table if not exists public.marketing_events (
  id          uuid primary key default gen_random_uuid(),
  svix_id     text unique,             -- Resend's delivery id: a retried webhook is the same row
  provider_id text,                    -- Resend message id, joins marketing_sends.provider_id
  type        text not null,           -- delivered | opened | clicked | bounced | complained | delivery_delayed
  email       text,
  url         text,                    -- for clicked: the link
  occurred_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists marketing_events_provider_idx on public.marketing_events (provider_id, type);
create index if not exists marketing_events_time_idx on public.marketing_events (occurred_at desc);

alter table public.marketing_events enable row level security;
revoke all on public.marketing_events from anon, authenticated;
grant select on public.marketing_events to authenticated;
drop policy if exists marketing_events_office_read on public.marketing_events;
create policy marketing_events_office_read on public.marketing_events
  for select to authenticated using (public.crm_role() in ('owner', 'kantoor'));
notify pgrst, 'reload schema';
