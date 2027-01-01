-- DinaShop: ajouter l’identifiant du tarif Stripe à chaque vêtement
alter table public.produits
add column if not exists stripe_price_id text;

create unique index if not exists produits_stripe_price_id_unique
on public.produits (stripe_price_id)
where stripe_price_id is not null;
