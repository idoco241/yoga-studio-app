# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**RSYoga** is a mobile-first yoga studio management app (Expo SDK 58, iOS/Android primary, Web secondary).

Core capabilities:
- Class scheduling and management
- Client registration and profile management
- Lesson booking with waitlist support
- Prepaid passes: clients hold a credit balance and spend it to book

---

## User Roles

| Role | Description | Key Permissions |
|---|---|---|
| **Owner (Admin)** | Studio owner | Full access to all scheduling and client data; the only role that can grant passes or change the pass catalog and prices |
| **Instructor** | Teacher (the owner adds/removes them) | Manage ALL lesson scheduling, view all clients, bookings and balances — cannot grant passes |
| **Client** | Studio member | Hold passes, book classes with their balance, view own schedule, manage own profile |

---

## Features

### Class Scheduling
Create, edit, and cancel classes; support for recurring schedules; assign instructor per class.
New classes default to the lesson name "Yoga", category "Group Yoga", 90 minutes and 10 spots; choosing a category with "private" in its name sets 60 minutes.
Each class has a **picture** (`classes.image_url`), shown on the class page and as the thumbnail in the Classes list. In the class form staff pick one of 3 bundled studio photos (`'preset:1..3'`, `assets/images/class-presets/`, Unsplash License — see `CREDITS.md` there) or a photo from the phone (`expo-image-picker`), which is uploaded on save to the public `class-images` storage bucket (staff-only upload, 5 MB). Helpers: `src/lib/classImages.ts`. Replaced uploads are not deleted from storage yet.
Manage list: tap a class to edit it (small pencil mark top-right), swipe it right for a red Delete button (needs the `GestureHandlerRootView` in `app/_layout.tsx`); the Edit page has a delete button top-right. Delete always goes through `cancel_class`. Classes that already started can't be edited or deleted — tapping one opens its participants. The lesson name and category are picked from editable presets (`class_presets`, edited by staff at `app/presets.tsx`, reached from "Edit lists" in the class form); a custom lesson name can also be typed.

### Client Management
Client profiles, pass balance, booking history. Manage → **Users & Passes** (`app/clients/`) lists the instructors on top and the clients below. The owner turns a client into an instructor from the client's page ("Make Instructor") and removes an instructor from the list (`owner_set_role`); an instructor with upcoming classes can't be removed until those classes are reassigned or cancelled. A promoted user sees the Manage tab after reopening the app.

### Booking / Registration
Clients book into classes; capacity limits; waitlist. **Attendance is not tracked** (removed at the studio's request); the roster is just a participants list. The old `bookings.attended` column and `mark_attendance()` function still exist in the database but nothing uses them.

### Passes & credits (prepaid)
Payment happens **before** booking, never after a lesson.

- Three kinds of pass, defined in `pass_products`: **single** lesson, **punch** card (X lessons), monthly **unlimited**. Each has its own `validity_days`, counted from the day it is granted.
- Passes are studio-wide: valid for any class regardless of who teaches it.
- **Booking** needs a pass that is still valid at the class start time. An unlimited pass is used first; otherwise the card that expires soonest loses one lesson.
- **Waitlist**: joining needs a usable pass but costs nothing. The lesson is charged when the client is promoted; a waitlister with no usable pass at that moment is skipped.
- **Cancelling** returns the lesson if done at least `studio_settings.cancel_cutoff_hours` (default 12) before the class starts; later cancellations forfeit it.
- **Staff cancelling a class** returns the lesson to every confirmed attendee (`cancel_class`).
- **Getting a pass**: for now the owner adds it from Manage → Clients (client paid outside the app). Every movement is recorded in `credit_ledger`.

### Online payment (iCount) — built, switched off until go-live
Built 2026-12-06/07 and tested end to end with the iCount Simulator. **`CHECKOUT_AVAILABLE` in `src/lib/checkout.ts` is still `false` on master**: the Passes tab shows the price list without Buy buttons. Flip it to `true` to go live (see "Not done yet").

Flow:
1. Buy → `startCheckout(productId)` → Edge Function **`create-checkout`**: checks payment page 9 still requires ID, first + last name and email (refuses with `payment_unavailable` otherwise), reads the price from `pass_products` (never from the app), creates a `pending` `pass_orders` row, links the user to an iCount client card (`client/create_or_update`, `custom_client_id` = profile id → `profiles.icount_client_id`), then `paypage/generate_sale` with `ipn_url = …/icount-ipn?order=<id>&s=<ipn_secret>`. Returns `saleUrl` + `prefill` (first/last name, email).
2. `app/checkout/[orderId].tsx` shows `saleUrl` in a WebView. Injected JS fills the client's name and email (empty fields only — iCount ignores the ones we send) and hides iCount's step bar. The client types their ID and card. The app's **X** is the only way out (no `cancel_url`, which would add a "חזרה" link that cancels on a stray tap).
3. iCount redirects to `https://rsyoga.expo.app/checkout/done.html?order=…&result=success|failure`; the WebView catches that URL and polls the order until `paid`.
4. iCount POSTs the IPN to **`icount-ipn`** (public, `verify_jwt` off): checks the per-order secret, `sum` and currency, confirms the receipt with `doc/info`, then calls `fulfill_pass_order` (idempotent) and stores doctype / docnum / `icount_doc_url` on the order. Pass History → Purchases shows a Receipt link.
5. iCount emails the receipt (קבלה) to the client itself.

### iCount API reference

Docs: https://apiv3.icount.co.il/ (read 2026-12-04). The page is script-rendered; the raw data is at `https://apiv3.icount.co.il/api/v3.php/help/methods/<module>?format=json&no_auth=1&no_status=1` (module list: `/new_api_docs/index.json.php`).

- **Calls**: `POST` JSON to `https://api.icount.co.il/api/v3.php/<module>/<method>`.
- **Account**: Advanced plan. The **iCount Simulator** provides test card numbers (some approve, others return specific errors); test the whole purchase flow with it before going live.
- **The studio is an exempt dealer (עוסק פטור)** (confirmed 2026-12-06). It issues **receipts (קבלה)** only — no tax invoices, no VAT on its prices. Payment page 9 issues a `receipt`, and iCount emails it to the client itself.
- **Accountant reports live in the app**, not by email (decided 2026-12-06): Manage → Monthly Reports (`app/reports/index.tsx`, `reports` Edge Function) shows the month's income documents and expenses read live from iCount, and the owner downloads or shares each as an Excel file. `report_runs` (from 0016) is unused.
- **Token**: stored as the Supabase secret `ICOUNT_TOKEN` (set by the user; never paste it into chat, code or git). Other secrets: `ICOUNT_PAYPAGE_ID=9`; optional `PUBLIC_SITE_URL` (default `https://rsyoga.expo.app`). The current token belongs to a full-permission user — before go-live, replace it with a token of a dedicated iCount user limited to payment pages, documents, clients, suppliers and expenses, with **no expiry and no refresh token**.
- **Auth**: use an API token (`Authorization: Bearer …`), created in iCount's API Tokens settings. It has the permissions of its user, so use a dedicated limited user. It goes **only** in Edge Function secrets — never in the app, `EXPO_PUBLIC_*` or git. (`sid` and `cid`/`user`/`pass` auth also exist; don't use them.)

**Hosted payment page** — fits the flow in `src/lib/checkout.ts`:
- `paypage/create` (once): makes the page and returns `paypage_id`. Options include `doctype` (document issued on payment), `require_tos` + `tos_link`, `page_lang`, `max_payments`.
- `paypage/generate_sale` (per purchase): `paypage_id`, `items` or `sum` + `description`, `client_name`, `email`, `x_order_id`, `success_url`, `failure_url`, `cancel_url`, `ipn_url`, `is_iframe`, `page_lang`. Returns `sale_url`, `sale_uniqid`, `sale_sid`. Currency defaults to ILS. **`sale_url` expires after 2 hours.** `first_name` / `last_name` / `email` are **not** prefilled on the page (checked 2026-12-07) — the app fills them in the WebView.
- **Our page is 9** ("עמוד תשלום יוגה דינאמי", Hebrew, issues `receipt`). Since 2026-12-07 it has `require_id`, `require_fname_lname` and `require_email` on; `create-checkout` refuses to sell if any is switched off. Its own item ("שיעור", ₪70) is never shown — every sale sends its own item.
- **Careful with `paypage/update`**: `items` and `currency_id` are required, and it rewrites the page's items (new ids, item `tax_exempt` set). Read `paypage/info` first and send only what must change.

**IPN** (server-to-server POST to `ipn_url` after a successful charge):
- Fields include `cp` (page id), `sum`, `currency_code`, `confirmation_code`, `doctype`, `docnum`, `customer_id`, `customer_email`, `items_info`, `payment_date` (keeps the original date on retries).
- **`x_order_id` is not among the documented IPN fields** — put our `pass_orders.id` in the `ipn_url` query string.
- **No signature or HMAC is documented**, so treat the IPN as untrusted: require an unguessable per-order secret in `ipn_url`, check `sum` and `currency_code` against the order, and confirm the document with `doc/info` (`doctype` + `docnum`) before calling `fulfill_pass_order`.
- Retries happen, so handling must stay idempotent (`fulfill_pass_order` already is).

**Other modules**
- `doc/*` (invoices and receipts: create, info, search, cancel, email, get URL) and `client/*`.
- `hk/*` is recurring billing — not part of the MVP (passes are one-off purchases).
- `webhook/*` registers account-wide webhooks; the per-sale `ipn_url` is enough for us.
- `cc/*` and `cc_storage/*` take raw card data — **don't use them**; card details stay on iCount's hosted page.

**Expenses and suppliers** (used by the `expenses` / `instructor-pay` / `reports` functions)
- `expense/create` requires `supplier_id`, `expense_type_id`, `expense_doctype`, `expense_docnum`, `expense_sum` — the app marks these with a red * and won't submit without them; the server checks them too.
- **Receipt scanning uses `ocr/send_ocr_data` (upload → `file_id`) + `ocr/get_ocr_data`**, which only read the file. **Never use `expense/scan`** — it creates a final expense straight away (a test expense was recorded that way by mistake on 2026-12-07). On Save, `expense/create` with `file_id` attaches the scanned file.
- `supplier/get_list|add|update|delete`, `expense_type/get_list|add|update|delete` (add/update need `deductable_expense` + `deductable_vat`; new types copy the account's most common setting). iCount refuses to delete a supplier or type that has expenses.
- Searches with no results come back as an **error** (`no_results`) — `listOrEmpty()` in `_shared/expenses.ts` turns that into an empty list.
- Issued documents can't be deleted, only cancelled (`doc/cancel` creates a cancelling document).

**Confirmed in testing (2026-12-06/07)**: card clearing works on page 9 with the Simulator cards; the IPN arrives once per successful payment and our checks pass; iCount emails the receipt itself. A foreign test card (`4111…`) doesn't need an ID; Israeli cards do — the page now asks for the ID in every case.

---

## App Store & Play Store readiness — keep in mind for every feature

The app will be submitted to the **Apple App Store** and **Google Play** soon. Anything Apple or Google requires of an app with user accounts and payments must be in the app. When building or changing any feature, check it against this list, and flag anything a store reviewer would reject.

**Accounts**
- **In-app account deletion** (Apple 5.1.1(v), Google Play) — ✅ built. Profile → My Profile → Delete Account (`app/account/delete.tsx`) calls `delete_my_account()`, which deletes the `auth.users` row; everything about the client cascades away. Any new table holding client data must `ON DELETE CASCADE` from `profiles` (or `SET NULL` for "who did it" columns) so deletion keeps working.
- **Web deletion URL for Google** — ✅ live at **https://rsyoga.expo.app/delete-account** (source: `public/delete-account.html`, bilingual). Put this URL in Play Console → Data safety → account deletion.
- **Public pages (EAS Hosting)**: everything in `public/` is deployed to https://rsyoga.expo.app with `npm run deploy:site`. Only `public/` is deployed — the web app itself is not published. Put the privacy policy and terms there too (`public/privacy.html`, `public/terms.html`) and redeploy.
- **Pending with Ronny**: the deletion page promises email requests are handled within 30 days with a confirmation email — confirm she is OK with that wording.
- **Email deletion requests**: the page promises deletion within 30 days plus a confirmation email. To process one, find the user in Supabase → Authentication → Users, then in the SQL editor run `select public._delete_client('<user id>');` (frees their upcoming spots, then deletes). Do not delete the user straight from the Auth dashboard — that skips the waitlist promotion.
- `pass_orders` outlive a deleted client (0016: `client_id` → `ON DELETE SET NULL`), since the receipt in iCount is a tax record. The iCount client card is never deleted.
- Sign in with Apple is only required if we add a third-party social login (Google, Facebook…). Email + password alone does not need it.

**Privacy & legal**
- A **privacy policy**, reachable from inside the app (Profile) **and** as a public URL in both store listings.
- **Terms of use**, including the pass, refund and cancellation rules.
- Apple **App Privacy** labels and the Google Play **Data safety** form must match what we actually collect: email, name, push token, booking and purchase history.
- Permission prompts must have clear purpose strings. The `expo-image-picker` plugin in `app.json` sets the photo-library text (`photosPermission`: class pictures and expense receipts) and the camera text (`cameraPermission`: the owner photographs expense receipts); the microphone is off (`false`) because the app never records. Notifications already prompt.
- `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` is already set in `app.json`.

**Payments**
- Passes pay for **in-person classes**. That counts as a physical service consumed outside the app, so Apple (3.1.3(e)) and Google allow an external payment provider instead of In-App Purchase / Play Billing. Keep it that way: never sell digital content (videos, online classes) through the external provider. If online classes are ever added, they need IAP / Play Billing.
- Prices, what each pass includes, validity and the refund/cancellation policy must be shown clearly **before** purchase.
- Purchase history and receipts should be visible to the user (Profile → Pass History).

**Review & quality**
- No placeholder screens, dead buttons or "coming soon" features that look broken (Apple 2.1). The "pay at the studio" notice is acceptable as long as it reads as intentional.
- A working **support contact** in the app (Help & Support) and a support URL in the listings.
- A **demo client account** with an active pass, provided to the reviewers in App Store Connect / Play Console.
- Store assets: icon, screenshots (Hebrew + English), description, age rating questionnaire.

---

## Backend Architecture

**Supabase** is the only backend:
- Authentication with row-level security (RLS) enforced per role
- All application data (classes, bookings, passes, profiles)
- All booking and credit logic lives in `SECURITY DEFINER` Postgres functions; clients have no direct write access to `bookings`, `client_passes`, `pass_orders` or `credit_ledger`
- **Edge Functions** (`supabase/functions/`, Deno; shared code in `_shared/`: `icount.ts` API client, `auth.ts` caller + role from the JWT, `expenses.ts` expense/supplier/OCR helpers). Deploy every function that imports a changed `_shared` file — each one bundles its own copy.

| Function | Who | What |
|---|---|---|
| `create-checkout` | signed-in user | Starts a pass purchase on iCount page 9 (see "Online payment") |
| `icount-ipn` | iCount (no JWT) | Verifies the payment notice and grants the pass |
| `expenses` | owner | `options` (types, doctypes, all suppliers), `list`, `scan` (OCR only), `create`, `supplier_add/rename/delete`, `type_add/rename/delete` |
| `instructor-pay` | owner | `link` (instructor → iCount supplier card), `record` (month's payment as an iCount expense + `instructor_payouts` row) |
| `reports` | owner | `month` (income docs + expenses), `file` (.xlsx, base64), `preview` (HTML table) |

- Secrets: `ICOUNT_TOKEN`, `ICOUNT_PAYPAGE_ID` (see "iCount API reference"). A leftover `icount-check` function (temporary diagnostics, switched off) should be deleted in the dashboard.

---

## Supabase Schema

Live on the remote project (`upesszjbmbhaflwanygq`). Applied via migrations:

| Migration | What it does |
|---|---|
| `0001_initial_schema.sql` | Enums, `role_grants`, `profiles`, `classes`, `bookings`, (old) `payments` + `handle_new_user` trigger |
| `0002_rls_policies.sql` | RLS enabled + `current_user_role()` helper + per-role policies on all tables |
| `0003_seed_owner_and_instructor.sql` | Pre-seeds `idocohen241@gmail.com` (owner) + `shai12697@gmail.com` (instructor) in `role_grants` |
| `0004_security_hardening.sql` | Fixes `search_path` on both DB functions; revokes EXECUTE from PUBLIC |
| `0004_seed_sample_classes.sql` | Adds `category` column to `classes`; seeds 11 dev classes spread over next 7 days |
| `0005_booking_functions.sql` | `get_classes_for_date`, `get_class_by_id`, first versions of `book_class` / `cancel_booking` |
| `0006_fix_current_user_role_grant.sql` | Grant fix for `current_user_role()` |
| `0007_staff_functions.sql` | `get_managed_classes`, `get_class_roster`, `mark_attendance` |
| `0008_payments_push.sql` | `profiles.push_token` (still used) + post-lesson payment objects (dropped in 0009) |
| `0009_passes_credits.sql` | Drops `payments` and the post-lesson flow; adds passes, orders, ledger, settings; rewrites `book_class` / `cancel_booking`; removes client direct writes on `bookings` |
| `0010_profiles_column_grants.sql` | API users can only update `display_name`, `preferred_language`, `push_token` on `profiles` (previously a client could set their own `role`) |
| `0011_account_deletion.sql` | `delete_my_account()` + `_delete_client()`; `credit_ledger.created_by` / `client_passes.granted_by` → `ON DELETE SET NULL` |
| `0012_capacity_change.sql` | Trigger on `classes.max_capacity`: refuses going below confirmed bookings (`capacity_below_confirmed`), promotes the waitlist when raised |
| `0013_class_presets.sql` | `class_presets` table (staff-editable categories + lesson names); drops the fixed category check; old categories mapped to Group Lesson / Special; renaming a category preset renames it on its classes |
| `0014_group_yoga_and_roles.sql` | Renames category "Group Lesson" → "Group Yoga" (new default); `owner_set_role()` |
| `0015_class_images.sql` | `classes.image_url` (default `'preset:1'`), returned by `get_classes_for_date` / `get_class_by_id`; public `class-images` bucket, staff-only upload/delete |
| `0016_icount.sql` | `profiles.icount_client_id` / `icount_supplier_id`; `pass_orders` + `ipn_secret`, `sale_url`, `icount_doctype/docnum/doc_url`, `failure_reason`, `client_id` → SET NULL, clients read own orders (never `ipn_secret`); `fulfill_pass_order` rewritten; `report_runs` (unused) |
| `0017_instructor_pay.sql` | `bookings.cancelled_at` + `forfeited` (set by `cancel_booking`, back-filled from the ledger); `instructor_rates`, `instructor_payouts`; billable-participant counting |

| Table | Key columns |
|---|---|
| `profiles` | extends `auth.users`; `role` (`owner` \| `instructor` \| `client`), `display_name`, `preferred_language`, `push_token` |
| `classes` | `title`, `description`, `category` (a category preset's name, as text), `instructor_id`, `scheduled_at`, `duration_minutes`, `max_capacity`, `location` |
| `class_presets` | `kind` (`category` \| `title`), `name` (unique per kind), `sort_order`; anyone signed in reads, staff write |
| `bookings` | `class_id`, `client_id`, `status` (`confirmed` \| `waitlist` \| `cancelled`), `attended`, `pass_id` (pass that paid; null on waitlist) |
| `pass_products` | catalog: `name_he`, `name_en`, `kind` (`single` \| `punch` \| `unlimited`), `credits` (null = unlimited), `validity_days`, `price`, `active`, `sort_order` |
| `client_passes` | `client_id`, `product_id`, `kind`, `credits_total`, `credits_remaining` (null = unlimited), `expires_at`, `source` (`purchase` \| `staff_grant`), `granted_by`, `order_id` |
| `pass_orders` | online purchases: `client_id` (null after account deletion), `product_id`, `amount`, `status` (`pending` \| `paid` \| `failed`), `provider`, `provider_ref`, `paid_at`, `ipn_secret` (never readable by clients), `sale_url`, `icount_doctype`, `icount_docnum`, `icount_doc_url` |
| `credit_ledger` | audit trail: `client_id`, `pass_id`, `booking_id`, `delta`, `reason`, `note`, `created_by` |
| `studio_settings` | single row: `cancel_cutoff_hours` |
| `instructor_rates` | `lesson_kind` (`group` \| `private`), `amount` per billable participant, `effective_from` (past months keep their rate), `instructor_id` (null = studio-wide; a row overrides it for one instructor). Staff read, owner writes |
| `instructor_payouts` | one per instructor per month: counts, `amount_due`, `amount_paid`, instructor's document type/number, `icount_expense_id`. Owner reads all, an instructor their own; written by `instructor-pay` |
| `report_runs` | from the dropped monthly-email plan; unused |

`profiles` also has `icount_client_id` (set on first purchase) and `icount_supplier_id` (instructors), written only by Edge Functions. `bookings` also has `cancelled_at` and `forfeited`.

| Function | Who | What |
|---|---|---|
| `book_class(class_id)` | any signed-in user | Locks the class, needs a usable pass (`no_credits` otherwise), confirms + charges or waitlists free |
| `cancel_booking(booking_id)` | booking owner | Returns `refunded` / `forfeited` / `none`, then promotes from the waitlist |
| `cancel_class(class_id)` | staff | Refunds confirmed attendees, deletes the class — always use this instead of deleting the row |
| `owner_grant_pass(client_id, product_id)` | owner only | Adds a pass to a client |
| `get_my_balance()` | any signed-in user | `credits`, `unlimited_until`, `next_expiry`, `cancel_cutoff_hours` |
| `get_clients_overview()` | staff | Every client with their balance |
| `fulfill_pass_order(order_id, provider_ref)` | service role | Marks an order paid and grants the pass (for the future IPN function) |
| `owner_set_role(user_id, role)` | owner only | Client ↔ instructor. Not for owners or yourself; refuses `has_upcoming_classes` (DETAIL = count) when removing an instructor who still teaches |
| `get_instructor_month(month)` | staff | Per instructor: group / private billable counts, amount due, paid amount + date. Owner sees all, an instructor only themselves |
| `get_instructor_month_classes(month, instructor)` | owner, or that instructor | The month's started classes with billable count, rate and amount |
| `delete_my_account()` | clients only | Cancels upcoming bookings (promoting waitlists), then deletes the auth user; staff get `staff_account` |

Functions prefixed `_` (`_grant_pass`, `_usable_pass`, `_charge_pass`, `_refund_pass`, `_promote_waitlist`, `_delete_client`, `_instructor_rate`, `_instructor_month_classes`, `_instructor_month`) are internal helpers with EXECUTE revoked from API roles.

Role assignment: new sign-ups default to `client`. Pre-seeded roles are stored in `public.role_grants (email, role)` and applied automatically by the `handle_new_user` trigger on first sign-up.

---

## Internationalization

- **Bilingual: Hebrew + English**
- Hebrew is RTL — all UI components must support RTL layout switching
- User's preferred language is stored in `profiles.preferred_language`
- Use `expo-localization` + a translations file (e.g., `i18n-js` or `i18next`)

---

## Git Workflow

### Rules
- **Never commit or push directly to `master`.**
- Every section of work gets its own branch.
- Commit incrementally as work progresses — don't batch everything into one commit.
- Keep commit messages short (one subject line).
- Only merge to `master` after explicit user approval.
- Only push to `origin/master` after the user confirms the merge.

### Branch lifecycle

```bash
# 1. Start work on a new section
git checkout master
git pull origin master                  # sync before branching
git checkout -b feature/<section-name>

# 2. Develop — commit as you go
git add <files>
git commit -m "feat: <short description>"

# 3. User reviews → approves merge
git checkout master
git pull origin master                  # catch any remote changes first
git merge --no-ff feature/<section-name>

# 4. Push to origin only after user confirms
git push origin master

# 5. Clean up the feature branch
git branch -d feature/<section-name>
git push origin --delete feature/<section-name>
```

### Branch naming
| Prefix | Use |
|---|---|
| `feature/` | New functionality |
| `fix/` | Bug fixes |
| `docs/` | Documentation-only changes |
| `chore/` | Dependency updates, config, tooling |

### What not to do
- Do not `git push --force` to `master` or `origin/master` under any circumstances.
- Do not amend commits that have already been pushed to origin.
- Do not skip hooks (`--no-verify`).

---

## Commands

```bash
npx expo start          # Start dev server (choose platform interactively)
npm run android         # Launch Android emulator
npm run ios             # Launch iOS simulator
npm run web             # Launch web version
npm run lint            # Run ESLint
npm run deploy:site     # Deploy public/ (deletion page, legal pages) to https://rsyoga.expo.app
npm run reset-project   # Reset app/ to blank slate (moves current code to app-example/)
```

---

## Architecture

This is an **Expo SDK 58** cross-platform app. **Mobile (iOS/Android) is the priority target**; web is secondary.

### Two separate entry points

**Native (iOS/Android):** `app/_layout.tsx` → Stack (with `LocaleContext.Provider`) → `app/(tabs)/_layout.tsx` → 4-tab navigator (5 tabs for staff) → screens in `app/(tabs)/`.  
Add new screens as `app/(tabs)/<name>.tsx`; add new top-level flows as `app/<name>.tsx`.

**Web:** `index.html` → `src/main.tsx` → React DOM (`src/app/App.tsx`)  
Standalone React DOM entry, separate from the Expo Router native flow. Currently renders a placeholder — build out when web becomes a priority.

### Key config

- `app.json` — Expo config: platforms, icons, splash screen, enabled experiments
- `tsconfig.json` — Strict TypeScript; path alias `@/*` maps to repo root
- React Compiler and typed routes are experimentally enabled (`app.json` → `experiments`)
- New Architecture is enabled (`newArchEnabled: true`)

### Notable dependencies

**Current:**
- `expo-router` — file-based routing for native
- `react-native-reanimated` + `react-native-gesture-handler` — animations and gestures
- `@expo/vector-icons` — Ionicons used throughout the UI
- `expo-image` — SVG logo and botanical rendering
- `expo-font` + `@expo-google-fonts/*` — Cormorant Garamond, Inter, Heebo, Frank Ruhl Libre
- `react-native-web` — renders RN components on web (web output mode: `static`)

**Installed (not in original list):**
- `@supabase/supabase-js` — Supabase client
- `@react-native-async-storage/async-storage` v2.2.0 — session persistence (v3 is incompatible with Expo Go)
- `@react-native-community/datetimepicker` — date/time picker used in create-class form

- `expo-notifications` — push token is registered on login (`src/lib/auth.tsx`); no notifications are sent yet
- `react-native-webview` — iCount payment page (`app/checkout/[orderId].tsx`) and the report preview (`app/reports/preview.tsx`)
- `expo-document-picker` — PDF receipts; `expo-file-system` — reads picked files natively (`File.base64()`) and writes report files; `expo-sharing` — shares the Excel reports
- `expo-image-picker` — class pictures and receipt photos. Don't ask it for `base64` (it freezes the camera screen on full-size photos); read the file afterwards, and wait for an `Alert` menu to close before launching it (`chooseReceipt` in `src/components/ReceiptAttachment.tsx`)
- `react-native-keyboard-controller` — `KeyboardProvider` + one `KeyboardToolbar` (Done button) in `app/_layout.tsx`. **Any screen with a text box must scroll with `KeyboardAwareScrollView`** (`bottomOffset={KEYBOARD_OFFSET}` from `src/lib/keyboard.ts`) so the field stays above the keyboard; `SubScreen` and `ClassForm` already do


---

## Build Progress

### Completed

| Step | Branch | Status |
|---|---|---|
| 1 — Supabase foundation | `feature/supabase-setup` | Merged to master |
| 2 — Schema + RLS | `feature/supabase-schema` | Merged to master |
| 3 — Auth flow | `feature/auth` | Merged to master |
| 4 — Wire Classes screen | `feature/classes-live` | Merged to master |
| 5 — Booking flow | `feature/bookings` | Merged to master |
| 6 — Instructor & owner views | `feature/staff-views` | Merged to master |
| 7 — Post-lesson payment flow | `feature/payments` | Merged, then **removed** by Step 8 |
| 8 — Prepaid passes & credits | `feature/passes-credits` | Merged to master |
| 9 — Expo SDK 54 → 58 upgrade | `chore/expo-sdk-58` | Merged to master |
| 10 — iCount: payments, expenses, instructor pay, reports | `feature/icount-*`, `feature/expense*`, `feature/instructor-pay`, `feature/monthly-reports`, `feature/supplier-*`, `feature/checkout-id` … | Merged to master 2026-12-07 |

**Step 3 details:** Login (`app/(auth)/login.tsx`) + signup (`app/(auth)/signup.tsx`) screens; `AuthProvider` in `src/lib/auth.tsx`; session-aware redirect in `app/index.tsx`; splash waits for both fonts + auth (`RootLayoutInner` pattern in `app/_layout.tsx`); profile tab wired to real auth data with sign-out.

**Step 4 details (in progress):** `src/hooks/useClasses.ts` queries Supabase by date + category; `app/(tabs)/classes.tsx` rewritten with dynamic 7-day date strip (from today), live data, loading + empty states; mocked `todayClasses`/`tomorrowClasses` removed from `src/data.ts`; hardcoded `weekDates`/`weekSelectedIdx`/`today`/`tomorrow` removed from `src/i18n.ts`. Signup count deferred to Step 5 (requires booking flow for correct RLS-aware count).

### Known gotchas discovered during build

- **Expo Router picks `src/app/` over `app/` if both exist.** Do not create any files under `src/app/`. The web entry is `src/main.tsx` only.
- **AsyncStorage v3 crashes in Expo Go** — always install via `npx expo install @react-native-async-storage/async-storage` to get v2.x.
- **Typed routes**: `expo-env.d.ts` is generated by `expo start`, not at install time. Use `as any` casts on `href` props until then.
- **Network issues in Expo Go**: use `npx expo start --tunnel` (requires `npx expo install @expo/ngrok`).

### Completed — Step 5: Booking flow (`feature/bookings`)

- `app/class/[id].tsx` — class detail + Book/Cancel button
- `src/hooks/useMyBookings.ts` + `app/(tabs)/bookings.tsx` — live bookings list
- Atomic `book_class` + `cancel_booking` Postgres functions (capacity check, waitlist promotion)
- Locale switching removed; all dates in Hebrew (`he-IL`), all times 24 h; scrollable RTL date strip

### Completed — Step 6: Instructor & owner views (`feature/staff-views`)

- Conditional **Manage** tab — visible to `owner` and `instructor` only (`href: null` for clients)
- `app/(tabs)/manage.tsx` — full 14-day class list; instructor colour badges; instructor filter bar; cancel-class action
- `app/roster/[classId].tsx` — participant list (attendance checkboxes later removed)
- `app/class/new.tsx` + `app/class/edit/[id].tsx` — thin wrappers around the shared `src/components/ClassForm.tsx`
- `supabase/migrations/0007_staff_functions.sql` — `get_managed_classes`, `get_class_roster`, `mark_attendance`
- Both owner and instructor can see all classes, create classes, and view/mark rosters

### Completed — Step 8: Prepaid passes & credits (`feature/passes-credits`)

Replaced the post-lesson payment flow (Step 7: lesson-end push, payment-review screen, per-booking payment link) with prepaid passes.

- `supabase/migrations/0009_passes_credits.sql` — schema + all credit logic (see Supabase Schema)
- `src/hooks/useBalance.ts` — `useBalance()` plus `balanceLabel`, `hasActivePass`, `isRefundable` helpers
- `src/hooks/usePasses.ts` — `usePassProducts`, `useClientPasses`, `useLedger`
- `src/components/BalanceCard.tsx` (Home + Profile, clients only), `src/components/PassRow.tsx`
- `app/(tabs)/passes.tsx` — Passes tab (clients only): my passes + catalog; Buy goes through the `startCheckout` placeholder
- `app/class/[id].tsx` — shows what booking costs, "Buy a Pass" when there is no usable pass, cancel confirm states whether the lesson is returned
- `app/clients/index.tsx` + `app/clients/[id].tsx` — staff client list with balances; owner-only "Add Pass"; ledger history
- `app/(tabs)/manage.tsx` — "Clients & Passes" row opens Clients; cancelling a class calls `cancel_class`

### Completed — Step 10: iCount (Dec 2026)

- **Payments**: see "Online payment (iCount)". Switched off on master until go-live.
- **Expenses** (owner; Manage → Expenses, `app/expenses/`): the month's expenses read live from iCount (including ones entered there). One **New Expense** button; in the form, **Scan Receipt** (camera, gallery or PDF) fills the fields from iCount's OCR, the owner reviews them, and only **Save** creates the expense. Required fields are marked and checked. "Edit lists" opens **Suppliers** (`suppliers.tsx`) and **Expense Types** (`types.tsx`), both edited directly in iCount. The supplier box is a searchable dropdown with "Add new supplier" (name, ID/business number with check digit, email).
- **Instructor pay** (`app/instructors/`): billable participant = confirmed booking, or cancelled after the no-refund cutoff, in a class that already started; private if the category contains "private". Owner sets group / private rates and records each month's payment (with a Scan Receipt option) as an iCount expense under the instructor's supplier card; instructors see their own counts ("My Lessons Count"). The owner's own classes are counted but not paid.
- **Monthly Reports** (owner; `app/reports/`): Income | Expenses tabs for any month, read live from iCount; **View** shows the spreadsheet in the app, **Share** creates an Excel file (Hebrew, RTL, total row). Cancelled receipts and their cancellations net to zero.

### Not done yet

- **Going live with payments**: run the declined-card Simulator test (`4580000000000000` → no pass, order not paid); switch iCount from the Simulator to real clearing; replace the token with a limited one (see "iCount API reference"); publish `public/terms.html` and turn on `require_tos` + `tos_link` on page 9; then set `CHECKOUT_AVAILABLE = true`.
- A test expense created by the old `expense/scan` on 2026-12-07 is still in iCount — delete it there.
- **Store-readiness items** (see "App Store & Play Store readiness"): privacy policy, terms of use, privacy labels / Data safety, demo account
- Studio WhatsApp group link, Instagram and Facebook: add to `src/config.ts` (`STUDIO_CONTACT`) when they exist
- Delete replaced class pictures and unused OCR uploads (both stay in storage today)
- In-app catalog / price editor for the owner (edit `pass_products` in the Supabase dashboard meanwhile; seeded prices are placeholders)
- Push to a client when promoted from the waitlist
- i18n polish — Hebrew translations audit, RTL check on all new screens, auto-detect device locale
