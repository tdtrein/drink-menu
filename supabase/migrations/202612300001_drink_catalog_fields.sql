alter table public.drink_inventory
  add column if not exists description text,
  add column if not exists image text,
  add column if not exists ingredients jsonb not null default '[]'::jsonb;

grant select, insert, update on public.drink_inventory to service_role;
