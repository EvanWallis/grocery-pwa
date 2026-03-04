-- Shopping list persistence for grocery app

create table if not exists public.shopping_items (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  category text,
  quantity numeric default 1,
  unit text,
  notes text,
  added_by uuid references auth.users(id),
  added_at timestamptz default now()
);

alter table public.shopping_items enable row level security;

create policy "Public read shopping items" on public.shopping_items
  for select using (true);

create policy "Public insert shopping items" on public.shopping_items
  for insert with check (true);

create policy "Public update shopping items" on public.shopping_items
  for update using (true);

create policy "Public delete shopping items" on public.shopping_items
  for delete using (true);

create index if not exists idx_shopping_items_added_at on public.shopping_items(added_at desc);
create index if not exists idx_shopping_items_name on public.shopping_items(name);
