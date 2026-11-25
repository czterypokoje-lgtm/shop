-- Every paid webshop order gets a factuur, automatically, in the same
-- sales_invoices table the office already uses (CRM migration 0032): one
-- numbering (I-00042), one Facturen list, one place for the boekhouding.
--
-- The link lives on the order. An order has at most one invoice; the invoice
-- keeps its own snapshot of lines and totals, so it stays reproducible even if
-- the order row is edited later.
alter table public.orders add column if not exists invoice_id uuid references public.sales_invoices (id) on delete set null;
create unique index if not exists orders_invoice_id_idx on public.orders (invoice_id) where invoice_id is not null;
notify pgrst, 'reload schema';
