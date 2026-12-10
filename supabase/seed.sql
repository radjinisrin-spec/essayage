-- Forfaits de départ (modifiables ensuite en base par l'administratrice).
insert into public.plans (code, name, price_fcfa, max_garments, monthly_tryon_quota, tries_per_client, sort_order) values
  ('starter',  'Starter',   9900,  8,  60, 2, 1),
  ('pro',      'Pro',      15000, 15, 120, 3, 2),
  ('business', 'Business', 20000, 30, 220, 3, 3)
on conflict (code) do update set
  name = excluded.name,
  price_fcfa = excluded.price_fcfa,
  max_garments = excluded.max_garments,
  monthly_tryon_quota = excluded.monthly_tryon_quota,
  tries_per_client = excluded.tries_per_client,
  sort_order = excluded.sort_order;
