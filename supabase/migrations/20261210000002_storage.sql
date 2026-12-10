-- =====================================================================
-- Stockage : buckets PRIVÉS uniquement. Accès par URL signées courtes,
-- générées côté serveur. Les photos des clientes ne sont jamais lisibles
-- par un compte créateur.
-- Ignoré si le schéma "storage" n'existe pas (tests locaux hors Supabase).
-- =====================================================================
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'schéma storage absent : migration ignorée';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('garments',      'garments',      false, 8388608, array['image/jpeg','image/png','image/webp']),
    ('client-photos', 'client-photos', false, 8388608, array['image/jpeg','image/png','image/webp']),
    ('tryons',        'tryons',        false, 8388608, array['image/jpeg','image/png','image/webp']),
    ('app-assets',    'app-assets',    false, 8388608, array['image/jpeg','image/png','image/webp'])
  on conflict (id) do nothing;

  -- Le créateur gère les fichiers de son dossier : garments/{son id}/...
  execute $p$
    create policy garments_bucket_own on storage.objects for all to authenticated
      using (bucket_id = 'garments' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'garments' and (storage.foldername(name))[1] = auth.uid()::text)
  $p$;
  -- client-photos, tryons, app-assets : aucune politique => serveur uniquement.
end $$;
