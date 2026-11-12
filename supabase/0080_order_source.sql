-- ============================================================================
-- 0080: an order remembers where it came from.
--
-- Run once in the Supabase SQL editor (main project, the one the CRM shares).
-- Idempotent: safe to run twice. Additive only: no column is changed or
-- dropped, no row is touched, no policy is changed.
--
-- WHY. Today an order carries no source at all, so "Shopping cost 150 euro and
-- gave 1 sale" cannot be checked order by order (tracking plan 09, step 1).
-- The shop (api/checkout) writes these columns right AFTER the order exists,
-- in a separate update that never blocks the order. So the shop works the same
-- before and after you run this file: before, the source is simply not kept
-- (one warning line in the log); after, every new order carries it.
--
-- WHAT IS KEPT (first touch of the visit that ended in the order):
--   source        one word: ads, shopping, meta, campaign, organic, referral,
--                 website (came from our own main site), direct. NULL means
--                 nothing was recorded (the visitor had not agreed to
--                 measurement and had no ad click id), which is not "direct".
--   gclid, wbraid, gbraid, msclkid, oppref   ad click ids (from the main
--                 site's as24_clickid cookie, or the landing URL after consent)
--   fbclid        Meta ad click id (after consent only)
--   utm_source, utm_medium, utm_campaign     hand-built campaign links
--   campaign_id, keyword    Google Ads {campaignid} / {keyword} from the Final
--                 URL suffix of 0064 (gad_campaignid, kw)
--   referrer      host + path of the page that sent the visitor, no query
--   landing_page  path of the first page, no query string
-- Names mirror the same fields on public.leads, so the CRM can report both
-- the same way. Nothing here is a name, address or e-mail.
--
-- WHO MAY READ IT. Same as the rest of orders: the table-level grant and the
-- office-only policy from 0009 cover new columns automatically.
-- ============================================================================

alter table public.orders add column if not exists source       text;
alter table public.orders add column if not exists gclid        text;
alter table public.orders add column if not exists wbraid       text;
alter table public.orders add column if not exists gbraid       text;
alter table public.orders add column if not exists msclkid      text;
alter table public.orders add column if not exists oppref       text;
alter table public.orders add column if not exists fbclid       text;
alter table public.orders add column if not exists utm_source   text;
alter table public.orders add column if not exists utm_medium   text;
alter table public.orders add column if not exists utm_campaign text;
alter table public.orders add column if not exists campaign_id  text;
alter table public.orders add column if not exists keyword      text;
alter table public.orders add column if not exists referrer     text;
alter table public.orders add column if not exists landing_page text;

comment on column public.orders.source is
  'Where the visit that ended in this order came from: ads, shopping, meta, campaign, organic, referral, website, direct. NULL = nothing recorded (no consent, no ad click id), not the same as direct.';
comment on column public.orders.gclid is
  'Google Ads click id, from the as24_clickid cookie or the landing URL (after consent). For ties to Google Ads; never shown to the customer.';
comment on column public.orders.referrer is
  'Host + path of the referring page, no query string. "(eigen site) ..." when the visitor came from our own main site.';
comment on column public.orders.landing_page is
  'Path of the first page of the visit, without query string (a search term or number plate must never end up here).';

-- "Orders per source this month" without scanning the table.
create index if not exists orders_source_idx
  on public.orders (source, created_at desc)
  where source is not null;

notify pgrst, 'reload schema';
