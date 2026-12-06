alter table public.drink_reservations
  add column if not exists customer_name text;

-- Remove the old nameless RPC so all new reservations provide a name.
drop function if exists public.reserve_drink(text);

create or replace function public.reserve_drink(p_drink_key text, p_customer_name text)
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
  normalized_customer_name text := nullif(btrim(p_customer_name), '');
begin
  if normalized_customer_name is null or char_length(normalized_customer_name) > 100 then
    return jsonb_build_object('ok', false, 'error', 'invalid_customer_name');
  end if;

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

  insert into public.drink_reservations (drink_key, customer_name)
    values (p_drink_key, normalized_customer_name);

  return jsonb_build_object(
    'ok', true,
    'drinkKey', p_drink_key,
    'category', drink_category,
    'name', drink_label,
    'customer_name', normalized_customer_name,
    'remaining', new_remaining
  );
end;
$$;

-- Keep the Edge Function's service-role access explicit and reproducible.
grant usage on schema public to service_role;
grant select on public.drink_inventory to service_role;
grant select, insert, update on public.drink_reservations to service_role;
revoke all on function public.reserve_drink(text, text) from public, anon, authenticated;
grant execute on function public.reserve_drink(text, text) to service_role;
