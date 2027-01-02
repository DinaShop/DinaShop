-- DinaShop: catégories, couleurs et tailles disponibles par produit
alter table public.produits
  add column if not exists categorie text not null default 'Autres',
  add column if not exists couleurs text[] not null default '{}',
  add column if not exists tailles text[] not null default '{}';

create index if not exists produits_categorie_idx on public.produits (categorie);
