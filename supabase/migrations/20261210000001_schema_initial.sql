-- =====================================================================
-- Schéma initial — SaaS d'essayage virtuel
-- Toutes les tables ont la Row Level Security (RLS) activée.
-- Les clientes (sans compte) ne passent QUE par des routes serveur
-- qui utilisent la clé "service_role" : aucune politique "anon" sur leurs données.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Types ----------
create type public.user_role as enum ('creator', 'admin');
create type public.subscription_status as enum ('pending', 'active', 'expired', 'rejected');
create type public.garment_status as enum ('draft', 'digitizing', 'ready', 'published', 'archived');
create type public.garment_category as enum ('robe', 'ensemble', 'haut', 'bas', 'autre');
create type public.photo_status as enum ('pending', 'accepted', 'rejected');
create type public.job_status as enum ('queued', 'running', 'succeeded', 'failed');
create type public.order_status as enum ('new', 'contacted', 'confirmed', 'closed');
create type public.usage_kind as enum ('tryon', 'preview', 'digitize');

-- ---------- Profils (créateurs et admin) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'creator',
  full_name text,
  brand_name text,
  whatsapp text,               -- obligatoire avant de publier (contrôlé côté app)
  country text not null default 'BJ',
  created_at timestamptz not null default now()
);

-- ---------- Forfaits (configurables en base, jamais codés en dur) ----------
create table public.plans (
  code text primary key,
  name text not null,
  price_fcfa integer not null check (price_fcfa >= 0),
  max_garments integer not null check (max_garments > 0),
  monthly_tryon_quota integer not null check (monthly_tryon_quota >= 0),
  tries_per_client integer not null check (tries_per_client > 0),
  active boolean not null default true,
  sort_order integer not null default 0
);

-- ---------- Abonnements ----------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  plan_code text not null references public.plans (code),
  status public.subscription_status not null default 'pending',
  starts_at timestamptz,
  ends_at timestamptz,
  payment_reference text,      -- référence de transaction Mobile Money saisie par le créateur
  validated_by uuid references public.profiles (id),
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'active' or (starts_at is not null and ends_at is not null and ends_at > starts_at))
);
create index on public.subscriptions (creator_id, status);

-- ---------- Packs de recharge (hors MVP, modèle de données prévu) ----------
create table public.quota_topups (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  tryons integer not null check (tryons > 0),
  period date not null,        -- 1er jour du mois concerné
  status public.subscription_status not null default 'pending',
  payment_reference text,
  validated_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index on public.quota_topups (creator_id, period);

-- ---------- Modèles (vêtements) ----------
create table public.garments (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  price_fcfa integer check (price_fcfa >= 0),
  description text check (length(description) <= 1000),
  category public.garment_category not null default 'autre',
  status public.garment_status not null default 'draft',
  reference_image_path text,   -- garment_reference.png (image propre)
  metadata jsonb not null default '{}'::jsonb, -- couleurs dominantes, type haut/bas/robe...
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.garments (creator_id, status);

create table public.garment_photos (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.garments (id) on delete cascade,
  angle text not null,         -- face, dos, gauche, droite, detail, plat...
  path text not null,
  quality_check jsonb not null default '{}'::jsonb,
  status public.photo_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index on public.garment_photos (garment_id);

create table public.garment_previews (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.garments (id) on delete cascade,
  variant smallint not null check (variant between 1 and 3),
  path text,
  status public.job_status not null default 'queued',
  regenerations_used smallint not null default 0 check (regenerations_used between 0 and 1),
  created_at timestamptz not null default now(),
  unique (garment_id, variant)
);

-- ---------- Liens d'essayage ----------
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,60}$'),
  garment_id uuid references public.garments (id) on delete cascade, -- null = lien général
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Côté cliente (accès serveur uniquement) ----------
create table public.tryon_sessions (
  id uuid primary key default gen_random_uuid(),
  share_link_id uuid not null references public.share_links (id) on delete cascade,
  cookie_id text not null,     -- identifiant du cookie signé
  ip_hash text,
  phone_hash text,             -- empreinte du numéro quand il est connu
  tries_used integer not null default 0 check (tries_used >= 0),
  created_at timestamptz not null default now(),
  unique (share_link_id, cookie_id)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.tryon_sessions (id) on delete cascade,
  text_version text not null,
  created_at timestamptz not null default now()
);

create table public.tryons (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.tryon_sessions (id) on delete cascade,
  garment_id uuid not null references public.garments (id) on delete cascade,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  status public.job_status not null default 'queued',
  provider text,
  model text,
  estimated_cost_usd numeric(10, 4),
  person_image_path text,      -- photo d'origine : supprimée dès la génération réussie
  image_path text,             -- image d'essayage
  validated boolean not null default false,
  counts_in_quota boolean not null default true,
  error text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.tryons (creator_id, created_at);
create index on public.tryons (session_id);

create table public.order_requests (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  garment_id uuid not null references public.garments (id) on delete cascade,
  tryon_id uuid references public.tryons (id) on delete set null,
  first_name text not null check (length(first_name) between 1 and 80),
  whatsapp text not null check (whatsapp ~ '^\+?[0-9 ]{8,20}$'),
  message text check (length(message) <= 1000),
  status public.order_status not null default 'new',
  created_at timestamptz not null default now()
);
create index on public.order_requests (creator_id, status, created_at desc);

-- ---------- Suivi des coûts ----------
create table public.usage_ledger (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.profiles (id) on delete cascade,
  period date not null,        -- 1er jour du mois
  kind public.usage_kind not null,
  quantity integer not null default 1,
  estimated_cost_usd numeric(10, 4) not null default 0,
  ref_id uuid,                 -- tryon / garment concerné
  created_at timestamptz not null default now()
);
create index on public.usage_ledger (creator_id, period, kind);

create table public.provider_calls (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.profiles (id) on delete set null,
  provider text not null,
  model text not null,
  purpose public.usage_kind not null,
  status public.job_status not null,
  duration_ms integer,
  estimated_cost_usd numeric(10, 4) not null default 0,
  provider_request_id text,
  error text,
  created_at timestamptz not null default now()
);
create index on public.provider_calls (created_at);
create index on public.provider_calls (creator_id, created_at);

-- =====================================================================
-- Fonctions utilitaires
-- =====================================================================

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Crée automatiquement le profil à l'inscription.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un créateur ne peut pas se donner le rôle admin.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_admin() then
    raise exception 'role_change_forbidden';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Forfait actif d'un créateur (null si aucun abonnement actif).
create or replace function public.active_plan(p_creator uuid)
returns public.plans
language sql stable security definer set search_path = public
as $$
  select p.* from public.subscriptions s
  join public.plans p on p.code = s.plan_code
  where s.creator_id = p_creator and s.status = 'active'
    and now() >= s.starts_at and now() < s.ends_at
  order by s.ends_at desc
  limit 1;
$$;

-- Quota du mois : forfait + recharges validées ; et consommation.
create or replace function public.monthly_quota_status(p_creator uuid)
returns table (quota integer, used integer)
language sql stable security definer set search_path = public
as $$
  select
    coalesce((public.active_plan(p_creator)).monthly_tryon_quota, 0)
      + coalesce((select sum(t.tryons)::int from public.quota_topups t
                  where t.creator_id = p_creator and t.status = 'active'
                    and t.period = date_trunc('month', now())::date), 0),
    (select count(*)::int from public.tryons tr
      where tr.creator_id = p_creator and tr.counts_in_quota
        and tr.created_at >= date_trunc('month', now()));
$$;

-- Limite du nombre de modèles selon le forfait (les modèles archivés ne comptent pas).
create or replace function public.enforce_garment_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_max integer;
  v_count integer;
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  perform 1 from public.profiles where id = new.creator_id for update;
  v_max := coalesce((public.active_plan(new.creator_id)).max_garments, 0);
  select count(*) into v_count from public.garments
    where creator_id = new.creator_id and status <> 'archived';
  if v_count >= v_max then
    raise exception 'garment_limit_reached';
  end if;
  return new;
end;
$$;

create trigger garments_enforce_limit
  before insert on public.garments
  for each row execute function public.enforce_garment_limit();

-- =====================================================================
-- Réservation ATOMIQUE d'un essayage (appelée par le serveur uniquement).
-- Verrouille le créateur puis la session : deux requêtes simultanées
-- ne peuvent pas dépasser ni le quota du créateur, ni les essais de la cliente.
-- Codes d'erreur renvoyés : no_active_plan, quota_exhausted,
-- client_tries_exhausted, already_tried_garment, garment_unavailable.
-- =====================================================================
create or replace function public.reserve_tryon(p_session_id uuid, p_garment_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_creator uuid;
  v_plan public.plans;
  v_quota integer;
  v_used integer;
  v_session public.tryon_sessions;
  v_tryon_id uuid;
begin
  select g.creator_id into v_creator
    from public.garments g
    join public.share_links l on l.creator_id = g.creator_id
    join public.tryon_sessions s on s.share_link_id = l.id
    where g.id = p_garment_id and s.id = p_session_id
      and g.status = 'published' and l.active
      and (l.garment_id is null or l.garment_id = g.id);
  if v_creator is null then
    raise exception 'garment_unavailable';
  end if;

  -- 1) verrou créateur (quota partagé entre tous ses liens)
  perform 1 from public.profiles where id = v_creator for update;

  v_plan := public.active_plan(v_creator);
  if v_plan.code is null then
    raise exception 'no_active_plan';
  end if;

  select quota, used into v_quota, v_used from public.monthly_quota_status(v_creator);
  if v_used >= v_quota then
    raise exception 'quota_exhausted';
  end if;

  -- 2) verrou session cliente
  select * into v_session from public.tryon_sessions where id = p_session_id for update;
  if v_session.tries_used >= v_plan.tries_per_client then
    raise exception 'client_tries_exhausted';
  end if;

  -- 3) un seul essai compté par couple (session, modèle)
  if exists (select 1 from public.tryons
             where session_id = p_session_id and garment_id = p_garment_id
               and counts_in_quota and status <> 'failed') then
    raise exception 'already_tried_garment';
  end if;

  insert into public.tryons (session_id, garment_id, creator_id, status, counts_in_quota)
    values (p_session_id, p_garment_id, v_creator, 'queued', true)
    returning id into v_tryon_id;

  update public.tryon_sessions set tries_used = tries_used + 1 where id = p_session_id;

  return v_tryon_id;
end;
$$;

-- Échec technique : l'essai est rendu à la cliente et au créateur (ne compte pas).
create or replace function public.release_tryon(p_tryon_id uuid, p_error text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_tryon public.tryons;
begin
  select * into v_tryon from public.tryons where id = p_tryon_id for update;
  if v_tryon.id is null or v_tryon.status in ('succeeded', 'failed') then
    return; -- idempotent
  end if;
  update public.tryons
    set status = 'failed', counts_in_quota = false, error = left(p_error, 500), updated_at = now()
    where id = p_tryon_id;
  update public.tryon_sessions
    set tries_used = greatest(tries_used - 1, 0)
    where id = v_tryon.session_id;
end;
$$;

-- Seul le serveur (service_role) peut appeler ces deux fonctions.
revoke all on function public.reserve_tryon(uuid, uuid) from public, anon, authenticated;
revoke all on function public.release_tryon(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_tryon(uuid, uuid) to service_role;
grant execute on function public.release_tryon(uuid, text) to service_role;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.quota_topups enable row level security;
alter table public.garments enable row level security;
alter table public.garment_photos enable row level security;
alter table public.garment_previews enable row level security;
alter table public.share_links enable row level security;
alter table public.tryon_sessions enable row level security;
alter table public.consents enable row level security;
alter table public.tryons enable row level security;
alter table public.order_requests enable row level security;
alter table public.usage_ledger enable row level security;
alter table public.provider_calls enable row level security;

-- Profils
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Forfaits : lisibles par tous (page de choix)
create policy plans_read on public.plans for select to anon, authenticated
  using (active or public.is_admin());
create policy plans_admin on public.plans for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Abonnements : le créateur lit les siens et crée une demande "pending" ; l'admin gère.
create policy subs_select on public.subscriptions for select to authenticated
  using (creator_id = auth.uid() or public.is_admin());
create policy subs_insert on public.subscriptions for insert to authenticated
  with check (creator_id = auth.uid() and status = 'pending' and validated_by is null);
create policy subs_admin on public.subscriptions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy topups_select on public.quota_topups for select to authenticated
  using (creator_id = auth.uid() or public.is_admin());
create policy topups_admin on public.quota_topups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Modèles et liens : le créateur gère les siens
create policy garments_own on public.garments for all to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());
create policy garments_admin on public.garments for select to authenticated
  using (public.is_admin());

create policy photos_own on public.garment_photos for all to authenticated
  using (exists (select 1 from public.garments g where g.id = garment_id and g.creator_id = auth.uid()))
  with check (exists (select 1 from public.garments g where g.id = garment_id and g.creator_id = auth.uid()));

-- Pré-choix : lecture seule pour le créateur (générées par le serveur)
create policy previews_read on public.garment_previews for select to authenticated
  using (exists (select 1 from public.garments g where g.id = garment_id and g.creator_id = auth.uid())
         or public.is_admin());

create policy links_own on public.share_links for all to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());

-- Essayages : le créateur voit ceux de ses modèles (lecture seule)
create policy tryons_read on public.tryons for select to authenticated
  using (creator_id = auth.uid() or public.is_admin());

-- Demandes : le créateur lit et change le statut des siennes
create policy orders_read on public.order_requests for select to authenticated
  using (creator_id = auth.uid() or public.is_admin());
create policy orders_update on public.order_requests for update to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());

-- Coûts
create policy ledger_read on public.usage_ledger for select to authenticated
  using (creator_id = auth.uid() or public.is_admin());
create policy calls_admin on public.provider_calls for select to authenticated
  using (public.is_admin());

-- tryon_sessions, consents : aucune politique => accès serveur (service_role) uniquement.

-- Seul le statut d'une demande peut être modifié par le créateur.
revoke update on public.order_requests from authenticated;
grant update (status) on public.order_requests to authenticated;
-- Un créateur ne modifie que ses infos de profil, pas son rôle ni son id.
revoke update on public.profiles from authenticated;
grant update (full_name, brand_name, whatsapp, country) on public.profiles to authenticated;
grant update (role) on public.profiles to authenticated; -- contrôlé par le trigger (admin seulement)
