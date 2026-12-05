create table if not exists public.drink_inventory (
  drink_key text primary key,
  category text not null,
  drink_name text not null,
  initial_quantity integer not null default 4 check (initial_quantity >= 0),
  remaining_quantity integer not null default 4 check (remaining_quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint remaining_not_above_initial check (remaining_quantity <= initial_quantity)
);

create table if not exists public.drink_reservations (
  id uuid primary key default gen_random_uuid(),
  drink_key text not null references public.drink_inventory(drink_key),
  created_at timestamptz not null default now()
);

alter table public.drink_inventory enable row level security;
alter table public.drink_reservations enable row level security;
revoke all on public.drink_inventory from anon, authenticated;
revoke all on public.drink_reservations from anon, authenticated;

insert into public.drink_inventory (drink_key, category, drink_name, initial_quantity, remaining_quantity)
values
  ('Frisdrank::Cola', 'Frisdrank', 'Cola', 4, 4),
  ('Frisdrank::Cola zero', 'Frisdrank', 'Cola zero', 4, 4),
  ('Frisdrank::Ice Tea', 'Frisdrank', 'Ice Tea', 4, 4),
  ('Frisdrank::Fuze Tea', 'Frisdrank', 'Fuze Tea', 4, 4),
  ('Frisdrank::Fanta', 'Frisdrank', 'Fanta', 4, 4),
  ('Frisdrank::Schweppes Agrum', 'Frisdrank', 'Schweppes Agrum', 4, 4),
  ('Frisdrank::Schweppes Mojito', 'Frisdrank', 'Schweppes Mojito', 4, 4),
  ('Frisdrank::Tonic', 'Frisdrank', 'Tonic', 4, 4),
  ('Cocktails::Gin tonic', 'Cocktails', 'Gin tonic', 4, 4),
  ('Cocktails::Moscow Mule', 'Cocktails', 'Moscow Mule', 4, 4),
  ('Cocktails::Aperol Spritz', 'Cocktails', 'Aperol Spritz', 4, 4),
  ('Cocktails::Mojito', 'Cocktails', 'Mojito', 4, 4),
  ('Cocktails::Cosmopolitan', 'Cocktails', 'Cosmopolitan', 4, 4),
  ('Pils::Stella artois', 'Pils', 'Stella artois', 4, 4),
  ('Pils::Desperados', 'Pils', 'Desperados', 4, 4),
  ('Zware bieren::Triple D''Anvers', 'Zware bieren', 'Triple D''Anvers', 4, 4),
  ('Zware bieren::Duvel', 'Zware bieren', 'Duvel', 4, 4),
  ('Zware bieren::Duvel 6.66', 'Zware bieren', 'Duvel 6.66', 4, 4),
  ('Zware bieren::Duvel Imperial Blond', 'Zware bieren', 'Duvel Imperial Blond', 4, 4),
  ('Zware bieren::Cornet', 'Zware bieren', 'Cornet', 4, 4),
  ('Zware bieren::Cornet Smoked', 'Zware bieren', 'Cornet Smoked', 4, 4),
  ('Zware bieren::Lupulus', 'Zware bieren', 'Lupulus', 4, 4),
  ('Zware bieren::Paix Dieu', 'Zware bieren', 'Paix Dieu', 4, 4),
  ('Zware bieren::Marthe Blond', 'Zware bieren', 'Marthe Blond', 4, 4),
  ('Zware bieren::Chouffe Lite', 'Zware bieren', 'Chouffe Lite', 4, 4),
  ('Zware bieren::Chouffe IPA', 'Zware bieren', 'Chouffe IPA', 4, 4),
  ('Alcoholvrij::Stella artois 0.0', 'Alcoholvrij', 'Stella artois 0.0', 4, 4),
  ('Alcoholvrij::Cristal 0.0', 'Alcoholvrij', 'Cristal 0.0', 4, 4),
  ('Alcoholvrij::Gentse strop', 'Alcoholvrij', 'Gentse strop', 4, 4),
  ('Alcoholvrij::Delirio', 'Alcoholvrij', 'Delirio', 4, 4),
  ('Alcoholvrij::liefmans 0.0', 'Alcoholvrij', 'liefmans 0.0', 4, 4),
  ('Alcoholvrij::Bellini 0.0', 'Alcoholvrij', 'Bellini 0.0', 4, 4),
  ('Alcoholvrij::Cava Alcoholvrij', 'Alcoholvrij', 'Cava Alcoholvrij', 4, 4),
  ('Mocktails::Mojito', 'Mocktails', 'Mojito', 4, 4),
  ('Mocktails::Moscow Mule', 'Mocktails', 'Moscow Mule', 4, 4),
  ('Mocktails::Planter''s Punch', 'Mocktails', 'Planter''s Punch', 4, 4),
  ('Bubbels::Bellini', 'Bubbels', 'Bellini', 4, 4),
  ('Bubbels::Champagne', 'Bubbels', 'Champagne', 4, 4),
  ('Bubbels::Champagne Rose', 'Bubbels', 'Champagne Rose', 4, 4),
  ('Wijn::Rose', 'Wijn', 'Rose', 4, 4),
  ('Wijn::Rood', 'Wijn', 'Rood', 4, 4)
on conflict (drink_key) do nothing;

create or replace function public.reserve_drink(p_drink_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_remaining integer;
  new_remaining integer;
  drink_category text;
  drink_label text;
begin
  select remaining_quantity, category, drink_name
    into current_remaining, drink_category, drink_label
    from public.drink_inventory
    where drink_key = p_drink_key
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'drink_not_found');
  end if;

  if current_remaining <= 0 then
    return jsonb_build_object('ok', false, 'error', 'unavailable', 'remaining', 0);
  end if;

  new_remaining := current_remaining - 1;
  update public.drink_inventory
    set remaining_quantity = new_remaining, updated_at = now()
    where drink_key = p_drink_key;

  insert into public.drink_reservations (drink_key) values (p_drink_key);

  return jsonb_build_object(
    'ok', true,
    'drinkKey', p_drink_key,
    'category', drink_category,
    'name', drink_label,
    'remaining', new_remaining
  );
end;
$$;

revoke all on function public.reserve_drink(text) from public, anon, authenticated;
grant execute on function public.reserve_drink(text) to service_role;
