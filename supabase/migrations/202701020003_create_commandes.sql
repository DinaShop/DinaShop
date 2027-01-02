-- Commandes DinaShop : les commandes sont créées par le webhook Stripe.
create table if not exists public.commandes (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  nom_client text,
  email text,
  telephone text,
  adresse_livraison jsonb not null default '{}'::jsonb,
  articles jsonb not null default '[]'::jsonb,
  montant_total integer not null default 0,
  devise text not null default 'eur',
  statut_paiement text not null default 'unpaid',
  statut_commande text not null default 'À préparer',
  created_at timestamptz not null default now()
);

alter table public.commandes enable row level security;

drop policy if exists "Admin peut lire les commandes" on public.commandes;
create policy "Admin peut lire les commandes"
  on public.commandes for select to authenticated using (true);

drop policy if exists "Admin peut modifier le statut des commandes" on public.commandes;
create policy "Admin peut modifier le statut des commandes"
  on public.commandes for update to authenticated using (true) with check (true);

-- Aucun droit d'insertion public/authenticated : seul le webhook serveur (clé service role) crée les commandes.
