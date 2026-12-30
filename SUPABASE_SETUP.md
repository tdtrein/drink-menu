# Supabase setup: reservations and Telegram

The website now uses Supabase for shared stock and a Supabase Edge Function to send Telegram notifications. The Telegram bot token and database service-role key are server-only secrets; never put them in the website files or share them in chat.

## 1. Apply the database migration

In the Supabase project dashboard, open **SQL Editor**, create a new query, and run the complete contents of:

`supabase/migrations/202612050001_drink_reservations.sql`

This creates stock for each menu entry with an initial quantity of 4. To change the initial quantities, edit the corresponding `initial_quantity` and `remaining_quantity` values in that migration before running it. Existing rows are not overwritten on rerun.

## 2. Add function secrets

In **Project Settings → Edge Functions → Secrets** (or the Edge Functions secrets page), make sure these exact names exist:

- `TELEGRAM_BOT_TOKEN` — the replacement bot token
- `TELEGRAM_CHAT_ID` — your chat ID

The Supabase Edge Function runtime provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; the website must never receive the service-role key.

## 3. Deploy the Edge Function

Install the Supabase CLI, sign in, link the project `wvgwrehwgtvvmtxtaoll`, then deploy from the repository root:

```sh
supabase login
supabase link --project-ref wvgwrehwgtvvmtxtaoll
supabase functions deploy drink-reservation --no-verify-jwt
```

`supabase/config.toml` also sets `verify_jwt = false` because this guest-facing page does not have visitor accounts. The function itself only accepts inventory reads and reservations for keys present in the seeded database. A public guest-facing endpoint can still be abused, so consider adding rate limiting or a guest PIN before sharing the site widely.

## 4. Publish and test

Publish the `feature/drink-reservations` branch with the hosting setup used for this website. The frontend uses the project URL and publishable key in `supabase-config.js`; the publishable key is intended for browser use. Do not add a `service_role` key there.

Test that the menu loads availability, reserve the same drink from two different devices, and confirm the remaining count is shared. Reserve the final unit and check that another device sees **Niet beschikbaar**. Confirm that successful reservations send a Telegram message. If the reservation succeeds but Telegram is unavailable, stock remains reserved and the page displays a notification warning.

## Restocking

Apply `supabase/migrations/202612270001_admin_inventory_update.sql` in the Supabase SQL Editor to grant the Edge Function permission to update inventory. To enable the protected admin page:

- Create the admin account in **Authentication → Users** in the Supabase dashboard. Keep public sign-ups disabled.
- Set the Edge Function secret `ADMIN_EMAILS` to a comma-separated list of the exact email addresses allowed to manage stock.
- Deploy the updated `drink-reservation` Edge Function and visit `/admin.html`.

The page signs in with Supabase Auth and keeps its access token in memory only. Inventory reads and updates are authorized server-side against `ADMIN_EMAILS`; anonymous users can still read availability and reserve drinks, but cannot update stock. Saving a quantity sets both `initial_quantity` and `remaining_quantity` to that value.

## Adding drinks from the admin page

Apply `supabase/migrations/202612300001_drink_catalog_fields.sql` before deploying the updated Edge Function. It adds optional descriptions, ingredients, and image paths to inventory rows and allows the server-only function to insert drinks. Deploy with:

```sh
npx supabase@latest functions deploy drink-reservation --remote=wvgwrehwgtvvmtxtaoll --no-verify-jwt
```

The admin wizard can select existing files from `Images/` and create an existing or new category. A new menu item is saved to Supabase and appears on the public menu without editing `drinks.json`. To add a brand-new picture file, publish it with the website code and add it to `drink-images.json`.
