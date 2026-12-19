# HomeOps

[Open HomeOps](https://home-ops-ayushkr25.netlify.app) · React 19, TypeScript, Supabase and Netlify

HomeOps connects service requests, staff schedules, supply usage, invoices and collections for a home service business. Customers choose a service and time. An administrator confirms the assignment. The technician starts and completes the job. Completion records material usage and creates an invoice in one database transaction.

## Access

| Account | Workspace |
| --- | --- |
| Administrator | Manage bookings, workers, service materials, inventory, product sales, invoices, payment records, expenses, wallets, tasks, reports and business hours |
| Worker | See assigned visits, schedule, supplies and tasks. Start and finish assigned jobs and update task progress |
| Customer | Browse active services, request or cancel visits, review personal invoices and update contact details |

Registration creates a customer. Only an administrator can create a worker from **Operations → Workers**. The administrator supplies a unique initial password. Workers can replace it in the account menu. Suspending a worker blocks workspace access without deleting past work. Public registration never grants staff access.

**Payment records** track money received externally. The app does not charge a card or transfer funds.

## Development

Use Node 24 and npm. Copy `.env.example` to `.env` and fill in your Supabase URL and publishable key.

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build
```

The production frontend is the contents of `dist/`. Netlify applies the security headers and history fallback in `public/`. For a new Netlify project, set both Vite variables in the build environment and change the return URLs in `supabase/config.toml`.

## Backend setup for a new installation

1. Create a Supabase project. Apply the files in `supabase/migrations/` in order on an empty project. The catalog seed provides a single provider, six services, supplies, products and expense categories. The provider slug is the enrollment lookup key.
2. Configure Supabase Auth email confirmation and your own SMTP delivery, site URL and allowed redirect paths `/login` and `/reset`. Review `supabase config diff` before pushing configuration.
3. Store `GEMINI_API_KEY` as a Supabase Edge Function secret. An optional `GEMINI_MODEL` selects the preferred model. Never put an AI or privileged key in the client environment.
4. Deploy every entrypoint under `supabase/functions/` using the Supabase CLI. The handlers validate the bearer token with Supabase Auth, resolve current membership through the caller's policies and restrict the requested operation before performing privileged work. The gateway's legacy JWT verification is disabled for these functions.
5. Create and confirm the administrator's account using the normal signup form. In a trusted SQL console, replace the UUID below with the verified owner's Auth user ID before running the following transaction. Use a new account with no bookings.

```sql
begin;
do $$
declare owner_id uuid := 'REPLACE_WITH_VERIFIED_OWNER_UUID';
begin
  if not exists (select 1 from auth.users where id=owner_id and email_confirmed_at is not null)
    then raise exception 'Confirm the owner first'; end if;
  if exists (select from bookings where customer_id in
    (select c.id from customers c join profiles p on p.id=c.profile_id where p.user_id=owner_id))
    then raise exception 'Use a new owner account'; end if;
  delete from customers where profile_id in (select id from profiles where user_id=owner_id and role='customer');
  update profiles set role='business_admin' where user_id=owner_id and role='customer';
  update business_members set role='business_admin' where user_id=owner_id and role='customer';
  if not found then raise exception 'No new customer enrollment'; end if;
end $$;
commit;
```

6. Sign in again. Add at least one available worker. Check business hours in Settings and material quantities in Services. The SQL exercise in `supabase/verify_workflows.sql` uses a test workspace with an admin, worker, customer and stocked products. It rolls back its writes.

## Assistant and privacy

The chat UI discloses that the submitted question goes to Google Gemini. Avoid putting personal information in a question. The model categorizes the question and can offer navigation guidance. The Edge Function assembles the answer from up to 60 recent permitted records per module. Database records and prior messages stay in Supabase. Insights combine local counts and general model suggestions. Local summaries are labeled when the model cannot respond. The assistant is read-only and has per-account usage limits.

## Design

The sign-in page adapts the Astryx split layout around a commissioned-style illustration of a technician arriving for a visit. The dashboard puts the daily schedule first, followed by financial and stock totals. DM Sans and Newsreader are served locally. The design used [Unslop by Damir Sokolovsky](https://heydamir.design/unslop) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
