-- Mend & Stitch — Supabase Postgres Schema
-- Run this in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/mgwuvbkrhnqszdawirww/sql

create table if not exists public.users (
  id text primary key,
  name text not null,
  email text not null unique,
  role text not null check (role in ('customer', 'shop')),
  neighborhood text not null default 'Maplewood',
  password_hash text not null,
  created_at bigint not null
);

create table if not exists public.sessions (
  token text primary key,
  user_id text not null references public.users(id) on delete cascade,
  created_at bigint not null
);

create table if not exists public.requests (
  id text primary key,
  owner_id text references public.users(id) on delete set null,
  title text not null,
  category text not null,
  description text not null,
  turnaround text not null,
  neighborhood text not null,
  customer text not null,
  budget text not null default '',
  status text not null check (status in ('Pending', 'Quoted', 'In Progress', 'Ready for Pickup')),
  photo text,
  created_at bigint not null
);

create table if not exists public.quotes (
  id text primary key,
  request_id text not null references public.requests(id) on delete cascade,
  shop_id text,
  shop_name text not null,
  price numeric not null,
  completion_date text not null,
  pickup_window text not null,
  note text not null default '',
  accepted boolean not null default false,
  created_at bigint not null
);

-- Indexes for fast filtering and joins
create index if not exists idx_requests_category on public.requests(category);
create index if not exists idx_requests_status on public.requests(status);
create index if not exists idx_requests_created_at on public.requests(created_at desc);
create index if not exists idx_quotes_request_id on public.quotes(request_id);
create index if not exists idx_sessions_user_id on public.sessions(user_id);

-- Row Level Security (enable with service-role bypass for server-side Node API)
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.requests enable row level security;
alter table public.quotes enable row level security;

-- Public read access for the live local request feed
create policy "Public read requests" on public.requests for select using (true);
create policy "Public read quotes" on public.quotes for select using (true);
