-- Client profiles: the person to deal with at a customer, and where their invoices go when
-- that isn't their main address. Both start blank, so nothing changes for existing customers.
alter table public.businesses add column if not exists contact_name text not null default '';
alter table public.businesses add column if not exists invoice_address text not null default '';
