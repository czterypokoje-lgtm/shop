-- ============================================================================
-- 0080: orders get a place to keep the key code.
--
-- Run after 0079_decrement_product_stock.sql. Idempotent.
--
-- SERVICE_DESCRIPTION has always told the customer, on the EUR 19,95 cutting
-- service, "u geeft uw sleutelcode of kenteken door". Only the kenteken ever
-- had a field and a column. A customer holding the actual code — the thing
-- that determines the cut — had nowhere to put it, so either it arrived in a
-- free-text note nobody parses, or we cut from the plate instead.
--
-- Nullable on purpose. The plate stays the fallback and most customers will
-- not have the code; requiring it would block orders the shop can fulfil.
--
-- Not constrained by pattern. Key codes vary by manufacturer — "K4 2187",
-- "FA57", ten-digit Mercedes codes — and a CHECK here would reject real ones.
-- The office reads this field; the database does not decode it.
-- ============================================================================

alter table public.orders
  add column if not exists sleutelcode text;

comment on column public.orders.sleutelcode is
  'Key code supplied by the customer, from the security card or their dealer. '
  'Optional: kenteken remains the fallback. Free text — codes vary by make.';

notify pgrst, 'reload schema';
