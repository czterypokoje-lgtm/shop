-- Retention and deletion requests, as one function.
--
-- The privacy policy promises: invoice data 7 years (fiscal bewaarplicht),
-- other customer data at most 2 years after the last contact, and the right
-- to erasure on request. Until now nothing enforced any of it. This function
-- anonymises rather than deletes: the order row stays (numbers, items, status,
-- stock history, invoice link), the person disappears from it.
--
--   select public.anonymise_customer_data();                 -- the monthly run (2-year rule, 7-year rule)
--   select public.anonymise_customer_data('jan@example.com'); -- one person's erasure request, any age
--
-- An erasure request does not touch invoices younger than 7 years: the
-- Belastingdienst's retention duty outranks the AVG request for those fields
-- (art. 17 lid 3 sub b AVG), and the customer is told so.
-- The suppression list (marketing_suppressions) is kept on purpose: it is the
-- only way to keep honouring an unsubscribe.

alter table public.orders add column if not exists anonymised_at timestamptz;
alter table public.leads  add column if not exists anonymised_at timestamptz;
alter table public.sales_invoices add column if not exists anonymised_at timestamptz;

create or replace function public.anonymise_customer_data(p_email text default null)
returns table (orders_done int, leads_done int, invoices_done int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_cutoff timestamptz := now() - interval '2 years';
  v_fiscal date := (now() at time zone 'Europe/Amsterdam')::date - interval '7 years';
  n_orders int; n_leads int; n_invoices int;
begin
  -- Orders: the person's fields go, the order itself stays.
  with hit as (
    update public.orders o
       set name = '[verwijderd]',
           email = 'verwijderd-' || o.id || '@anoniem.invalid',
           phone = null,
           street = '[verwijderd]',
           postcode = left(regexp_replace(o.postcode, '\s', '', 'g'), 4),
           kenteken = null,
           internal_note = null,
           return_reason = case when o.return_reason is null then null else '[verwijderd]' end,
           consent_marketing = false,
           consent_ip = null,
           anonymised_at = now()
     where o.anonymised_at is null
       and (
         (v_email is null and o.created_at < v_cutoff)
         or (v_email is not null and lower(o.email) = v_email)
       )
    returning o.email as new_email, lower(o.email) as old_email
  )
  select count(*) into n_orders from hit;

  -- Leads: same idea.
  with hit as (
    update public.leads l
       set name = case when l.name is null then null else '[verwijderd]' end,
           email = case when l.email is null then null else 'verwijderd-' || l.id || '@anoniem.invalid' end,
           phone = null,
           photo_url = null,
           consent_marketing = false,
           anonymised_at = now()
     where l.anonymised_at is null
       and (
         (v_email is null and l.created_at < v_cutoff)
         or (v_email is not null and lower(l.email) = v_email)
       )
    returning 1
  )
  select count(*) into n_leads from hit;

  -- The send log names the address; it only needs to say *that* a mail went out.
  if v_email is not null then
    update public.marketing_sends set email = '[verwijderd]' where lower(email) = v_email;
  else
    update public.marketing_sends set email = '[verwijderd]' where sent_at < v_cutoff and email <> '[verwijderd]';
  end if;

  -- Invoices: only past the fiscal retention, never on request.
  with hit as (
    update public.sales_invoices i
       set client_name = '[verwijderd]', client_street = null, client_postcode = null,
           client_email = null, client_phone = null, client_btw = null,
           anonymised_at = now()
     where i.anonymised_at is null and v_email is null and i.issue_date < v_fiscal
    returning 1
  )
  select count(*) into n_invoices from hit;

  return query select n_orders, n_leads, n_invoices;
end $$;

revoke all on function public.anonymise_customer_data(text) from public, anon, authenticated;
grant execute on function public.anonymise_customer_data(text) to service_role;
notify pgrst, 'reload schema';
