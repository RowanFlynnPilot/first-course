-- First Course: what a dish costs the cook to order.
--
-- The app compares cooking with ordering at an estimated menu price per
-- recipe (app/src/curriculum). order_prices keeps the menu price of one
-- serving where the cook corrected it, as price_overrides does for a
-- package at the store. The kept total stays derived: it reads whatever
-- prices stand today, past cooks included.
--
-- recipe_id is a typed id in app/src/curriculum with no foreign key, like
-- every other recipe id here. The limits are 00008's: an id in the
-- curriculum's shape, and a price above zero and at most $1,000. An upsert
-- sets every column it was sent, so correcting a price twice needs update on
-- recipe_id as well as menu_price_cents (as in 00008).
--
-- A new table, so nothing an installed app reads or writes changes.

create table public.order_prices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id text not null constraint order_prices_recipe_id_format check (recipe_id ~ '^[a-z0-9-]{1,64}$'),
  menu_price_cents integer not null
    constraint order_prices_menu_price_cents_range check (menu_price_cents > 0 and menu_price_cents <= 100000),
  primary key (user_id, recipe_id)
);

alter table public.order_prices enable row level security;

grant select, insert, delete on public.order_prices to authenticated;
grant update (recipe_id, menu_price_cents) on public.order_prices to authenticated;

create policy "Cooks read their own order prices"
  on public.order_prices for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Cooks add their own order prices"
  on public.order_prices for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Cooks correct their own order prices"
  on public.order_prices for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Cooks reset their own order prices"
  on public.order_prices for delete
  to authenticated
  using ((select auth.uid()) = user_id);
