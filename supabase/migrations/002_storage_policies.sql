-- Supabase Storage Bucket & Policies for NOVA AI
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'nova-uploads',
  'nova-uploads',
  false,
  10485760,
  array[
    'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'application/pdf', 'text/plain', 'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

-- Users can only access files inside their own folder: {user_id}/...
create policy "nova_storage_read_own"
on storage.objects for select
using (bucket_id = 'nova-uploads' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "nova_storage_insert_own"
on storage.objects for insert
with check (bucket_id = 'nova-uploads' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "nova_storage_delete_own"
on storage.objects for delete
using (bucket_id = 'nova-uploads' and auth.uid()::text = (storage.foldername(name))[1]);
