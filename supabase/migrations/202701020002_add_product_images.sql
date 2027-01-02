alter table public.produits
  add column if not exists images text[] not null default '{}';

-- Les anciennes fiches gardent leur photo principale dans image_url.
-- Les nouvelles fiches enregistreront toutes leurs photos dans images.
