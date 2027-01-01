-- DinaShop : droits d'administration sur public.produits.
-- À exécuter une seule fois dans l'éditeur SQL Supabase.
-- Le rôle admin doit être placé dans app_metadata par un administrateur
-- du projet (jamais dans user_metadata modifiable par l'utilisateur).

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'produits'
      and policyname = 'produits_admin_insert'
  ) then
    create policy produits_admin_insert on public.produits
      for insert to authenticated
      with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'produits'
      and policyname = 'produits_admin_update'
  ) then
    create policy produits_admin_update on public.produits
      for update to authenticated
      using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
      with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'produits'
      and policyname = 'produits_admin_delete'
  ) then
    create policy produits_admin_delete on public.produits
      for delete to authenticated
      using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
  end if;
end
$$;
