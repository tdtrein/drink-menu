# Add a name to drink reservations

This update asks each guest for a name before confirming a drink reservation. The name is stored in `public.drink_reservations.customer_name` and included in Telegram notifications.

## 1. Apply the database update

In the Supabase dashboard, open **SQL Editor**, create a query, paste the complete contents of:

`supabase/migrations/202612060001_reservation_customer_name.sql`

Run it against the same project used by the Edge Function. It adds the name column, updates the reservation RPC, and grants the service role the table permissions the function needs. Existing reservation records remain in place; their new `customer_name` value will be empty.

## 2. Deploy the updated Edge Function

From the repository folder on your computer, update to the latest `feature/drink-reservations` branch, then run:

```powershell
npx.cmd supabase@latest functions deploy drink-reservation --no-verify-jwt
```

## 3. Publish the updated website

Merge or publish the updated `feature/drink-reservations` branch using the same GitHub Pages setup that is currently serving the working site. The updated page asks for a name after the guest clicks **Kies dit drankje**. New reservations store the name and include it in the Telegram message.

Test with a new reservation and verify the `customer_name` column in `drink_reservations` and the Telegram notification. The name is required and limited to 100 characters.
