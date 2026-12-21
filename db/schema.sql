-- FLASHBOT database schema (PostgreSQL 14+ / Supabase)
-- Idempotent: safe to run several times.

create extension if not exists pgcrypto;

create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null,                -- 'cron' | 'manual'
  parts text[] not null,                -- {'news','trends','hooks'}
  status text not null default 'running', -- running | success | partial | error
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  stats jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb
);
create index if not exists runs_started_idx on runs (started_at desc);
-- at most one refresh running at a time (atomic lock)
create unique index if not exists runs_one_running on runs ((true)) where status = 'running';

create table if not exists source_status (
  source_id text primary key,
  name text not null,
  kind text not null,                   -- news | trend
  ok boolean not null default false,
  last_count int not null default 0,
  last_ok_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Raw articles collected from feeds (kept 14 days; used for "new" detection)
create table if not exists articles (
  url text primary key,
  source_id text not null,
  source_name text not null,
  title text not null,
  summary text,
  image_url text,
  published_at timestamptz,
  first_seen_at timestamptz not null default now()
);
create index if not exists articles_seen_idx on articles (first_seen_at desc);

create table if not exists news_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs(id) on delete cascade,
  edition_date date not null,
  rank int not null,
  title text not null,
  category text not null,
  image_url text,
  summary text not null,
  facts jsonb not null default '[]'::jsonb,       -- verified facts reported by the sources
  claims jsonb not null default '[]'::jsonb,      -- [{who, what}] attributed statements
  analysis text,                                  -- analysis / context (labelled as such)
  status text not null default 'confirmé',        -- confirmé | en développement | non confirmé
  why_video text,
  angle text,
  virality text,                                  -- faible | moyen | élevé
  virality_reason text,
  priority boolean not null default false,
  sources jsonb not null default '[]'::jsonb,     -- [{name, url, published_at}] taken from collected data, never generated
  published_at timestamptz,
  ai boolean not null default true,               -- false when produced by the heuristic fallback
  prep jsonb,                                     -- cached "Préparer ma vidéo" result
  created_at timestamptz not null default now()
);
create index if not exists news_run_idx on news_items (run_id, rank);
create index if not exists news_date_idx on news_items (edition_date desc);

create table if not exists trends (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs(id) on delete cascade,
  edition_date date not null,
  rank int not null,
  name text not null,
  description text not null,
  platform text not null,
  why_now text,
  format_example text,
  adaptation text,
  example_url text,
  evidence jsonb not null default '[]'::jsonb,    -- [{label, url}] signals backing the trend
  freshness text not null,                        -- vérifiée | probable | non vérifiable
  evolution text,
  detected_at timestamptz not null default now()
);
create index if not exists trends_run_idx on trends (run_id, rank);
alter table trends add column if not exists ai boolean not null default true;
alter table trends add column if not exists kind text not null default 'sujet';  -- sujet | video
alter table trends add column if not exists image_url text;

create table if not exists hooks (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  text text not null,
  technique text not null,
  topic text,
  news_item_id uuid references news_items(id) on delete set null,
  tone text,
  created_at timestamptz not null default now()
);
create index if not exists hooks_created_idx on hooks (created_at desc);
alter table hooks add column if not exists position int not null default 0;
alter table news_items add column if not exists latest_at timestamptz;
alter table news_items add column if not exists outlets int not null default 1;
alter table news_items add column if not exists quotes jsonb not null default '[]'::jsonb;

create table if not exists market_snapshots (
  id uuid primary key default gen_random_uuid(),
  taken_at timestamptz not null default now(),
  quotes jsonb not null                            -- [{symbol, name, group, price, changePct, at, source}]
);
alter table market_snapshots enable row level security;

create table if not exists favorites (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                   -- news | trend | hook
  ref_id uuid,
  payload jsonb not null,               -- snapshot, survives cleanup
  note text,
  created_at timestamptz not null default now(),
  unique (kind, ref_id)
);

create table if not exists login_attempts (
  id bigserial primary key,
  ip text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_idx on login_attempts (ip, at desc);

-- Supabase: block the public REST API completely. The app talks to Postgres
-- directly from the server, so no policy is needed.
alter table runs enable row level security;
alter table source_status enable row level security;
alter table articles enable row level security;
alter table news_items enable row level security;
alter table trends enable row level security;
alter table hooks enable row level security;
alter table favorites enable row level security;
alter table login_attempts enable row level security;
