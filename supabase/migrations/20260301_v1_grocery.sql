-- Grocery List PWA Schema
-- Shared grocery list with expiration tracking and consumption history

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Grocery items table
create table if not exists public.grocery_items (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  category text,
  quantity numeric default 1,
  unit text,
  added_by uuid references auth.users(id),
  added_at timestamptz default now(),
  expiration_date date,
  purchased_at timestamptz,
  consumed_at timestamptz,
  is_active boolean default true,
  notes text
);

-- Consumption history for smart recommendations
create table if not exists public.consumption_history (
  id uuid primary key default uuid_generate_v4(),
  item_name text not null,
  consumed_at timestamptz default now(),
  quantity numeric default 1,
  user_id uuid references auth.users(id)
);

-- RLS policies
alter table public.grocery_items enable row level security;
alter table public.consumption_history enable row level security;

-- Everyone can read grocery items
create policy "Anyone can read grocery items" on public.grocery_items
  for select using (true);

-- Authenticated users can insert/update their own items
create policy "Users can manage their own items" on public.grocery_items
  for all using (auth.uid() = added_by);

-- Shared household: allow both users to see same list (via shared household tag)
-- For now, we'll make it publicly readable/writable for simplicity
create policy "Public read grocery items" on public.grocery_items
  for select using (true);

create policy "Public insert grocery items" on public.grocery_items
  for insert with check (true);

create policy "Public update grocery items" on public.grocery_items
  for update using (true);

create policy "Public delete grocery items" on public.grocery_items
  for delete using (true);

-- Consumption history policies
create policy "Public read consumption history" on public.consumption_history
  for select using (true);

create policy "Public insert consumption history" on public.consumption_history
  for insert with check (true);

-- Indexes
create index idx_grocery_items_active on public.grocery_items(is_active);
create index idx_grocery_items_expiration on public.grocery_items(expiration_date);
create index idx_consumption_history_item on public.consumption_history(item_name);
create index idx_consumption_history_date on public.consumption_history(consumed_at);
