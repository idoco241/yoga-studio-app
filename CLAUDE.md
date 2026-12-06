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

### Online payment — not built yet, do last
The payment provider is **iCount** (studio's Advanced account; decided 2026-12-04). MVP shape: pressing Buy opens the processor's hosted iframe page in a WebView, and the processor's IPN calls a Supabase Edge Function that updates the database. This is the last part of the app to be programmed — keep it as a placeholder and do not write provider-specific code before then.

The seam is already in place:
- `src/lib/checkout.ts` → `CHECKOUT_AVAILABLE = false` and `startCheckout(productId)` returns `{ available: false }`. While the flag is false the Passes tab shows the catalog as a **price list** with "how to get a pass" instructions and contact buttons, and **no Buy button** (a Buy button that can't buy is a store-review rejection). Flip the flag when the provider ships and the Buy buttons appear.
- `pass_orders` table + `fulfill_pass_order(order_id, provider_ref)` (service-role only, idempotent) is what the IPN function will call to grant the pass.

### iCount API reference

Docs: https://apiv3.icount.co.il/ (read 2026-12-04). The page is script-rendered; the raw data is at `https://apiv3.icount.co.il/api/v3.php/help/methods/<module>?format=json&no_auth=1&no_status=1` (module list: `/new_api_docs/index.json.php`).

- **Calls**: `POST` JSON to `https://api.icount.co.il/api/v3.php/<module>/<method>`.
- **Account**: Advanced plan. The **iCount Simulator** provides test card numbers (some approve, others return specific errors); test the whole purchase flow with it before going live.
- **The studio is an exempt dealer (עוסק פטור)** (confirmed 2026-12-06). It issues **receipts (קבלה)** only — no tax invoices, no VAT on its prices. Payment page 9 issues a `receipt`, and iCount emails it to the client itself.
- **Accountant reports live in the app**, not by email (decided 2026-12-06): Manage → Monthly Reports (`app/reports/index.tsx`, `reports` Edge Function) shows the month's income documents and expenses read live from iCount, and the owner downloads or shares each as an Excel file. `report_runs` (from 0016) is unused.
- **Token setup** (create it only when this step is built): a dedicated iCount user with only the permissions needed (payment pages, documents read), token with **no expiry and no refresh token** (`no_refresh`). A stateless Edge Function can't safely rotate refresh tokens, and the token is revocable at any time. Store it with `supabase secrets set ICOUNT_TOKEN=…` — never paste it into chat, code or git.
- **Auth**: use an API token (`Authorization: Bearer …`), created in iCount's API Tokens settings. It has the permissions of its user, so use a dedicated limited user. It goes **only** in Edge Function secrets — never in the app, `EXPO_PUBLIC_*` or git. (`sid` and `cid`/`user`/`pass` auth also exist; don't use them.)

**Hosted payment page** — fits the flow in `src/lib/checkout.ts`:
- `paypage/create` (once): makes the page and returns `paypage_id`. Options include `doctype` (document issued on payment), `require_tos` + `tos_link`, `page_lang`, `max_payments`.
- `paypage/generate_sale` (per purchase): `paypage_id`, `items` or `sum` + `description`, `client_name`, `email`, `x_order_id`, `success_url`, `failure_url`, `cancel_url`, `ipn_url`, `is_iframe`, `page_lang`. Returns `sale_url`, `sale_uniqid`, `sale_sid`. Currency defaults to ILS. **`sale_url` expires after 2 hours.**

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

**To confirm before building** (not answered by the docs): the IPN body format; retry schedule; how the Simulator is switched on for payment pages; that card clearing is connected on the account.

---

## App Store & Play Store readiness — keep in mind for every feature

The app will be submitted to the **Apple App Store** and **Google Play** soon. Anything Apple or Google requires of an app with user accounts and payments must be in the app. When building or changing any feature, check it against this list, and flag anything a store reviewer would reject.

**Accounts**
- **In-app account deletion** (Apple 5.1.1(v), Google Play) — ✅ built. Profile → My Profile → Delete Account (`app/account/delete.tsx`) calls `delete_my_account()`, which deletes the `auth.users` row; everything about the client cascades away. Any new table holding client data must `ON DELETE CASCADE` from `profiles` (or `SET NULL` for "who did it" columns) so deletion keeps working.
- **Web deletion URL for Google** — ✅ live at **https://rsyoga.expo.app/delete-account** (source: `public/delete-account.html`, bilingual). Put this URL in Play Console → Data safety → account deletion.
- **Public pages (EAS Hosting)**: everything in `public/` is deployed to https://rsyoga.expo.app with `npm run deploy:site`. Only `public/` is deployed — the web app itself is not published. Put the privacy policy and terms there too (`public/privacy.html`, `public/terms.html`) and redeploy.
- **Pending with Ronny**: the deletion page promises email requests are handled within 30 days with a confirmation email — confirm she is OK with that wording.
- **Email deletion requests**: the page promises deletion within 30 days plus a confirmation email. To process one, find the user in Supabase → Authentication → Users, then in the SQL editor run `select public._delete_client('<user id>');` (frees their upcoming spots, then deletes). Do not delete the user straight from the Auth dashboard — that skips the waitlist promotion.
- When online payment is built, check whether `pass_orders` must be kept for tax/accounting after a client is deleted (anonymise instead of cascade-deleting).
- Sign in with Apple is only required if we add a third-party social login (Google, Facebook…). Email + password alone does not need it.

**Privacy & legal**
- A **privacy policy**, reachable from inside the app (Profile) **and** as a public URL in both store listings.
- **Terms of use**, including the pass, refund and cancellation rules.
- Apple **App Privacy** labels and the Google Play **Data safety** form must match what we actually collect: email, name, push token, booking and purchase history.
- Permission prompts must have clear purpose strings. The photo-library text is set by the `expo-image-picker` plugin in `app.json` (`photosPermission`); camera and microphone are turned off there (`false`) because the app never uses them — re-enable with a purpose string if that changes. Notifications already prompt.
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
- No Edge Functions are deployed in the repo at the moment (the old post-lesson ones were removed)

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

| Table | Key columns |
|---|---|
| `profiles` | extends `auth.users`; `role` (`owner` \| `instructor` \| `client`), `display_name`, `preferred_language`, `push_token` |
| `classes` | `title`, `description`, `category` (a category preset's name, as text), `instructor_id`, `scheduled_at`, `duration_minutes`, `max_capacity`, `location` |
| `class_presets` | `kind` (`category` \| `title`), `name` (unique per kind), `sort_order`; anyone signed in reads, staff write |
| `bookings` | `class_id`, `client_id`, `status` (`confirmed` \| `waitlist` \| `cancelled`), `attended`, `pass_id` (pass that paid; null on waitlist) |
| `pass_products` | catalog: `name_he`, `name_en`, `kind` (`single` \| `punch` \| `unlimited`), `credits` (null = unlimited), `validity_days`, `price`, `active`, `sort_order` |
| `client_passes` | `client_id`, `product_id`, `kind`, `credits_total`, `credits_remaining` (null = unlimited), `expires_at`, `source` (`purchase` \| `staff_grant`), `granted_by`, `order_id` |
| `pass_orders` | online purchase attempts (unused until payment is built): `client_id`, `product_id`, `amount`, `status`, `provider`, `provider_ref`, `paid_at` |
| `credit_ledger` | audit trail: `client_id`, `pass_id`, `booking_id`, `delta`, `reason`, `note`, `created_by` |
| `studio_settings` | single row: `cancel_cutoff_hours` |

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
| `delete_my_account()` | clients only | Cancels upcoming bookings (promoting waitlists), then deletes the auth user; staff get `staff_account` |

Functions prefixed `_` (`_grant_pass`, `_usable_pass`, `_charge_pass`, `_refund_pass`, `_promote_waitlist`, `_delete_client`) are internal helpers with EXECUTE revoked from API roles.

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
- `react-native-webview` — kept for the future payment checkout
- `react-native-keyboard-controller` — `KeyboardProvider` + one `KeyboardToolbar` (Done button) in `app/_layout.tsx`. **Any screen with a text box must scroll with `KeyboardAwareScrollView`** (`bottomOffset={KEYBOARD_OFFSET}` from `src/lib/keyboard.ts`) so the field stays above the keyboard; `SubScreen` and `ClassForm` already do

**Planned:**
- Payment provider integration (see "Online payment" above) — last step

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

### Not done yet

- **Store-readiness items** (see "App Store & Play Store readiness"): privacy policy, terms of use, privacy labels / Data safety, demo account
- Studio WhatsApp group link, Instagram and Facebook: add to `src/config.ts` (`STUDIO_CONTACT`) when they exist
- Online payment via iCount (hosted payment page in WebView + IPN Edge Function). **Last step of the app.**
- In-app catalog / price editor for the owner (edit `pass_products` in the Supabase dashboard meanwhile; seeded prices are placeholders)
- Push to a client when promoted from the waitlist
- i18n polish — Hebrew translations audit, RTL check on all new screens, auto-detect device locale
