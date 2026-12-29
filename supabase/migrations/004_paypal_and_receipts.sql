-- Life-Saver v4 Migration:
-- Add payment receipt URL on donor_facilitations and allow authenticated receipt uploads

alter table public.donor_facilitations
  add column if not exists receipt_url text;

create policy "Authenticated users can upload receipts to public-media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'public-media' and name like 'receipts/%');

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
