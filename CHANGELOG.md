# Changelog

All notable changes to this project are documented here. Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Added

- **Dashboard for daily use:** Record Sales and Record Expenses sit at the top, with today's sales, expenses, and net underneath. Monthly performance is a zero-baseline Revenue / Expenses chart with each month's profit labelled (losses stay negative and red). A B2B vs B2C card shows totals and share; historical `B2B2C` or blank types appear as Other / legacy only when those rows exist.
- **Settings corner:** Settings, Products, Export backup, and Restore live in a small Settings menu. The main menu is Dashboard, Sales, Expenses, Customers, Events, Inventory, Help.

### Changed

- **Sale type:** New sales default to B2C. The form offers B2C and B2B. Editing a historical `B2B2C` sale keeps that type unless the user changes it. No database constraint change.
- **Vendors screens removed from the app.** The `vendors` table and `expenses.vendor_id` stay in the database. Expense save still writes `vendor_name` and keeps an existing `vendor_id` when the paid-to name is unchanged. Backup and restore still read the vendors sheet when the table is present, and they do not fail the rest of the file if that query errors.

### Added

- **Events (`/events`):** An event is a `sale_tags` row (`is_event`, `event_date`, `venue`, `notes`). The event **name is the tag label**. Adding an event reuses a case-insensitive existing tag and does not change `businesses.default_sale_tag_id`. Items sold call `save_sale` / `update_sale` / `archive_sale` with that tag. Costs are normal expenses with `expense_tag_id` set to that tag. `save_event_entries` plus nullable `sales.client_ref` / `expenses.client_ref` (unique per business) keeps a retry from inserting twice. Deletes confirm first.
- **Customer search:** name, partial phone digits (`+91` and leading `0`), or event/tag label, plus an event dropdown.
- **Inventory counts:** `inventory_items.last_counted_at` and `inventory_stock_counts`. Update count on `/inventory` sets the quantity and the timestamp. Low stock still uses `reorder_level`.
- **CI:** `.github/workflows/ci.yml` runs `npm test` and `npm run build`.

### Changed

- **Inventory is standalone.** `save_sale`, `update_sale`, `archive_sale`, `archive_expense`, and `archive_product` no longer change stock (`p_skip_stock_check` and `p_reverse_inventory` stay in the signatures and are ignored). Sync triggers between `inventory` and `inventory_items`, and `expenses_sync_inventory`, are dropped. BOM rows stay as recipe data. `get_dashboard_kpis.inventory_value` still reads `inventory_items`.
- **Dashboard Scope for an event** uses expenses tagged with that event instead of product COGS, so event costs are not added on top of `cost_price_snapshot`. All tags still sums every expense once. A non-event tag still uses COGS.
- **Events and their entries sort newest first.** An event uses `event_date` when set, otherwise `created_at`. An entry uses its sale or expense date, then the event date, then `created_at`. All descending. The sales tag picker, expenses tag picker, dashboard Scope, and customer event filter use the same order, with the **General** tag pinned first and the business default labelled “(default)” (pinned second when it is not General).
- **Non-event sales and purchases** use `businesses.default_sale_tag_id`. Signup already creates that tag with the label **General**. If the default is missing, the form and `save_sale` (`resolve_sale_tag_id`) use a tag whose label matches `general` without renaming it. Creating an event does not change the default. An event cannot be named General, and the General tag cannot be marked as an event (screen check plus `sale_tags_reject_general_event`).
- **Bulk upload:** workbook sales normalize dates and pass `p_skip_stock_check`. Sales CSV `total_amount` / `sale_amount` / `line_total` are line totals; `sale_price` alone is the unit price. Tag aliases include `tag`, `sale_tag`, `sale_tag_id`, and `event`. Expenses accept the same kind of tag/event column.

### Fixed

- **`next build` on Products:** `filteredProducts` was listed in an effect dependency before its `useMemo`.

## [Unreleased — previous notes]

### Added

- **Admin approval for new business signups:** Sign-up now creates a pending `signup_requests` row and emails the administrator with one-click **Approve** / **Reject** links. Requests expire after 48 hours; rejected/expired requests must be re-submitted. Team-member invite flow remains direct-to-member.
- **Team invitations + members:** Owner-only email invite flow with max **3 pending invites** (`business_invitations` + RPCs `create_business_invitation`, `list_business_pending_invitations`, `list_business_members`, `revoke_business_invitation`, `remove_business_member`, `accept_business_invitation_for_current_user`). Settings now includes a Team Members card to invite/revoke/remove.
- **Help (`/help`):** Static import/backup guide — workbook sheet order for **Restore**, links to modules for per-sheet CSV, backup vs CSV scope. Shell nav **Help** (`lib/nav.ts`).
- **`ModuleCsvMenu`:** ⋮ **Download CSV template** + **Upload CSV** on **Products**, **Sales**, **Expenses**, **Inventory**, **Vendors**, **Customers** (`components/ModuleCsvMenu.tsx`).
- **Customers CSV:** `template_customers.csv` (`name`, `phone`, `address`); import uses **`customerPhoneDedupeKey`** (same normalized-phone rule as workbook **Customers**); **batched `insert` (50)** with per-row fallback + **`customers_import_errors.csv`** on failures.
- **Workbook parse guard:** **`MAX_WORKBOOK_BYTES`** (25 MB) in **`parseWorkbook`** before `FileReader` / `XLSX.read`; **`lib/excel/parseWorkbook.test.ts`**.

### Changed

- **Sidebar branding:** Sidebar title now uses the current business name (fallback `My Business`) instead of static **BizManager** text.
- **Onboarding/auth finalize:** After sign-in, invite acceptance runs before tenant onboarding. Invited users join the inviter's business; non-invited users continue with normal business creation (blank name fallback remains `My Business`).
- **Tenancy model:** Businesses now support multiple active profiles (removed unique constraint on `profiles.business_id`); business creator is stored as `businesses.owner_user_id`.
- **Dashboard (`/`):** Workbook actions are **Export backup (.xlsx)** + **Restore** only; short line linking **`/help`** (per-module CSV lives on each page’s ⋮ menu).
- **Settings:** Backup card = **Download backup (.xlsx)** + link to **Help** for import order / Restore / CSV (dropped consolidated multi-sheet template hub from Settings).
- **Workbook + CSV customers:** **`uploadWorkbook`** seeds customer dedupe from **`customerPhoneDedupeKey`**, inserts **trimmed `phone`** from the row (not only the dedupe string); **`keyCustomers`** in **`dedupeRules.ts`** uses the same helper.
- **Expenses delete (`archive_expense`):** hard delete now supports **optional** inventory reversal. Default is no stock change; delete dialog can opt in to reverse purchased quantity before delete for linked stock-purchase rows.
- **Hard deletes (dashboard):** **`archive_product`**, **`archive_sale`**, **`archive_expense`**, and **`archive_vendor`** now **remove rows** from the database (after the same inventory / BOM restores as before for sales). **`archive_sale`** deletes **`sale_items`** then **`sales`**. **`archive_expense`** hard-deletes expense rows and supports optional inventory reversal (`p_reverse_inventory`) when chosen in UI. **Sale & expense tags:** **`archiveSaleTag`** issues **`DELETE`**; FKs on **`sales`**, **`expenses`**, and **`businesses.default_sale_tag_id`** use **ON DELETE SET NULL** so references clear. **Customers:** **`DELETE`** policy + **`customers_update`** **`WITH CHECK`** aligned with **`vendors`** (fixes soft-archive **`UPDATE`** hitting RLS in some cases); app uses **`.delete()`** for customer removal. **`sales.customer_id`** and **`expenses.vendor_id`** use **SET NULL** on referenced-row delete. **`product_components.inventory_item_id` → `inventory_items`:** **ON DELETE CASCADE** so removing an inventory line drops BOM rows that used it. Client **`archiveSaleWithClientFallback`** deletes lines + header after stock restore; **`sale_items_delete`** / **`sales_delete`** RLS policies support that path. Migrations **`20260402150000_hard_delete_fk_customers_rls.sql`** + **`20260408140000_archive_expense_no_inventory_reversal.sql`** + **`20260408150000_archive_expense_optional_inventory_reversal.sql`**; **`supabase/schema.sql`** aligned.

### Fixed

- **Signup request API error mapping:** `/api/signup-requests` now maps known validation/conflict DB errors to clearer HTTP statuses (400/409) instead of always returning 500.
- **Manual signup approval hardening:** `manual_approve_signup_request` and `manual_reject_signup_request` execute privileges are revoked from `anon`/`authenticated`; approval/rejection is SQL-admin only.
- **Migration/documentation drift:** Added canonical hardening migration `20260425234500_harden_manual_signup_approval_access.sql` and documented the final manual approval flow in `docs/knowledgebase.md`.
- **Team invites:** Re-inviting the same email while an invite is already pending is now idempotent (returns the existing pending invite) instead of failing with `business_invitations_pending_email_uidx` duplicate-key errors. Concurrent duplicate invite attempts are handled the same way.
- **Sales bulk upload:** Sales template now includes `variant`; importer resolves lines by `product_name + variant` when provided, and asks for `variant` when `product_name` is ambiguous across variants.
- **Sales CSV matching + bootstrap stock:** Sales import now normalizes lookup keys more defensively, accepts `variant` / `Variant` headers, and auto-enables stock-check bypass only when both `inventory` and `inventory_items` are empty (first-time setup), avoiding false first-run stock failures.
- **Sales CSV compatibility hardening:** Sales import now accepts `product_lookup` or `product_name`, accepts direct `product_id` UUID when present, and always bypasses stock checks during CSV sales import so initial setup uploads do not fail on inventory constraints.
- **Sales CSV totals input:** Sales import now accepts per-line `total_amount` (also `sale_amount`/`line_total` aliases) and derives unit `sale_price` internally using `quantity`, so notebook-style "qty + total" uploads no longer over-count.
- **Dashboard Scope:** Failed **`fetchSaleTags`** now **`toast.error`** + **`setDashboardTags([])`** instead of failing silently.
- **`expenses_validate_refs`:** On **UPDATE**, **product_id** / **vendor_id** are only checked when those columns **change**, so backfills (e.g. **`expense_tag_id`**) and other edits do not fail when **`product_id`** still points at an **archived** product. Applied at the start of **`20260402120000_sale_tags_dashboard_filter.sql`** and again idempotently in **`20260402130000_expenses_validate_refs_unchanged_skip.sql`** for DBs that already ran an older **`02120000`**. **`supabase/schema.sql`** aligned for greenfield.
- **Sales — component shortfall hint:** **`fetchComponentShortfallsForLines`** now **sums demand per `inventory_item_id`** across all lines (same product twice or shared components) before comparing to **`current_stock`**.
- **Sales form:** **`submitInFlightRef`** prevents double submit; customer + component-count **`useEffect`** hooks use **cancelled** flags to avoid setState after unmount.
- **`isPostgrestMissingRpcError`:** Narrower heuristics (codes **`PGRST202`** / **`42883`**, schema-cache + function wording) to reduce false “missing RPC” detection.
- **`archiveSaleWithClientFallback`:** Returns **`usedClientFallback`**; archive success toast notes client path when the RPC was missing.
- **Sales — customer picker:** Uses **`fetchCustomersList`** (same merge as **Customers**) so **walk-in / sales-only** contacts appear, not only rows in **`customers`**. **`CustomerPicker`** **`cmdk`** values include **`id`** so duplicate names do not collapse items.
- **Products:** Duplicate-name errors when no visible row matched were caused by **archived** products still participating in uniqueness. Replaced with a **partial unique index** on active rows only. **Now unique is `(business_id, name, coalesce(variant,''))`** so the same name can exist with different variants. Migrations **`20260402100000_products_active_name_unique_bom_skip_product_ledger.sql`** + **`20260408130000_products_unique_name_variant_active.sql`**; **`supabase/schema.sql`** aligned.
- **Sales (BOM):** **`save_sale` / `update_sale`** always decremented **`public.inventory`** for the sellable product **before** components, so assembly-only SKUs (stock held on **component** `inventory_items`) hit **“Insufficient stock…”** even with enough components. **If `product_components` exists for that product**, the RPC **skips** **`inventory_apply_delta`** for that line and **only** deducts **`inventory_items`**. **`archive_sale`** now **restores component stock** and uses the same BOM vs ledger rule; **`lib/archiveSale.ts`** fallback matches.
- **Sales (BOM) — belt-and-suspenders:** **`inventory_apply_delta`** now **returns without changing the ledger** when **`p_delta < 0`** and the product has **any** **`product_components`** row, so **older `save_sale` bodies** still deployed also allow assembly-only sales. Migration **`20260402110000_inventory_apply_delta_skip_bom_negative.sql`**; **`supabase/schema.sql`** aligned.
- **Products:** **Insert** + failed **BOM** save left a row in **`products`** while the UI stayed in “add” mode → retry **Save** tried another **insert** and hit duplicate name. On component save failure after insert, **`editingId`** is set to the new **`id`** so the next save is an **update**. **`submitInFlightRef`** + **`try/finally`** keep **`saving`** consistent.
- **Dashboard:** Failed load (timeout/RPC error) no longer leaves **previous KPIs / top products / monthly** visible while **Scope** or dates already changed — **`app/page.tsx`** clears those slices on error for the **current** request only (generation guard unchanged).
- **Dashboard:** Removed visible **“Refreshing figures…”** line between controls and KPIs (it shifted layout on every tag/range refetch). **`sr-only` `aria-live`** announcement + **`aria-busy`** on the metrics wrapper instead.
- **Customers / repeat filter:** **`fetchCustomersList`** now **pages through all sales** (avoids missing repeats past the default **1000**-row cap). Aggregation uses **phone digit normalization** (+91 / formatting), links walk-ins to saved **`customers`** by digits, then **normalized name** when phone is absent, so repeat counts align with **Repeat customers** (`orderCount ≥ 2`).
- **Sales list:** **Order #** display shortened (**6** hex chars, smaller type) for a lighter column.
- **Expenses form:** For stock-purchase entries linked to a catalog product, expense **category** now auto-fills from the selected product category and is persisted on save.

### Changed

- **Dashboard tag scope:** When **Scope** is a **single sale tag** (not **All tags**), **`get_dashboard_kpis`** and **`get_monthly_performance`** treat the expense-side totals as **product cost (COGS)** from **`sale_items`** for sales in that tag (**`cost_price_snapshot × quantity`**), with **cash / online** portions aligned to **`sales.payment_mode`**. **All tags** still uses **`expenses`** in range. UI labels **Product cost** / chart legend when scoped; **Cash in Hand** hint + footer lines note **net cash/online after tag COGS** when scoped. **`DashboardDateRangeControl`** **`endSlot`** places **Scope** on the **same row** as date + **Year to date** on **`md+`**. Migration **`20260402140000_dashboard_tag_scope_product_cost.sql`**; **`supabase/schema.sql`** aligned.
- **`lib/saleRpcUserHint.ts`:** Insufficient **product ledger** errors append guidance (BOM vs stock-in / migrations).
- **`docs/knowledgebase.md`:** **Sales, BOM, and inventory** section (ledger vs **`inventory_items`**, BOM skips, triggers, migration ops); **Sales RPCs** / missing-RPC detector wording aligned with code. **Dashboard home** section (tag scope = COGS vs expenses, layout/`aria-live`, clear-on-error, client tests vs SQL).

### Added

- **Bulk workbook — Sales by `product_name`:** Sales rows can omit UUID **`product_id`** when **`product_name`** matches **`Products.name`** (tenant scope, case/space insensitive), including products inserted earlier in the **same** upload. **`uploadWorkbook`** loads product **`id`s**, maps names, and **`save_sale`** receives resolved UUIDs. **`keySales`** synthetic **`gen:`** keys use normalized **`product_name`** when **`product_id`** is empty or a **`<…>`** placeholder. Template **`Import_help`** documents first-time **Products + Sales** flow. **`lib/excel/resolveSaleProductId.ts`** + tests.
- **Sale & expense tags + dashboard scope:** Tenant dictionary **`sale_tags`**; **`sales.sale_tag_id`** and **`expenses.expense_tag_id`** (required after backfill); **`businesses.default_sale_tag_id`** for UI defaults; **`create_business_for_user`** seeds **General** + default pointer. **`save_sale` / `update_sale`** take **`p_sale_tag_id`** (validated). **`get_dashboard_kpis`**, **`get_top_products`**, **`get_monthly_performance`** take optional **`p_sale_tag_id`** — **`null`** = all tags; when set, **sales** / **top products** / **monthly revenue** scope to the tag (**dashboard KPI “expense” columns** = **COGS** for one tag vs **ledger `expenses`** for **All** — see **Changed** / **`20260402140000`**). **`inventory_value`** stays **tenant-wide**. App: **`SaleTagPicker`**, Sales/Expenses forms, dashboard **Scope** `<select>`, sales list **Tag** column, CSV + workbook columns (**`tag` / `sale_tag_id`**, **`expense_tag` / `expense_tag_id`**), Settings card to rename/archive tags and set default. Migration **`20260402120000_sale_tags_dashboard_filter.sql`**; **`supabase/schema.sql`** aligned.
- **Tests:** **`vitest`** + **`vitest.config.ts`**; **`npm test`** (**`vitest run`**) and **`npm run test:watch`**. **`lib/queries/dashboard.test.ts`** — mocked **`supabase.rpc`** for **`get_dashboard_kpis`**, **`get_top_products`**, **`get_monthly_performance`** + **`defaultDashboardYtdRange`**.
- **Workbook template:** **`Import_help`** sheet explains **Sales** **`id`** (import label / optional empty with synthetic key) vs **`Sale Items`** **`sale_id`** (real UUID). **`keySales`** builds a **`gen:…`** dedupe key when **`id`** is empty or `<…>` placeholder but **date + product_id** exist. Sample **`id`** renamed to **`IMPORT-001`**.
- **Sales — prd.v3.5.2 / 5.3 / 5.4:** **`CustomerPicker`** (saved customers) on **`SalesForm`**; per-line **BOM hints** on **`ProductLineRow`** (`product_components` row count + “no BOM” copy). Pre-submit **`toast.warning`** when lines have **no BOM** (ledger-only stock) or **projected component shortfalls** (server still blocks oversell — `inventory_items` CHECK + RPC).
- **`lib/queries/saleComponentHints.ts`:** `fetchProductComponentCounts`, `fetchComponentShortfallsForLines` for Sales UX.
- **`components/CustomerPicker.tsx`:** combobox pattern aligned with **`VendorPicker`**.
- **Customers module (`/customers`):** search + repeat-customer filter, order-history dialog, desktop/mobile row actions, and customer record lifecycle controls (**Edit**, **Delete**, **Create Record** for sales-only rows).
- **Customers mobile list:** new accordion layout with per-row action menu to match other modules on small screens.
- **Mobile row actions:** **Products**, **Inventory**, **Sales** — kebab with **Edit** + **Archive** / **Delete line**. **Vendors** / **Expenses** mobile kebab — **Archive** only (tap vendor name for detail; **Expenses** desktop table still has **Edit**). **`components/ui/dropdown-menu.tsx`** (Radix **DropdownMenu**).
- **Inventory mobile delete:** **`inventory_apply_delta_for_tenant`** (−`current_stock` when linked) then **`inventory_items` delete** (works without **`delete_inventory_item`** RPC).
- **Expenses ↔ ledger:** **`expenses_sync_inventory`** does nothing on **UPDATE** — archiving or editing an expense does not change stock; new stock purchases still apply **`inventory_apply_delta_for_tenant`** after **INSERT**. Migration **`20260401170000_expenses_sync_inventory_update_noop.sql`**.
- **Sales RPC hint:** **`saleRpcUserHint`** + **`isPostgrestMissingRpcError`** (`lib/saleRpcUserHint.ts`) when **`archive_sale`** / **`update_sale`** are missing — points at **`20260401160000_sale_archive_update_inventory_delete_rpc.sql`**.
- **RPCs:** **`archive_sale`** (soft-delete sale + restore stock per line), **`update_sale`** (replace header + lines with correct inventory deltas), **`delete_inventory_item`** (remove `inventory_items` row + ledger adjustment when linked). Migration **`20260401160000_sale_archive_update_inventory_delete_rpc.sql`**; optional **`20260401180000_postgrest_reload_schema.sql`** (`pg_notify` PostgREST schema reload); **`supabase/schema.sql`** updated.
- **`lib/archiveSale.ts`:** **`archiveSaleWithClientFallback`** — **`archive_sale`** first; on missing-RPC-style errors, per-line **`inventory_apply_delta_for_tenant`** + **`sales.deleted_at`** update **without** PATCH **`.select()`** (not one DB transaction).
- **Sales:** mobile **Edit** opens **`SalesForm`** prefilled; **Archive** confirms via **`archiveSaleWithClientFallback`**. **`SalesForm`** supports **`editSale`** + **`update_sale`**; **`fetchSalesList`** includes **`notes`** for the editor.
- **Dashboard v2.1:** **`get_dashboard_kpis`** return shape — **`net_cash`**, **`net_online`**, **`cash_in_hand_total`** (period sales minus expenses by payment mode); **`inventory_value`** from **`inventory_items`** (current_stock × unit_cost). Migrations **`20260331130000_expenses_update_inventory_flag.sql`** (`expenses.update_inventory` + guarded **`expenses_sync_inventory`**) and **`20260331140000_dashboard_kpis_net_cash_inventory_items.sql`**; **`supabase/schema.sql`** aligned.
- **Dependencies:** **`react-day-picker`**, **`date-fns`**, **`@radix-ui/react-switch`**.
- **UI:** **`DashboardDateRangeControl`** + **`DashboardDateRangePicker`** (range calendar; **Sheet** on small screens, **Dialog** on **`md+`**); **`components/ui/switch.tsx`**. Home dashboard KPI order + **Cash in Hand** card (sub-lines for net cash / net online); **`PaymentCollectionsCard`** removed from **`/`**. Sidebar shows **business name** under BizManager (**`AppShell`**, `profiles` → **`businesses(name)`** embed).
- **Inventory:** **Show zero stock** toggle; muted styling for zero on-hand rows when the toggle is on (`InventoryMobileList` **`dimZeroStock`**).
- **Expenses:** optional **catalog product** link + **Add to inventory** switch (**`ExpenseForm`**); persists **`product_id`** and **`update_inventory`** (bulk CSV unchanged — DB default **`true`**).
- **`lib/products/productMargin.ts`:** shared catalog **margin %** (MRP vs cost + tone classes) for **Products** table + **`ProductsMobileList`**.
- **`components/mobile/MobileAccordion.tsx`:** `MobileAccordionChevron`, `MobileAccordionBody` (`contentId` → `id` + `role="region"`, `aria-controls` on row toggles).
- **`SaleListLineDetail.id`:** `fetchSalesList` selects **`sale_items.id`**; mobile line blocks use stable React keys.
- **Docs:** `docs/knowledgebase.md` — **`inventory_items`** has **no** `deleted_at` (hard delete only); avoid PostgREST filters on that column. Also: **Sales RPCs** (PostgREST schema cache, **`archive_sale`** / **`update_sale`**, client fallback, RLS + PATCH RETURNING); **Mobile polish** (accordion/`md` split, keys, `productById` map, margin helper, a11y); **client loader error UX** (toast + `cancelled` + `devError` for Supabase reference fetches).
- **Manual inventory (`inventory_items`):** `/inventory` page (list, edit dialog, product link, low-stock row tint, CSV template + bulk import, unlinked-save **AlertDialog**). Ledger **`public.inventory`** (`quantity_on_hand`); linked lines sync via DB triggers. Settings: inventory CSV template + upload. Nav **Inventory** last (`lib/nav.ts`, `Sidebar.tsx`). Migrations `20260328120000_inventory_items.sql`, `20260329103000_save_sale_restore_inventory_delta.sql`, `20260329120000_inventory_sync_triggers_security_definer.sql`; greenfield **`supabase/schema.sql`** §4c + **`inventory_apply_delta`** + **`save_sale`** stock step.
- **`npm run dev:clean`:** `rm -rf .next && next dev` (fixes corrupt dev cache / missing chunk / “unstyled” UI when CSS 500s).
- **`lib/productLookupMap.ts`:** name / `name::variant` index; **ambiguous** duplicate catalog keys → failed CSV row (inventory + sales Settings bulk + sales page import).
- **`lib/inventory/importInventoryCsv.ts`**, **`stubProduct.ts`**, **`lib/types/inventoryItem.ts`**; **`importCsv`:** `getAddToProductsFlag` (accepts `add_to_section` header alias).
- **`lib/devLog.ts`:** `devError` — logs import failures in **development** only (alongside toasts).
- **`lib/queries/inventoryItems.ts`:** explicit `inventory_items` column list + row mapper (not `select('*')`).
- **UI Overhaul (V1):** shadcn-style components under `components/ui/` (Button, Card, Input, Table, Dialog, Sheet, Popover, Command, AlertDialog, Sonner, etc.), **`#16a34a`** primary tokens in `globals.css`, **`AppChrome` / `AppShell`** with **240px sidebar** (desktop) and **mobile menu FAB + slide-over nav** (post–bottom-bar era). **BizManager** branding in sidebar. **Sonner** toasts; archive confirmations via **Dialog/AlertDialog** (replaces `window.confirm`). Login remains **minimal centered card** (no shell). Sales **product search** uses **Popover + cmdk** (same client product list as before).
- Added `components/layout/Sidebar.tsx` (standalone desktop sidebar component): fixed 240px rail, nav icons, active-state styling, user badge, and logout action. Not wired by default.
- **Bulk upload hub (Settings):** Added CSV template download + CSV upload for **Products**, **Expenses**, and **Sales** (`sale_ref` grouped line-item format). Imports support partial success and downloadable error CSV reports.
- Added shared CSV import helpers in `lib/importCsv.ts` (parse, typed getters, error report CSV builder).
- Added module-level bulk controls on **Products**, **Sales**, and **Expenses** screens (Template + Bulk Upload) in addition to Settings.
- **Docs:** `docs/PRD.md` — `prd.v2.4.3` manual inventory delivery notes; `prd.v2.mobile-polish` (**mobile shell** + **Sales accordion** on small screens).
- **Docs:** `docs/knowledgebase.md` — manual inventory ledger vs `inventory_items`, RLS vs **`SECURITY DEFINER`** sync triggers, Next “plain HTML” / `.next` / port, React async session effect hygiene, vendors migration baseline, `lib/nav` single source, **Dashboard v2** (date range RPCs, timeouts, Strict Mode bootstrap, stale fetch guard).

- Multi-tenant shell: `businesses` + `profiles`, `create_business_for_user` onboarding RPC, `current_business_id()` for RLS.
- **Products** (`/products`): CRUD, optional `variant`, ₹ display via `formatInrDisplay`, soft archive (`deleted_at`); archive via **`archive_product` RPC** (client calls RPC, not raw update).
- **Sales** (`/sales`): mobile-first form, `save_sale` RPC (server reads MRP/cost from DB; client sends `product_id` + `qty` + `sale_price` only). `sale_items` written only inside RPC.
- **Expenses** (`/expenses`): table + RLS; list/form; archive via **`archive_expense` RPC**.
- **Settings** (`/settings`): CSV export for active rows — products, sales, sale_items, expenses (`deleted_at IS NULL` where applicable).
- **Nav**: Logged-in shell = **`AppShell`** — desktop **sidebar**; mobile **menu FAB** (bottom-right) toggles **left Sheet** with same **`MAIN_NAV_ITEMS`** + logout/user (no bottom tab bar). Internal routes use **`next/link`**. **lucide-react** icons (nav + KPI cards).
- **Shared**: `PaymentToggle` in `components/` for sales + expenses.
- **Dashboard v2** (`/`): **from–to** dates (default **YTD**); RPCs **`get_dashboard_kpis(p_from,p_to)`** + **`get_top_products(p_from,p_to)`** — period revenue/expenses, **gross_profit**, **cash_collected** / **online_collected**, sales count, avg sale; **inventory_value** not range-filtered. JSON: **top_by_revenue**, **top_by_margin**, **top_by_volume**, **sales_by_category** (non-deleted products). **`PaymentCollectionsCard`**, **`SalesByCategoryTable`**, **`TopProductsTable`**. **`lib/queries/dashboard.ts`**, **`defaultDashboardYtdRange()`**. Migration **`20260330140000_dashboard_v2_date_range.sql`** (drops zero-arg RPCs); greenfield **`supabase/schema.sql`** aligned.
- **Session / shell:** **`lib/auth/useBusinessSession.ts`** (`getUser` + **`profiles`**, **`withTimeout`**, Strict Mode **gen ref**). **`PageLoadingSkeleton`**, **`SessionRedirectNotice`**. Shell pages (products, sales, expenses, inventory, vendors, settings, …) use hook + skeleton/redirect pattern. **`isSupabaseConfigured()`**, **`MissingSupabaseConfig`**, **`AppChrome`** gate. **`AppShell`** logout → **`window.location.assign('/login')`**. Shared **`lib/withTimeout.ts`**.
- Migrations under `supabase/migrations/` (products, foundation soft-delete + sales, JSON loop fix for `save_sale`, sprint2 `save_sale` WHERE + triggers, expenses, RLS soft-delete policies, archive RPCs, **dashboard v2 date-range RPCs**, **vendors archive**). `supabase/schema.sql` kept in sync for greenfield.

### Changed

- **Customers aggregation logic:** customer rows now derive from sales identity (`customer_id` → phone → sale fallback), include zero-order persisted customers, and avoid unsafe same-name merging.
- **Breaking (Supabase + client):** **`get_dashboard_kpis`** no longer returns **`cash_collected`** / **`online_collected`** — apply **`20260331140000_dashboard_kpis_net_cash_inventory_items.sql`** and update **`lib/queries/dashboard.ts`** / home page together.
- **Mobile polish — lists:** below **`md`**, accordion mobile lists for **Expenses** (`ExpenseMobileList` + `ExpenseList` split), **Products** (`ProductsMobileList`), **Inventory** (`InventoryMobileList`, `productById` map, linked vs unlinked summary + **Add to catalog**), **Vendors** (`VendorsMobileList`); **`text-xs`**-aligned row chrome + compact single-line rows (expenses/sales headers). Desktop tables unchanged (`hidden md:block`).
- **Mobile polish — actions:** slightly smaller primary/outline buttons on small screens (**`h-10`**, **`text-sm`**, **`md:h-11`** / **`md:text-base`**) on **Products**, **Sales**, **Expenses**, **Inventory**, **Vendors** pages + **`ExpenseForm`**; **`Button`** **`size="full"`** default height relaxed so pages can override.
- **Dashboard** (`/`): tighter KPI/card/table padding + type below **`md`** (`KPICard`, payment collections, category + top-products tables, date-range bar on `app/page.tsx`).
- **Sales (`/sales`):** below **`md`**, **accordion** list replaces wide table (`SalesMobileList`); **`fetchSalesList`** returns **`lines`** + **`total_profit` / `total_cost`**. Desktop table unchanged (`prd.v2.mobile-polish`).
- **Mobile shell:** **`MobileBottomNav`** removed; **`AppShell`** uses **menu FAB** + **`Sheet`** from left (`prd.v2.mobile-polish`). Per-page **Add** FABs removed from Products/Expenses/Sales (nav menu FAB only); **`globals.css`** keeps **`--page-fab-bottom-mobile`** if a stacked page FAB returns later.
- **Home** (`app/page.tsx`): dashboard v2 UI + **`useBusinessSession`** (same as shell routes); **`withTimeout`** on KPI fetch; **load gen ref** ignores stale RPC after range change; session vs data skeleton copy.
- **Breaking (Supabase):** zero-arg **`get_dashboard_kpis`** / **`get_top_products`** removed — apply **`20260330140000_dashboard_v2_date_range.sql`** before/with this client.
- Login: sign-in / sign-up aligned with onboarding RPC; email-confirmation path documented in UI.
- `save_sale` final `UPDATE sales` includes `business_id` guard (migration + schema).
- **Products** (`app/products/page.tsx`) UI rebuilt to shadcn dashboard layout: new header + CTA, searchable table (Name/Category/MRP/Cost/Margin%/Actions), color-coded margin %, centered empty state, dialog-based add/edit + archive confirmation, and toast-based feedback. Supabase reads/writes/RPC flow unchanged.
- **Sales schema/RPC contract:** `sales.customer_name` is now nullable; optional `customer_phone`, `customer_address`, and `sale_type` (`B2C`/`B2B`/`B2B2C`) added. `save_sale` now accepts optional customer fields and optional sale type.
- **Sales UI:** New Sale form now supports optional customer name/phone/address and optional sale type; Sales list header renamed from **Status** to **Mode of payment**.
- **Sales UI flow:** In New Sale, line entry now starts with product search, followed by qty/price, then add-more; sale/customer/date details remain below line items.
- Removed redundant per-page export CTA/buttons from **Sales** and **Expenses** pages; Settings remains the centralized export surface.
- **Vendors (V2 slice):** `vendors.contact_person` and `vendors.address` (nullable). Vendors page: extended create form, directory table columns, CSV template + bulk upload (partial success + error CSV). Vendor detail shows contact/address. **Expenses:** optional `VendorPicker` sets `vendor_id` + `vendor_name`; editing the name or clearing the picker drops `vendor_id` (free-text does not auto-create a vendor). **`lib/nav.ts`:** `/vendors` on **Dashboard → Products → Sales → Expenses → Vendors** in shell nav (standalone `components/layout/Sidebar.tsx` also lists Vendors if reused).
- **Vendors archive:** `vendors.deleted_at`, RLS hides archived; unique **active** name per tenant (`vendors_business_name_active_uidx`); **`archive_vendor`** RPC; list + detail archive (Dialog). **`lib/queries/vendors`:** `archiveVendor`, active fetches filter `deleted_at`. Migration **`20260331120000_vendors_soft_delete_archive.sql`**.
- **DB migration:** `20260327200000_vendors_contact_address.sql` — baseline `CREATE TABLE IF NOT EXISTS public.vendors` + `ADD COLUMN` for PRD fields + `expenses.vendor_id` / `product_id` + `expenses_validate_refs` when `vendors` or FK columns were missing (safe if `20260326120000_inventory_vendors.sql` never ran).
- **Sales / Settings bulk CSV:** sales import uses `try`/`finally` + shared lookup map (same semantics as inventory CSV).

### Removed

- **Per-page floating add FAB** from **Products**, **Expenses**, **Sales** (header buttons only). **`components/Fab.tsx`** remains, unused.

### Fixed

- **Products page:** removed `.is('deleted_at', null)` on **`inventory_items`** in component-picker load — table has **no** `deleted_at` column; fixes live PostgREST error / red toast on `/products`.
- **Customer backfill + linking:** migration **`20260401230000_v3_backfill_customers_inventory_delta_fix.sql`** creates missing `customers` from legacy `sales.customer_phone` and fills missing `sales.customer_id`.
- **Inventory sale errors:** `inventory_apply_delta` now validates projected stock before update, so insufficient stock raises a clear business error instead of `inventory_quantity_on_hand_check`.
- **Excel backup completeness:** backup workbook now exports `inventory_items`, `inventory` ledger, and `customers` reliably; query failures are surfaced instead of silently producing partial files.
- **ExpenseForm:** failed **vendors** / **products** Supabase loads show **`toast.error`** (not silent empty pickers).
- **AppShell:** failed **profile → business name** embed shows **`toast.error`**; **`devError`** in development. **`cancelled`** checked before toast (no post-unmount noise).

- **Mobile lists:** **Expense** accordion rows missing React **`key`**; **sale** line items use **`sale_items.id`** keys (not index).
- **Sales → stock:** `save_sale` calls **`inventory_apply_delta`** again (v1 wrap-up had dropped it). Deploy **`20260329103000_save_sale_restore_inventory_delta.sql`** on Supabase.
- **Ledger ↔ lines sync:** **`inventory_pull_to_items`** / **`inventory_items_push_to_ledger`** are **`SECURITY DEFINER`** so RLS does not block sync after `save_sale`. Deploy **`20260329120000_inventory_sync_triggers_security_definer.sql`** after the `save_sale` migration.
- **Inventory page:** tab **visibility** refetch; CSV import **`try`/`catch`/`finally`**; profile bootstrap **`useEffect`** uses **mounted** guard (no post-unmount `setState`).
- **Vercel build (PostCSS)**: Pinned `postcss-load-config` to `^4.0.1` via `package.json` `overrides`. `tailwindcss` 3.4.19 pulled in `postcss-load-config` v6 as a transitive dependency, which is incompatible with Next.js 14.1.0's PostCSS plugin validator. This caused a `Malformed PostCSS Configuration` crash exclusively during `next build` (Vercel production) while `next dev` continued to work locally. The override forces v4 for all consumers and restores build compatibility.

- **`save_sale`**: `jsonb_array_elements` loop uses explicit `elem` column (avoids `record has no field` runtime error).
- **Soft-delete UX**: archive no longer chains `.select()` after update (RETURNING vs SELECT RLS on archived rows); products/expenses archive use definer RPCs for reliable `deleted_at`.
- **Sales archive (client fallback):** `sales` soft-delete via Supabase client omits **`.select()`** on PATCH after **`deleted_at`** — avoids RLS failure on PostgREST **RETURNING** vs **`sales_select_active`** (`lib/archiveSale.ts`).
- **Sales form**: removing the only line resets to a fresh empty line; **`save_sale`** JSON response validated before showing ₹ totals (amber fallback if payload incomplete).
- **Dashboard**: bad or unparseable **`get_top_products`** JSONB → returned **error** (surface in UI), not silent empty top-product tables; string JSONB coerced via `JSON.parse` when needed.
- **Dashboard:** invalid / incomplete **`get_dashboard_kpis`** row → **error** (not “no data” silent path).
- **`withTimeout`:** **`settled`** guard — late resolve after timeout does not double-settle outer Promise.
- **Expense edit runtime errors**: removed writes to `product_id` when column/deploy mismatch caused failures; `vendor_id` is supported again when present in schema.
- **Expense list table semantics**: replaced confusing `Stock` column with `Units` and bound it to entered quantity values.
- **Bulk import reliability**: Products/Expenses imports now insert row-by-row for true partial success; one bad row no longer blocks all valid rows.
- **Bulk import date handling**: accepts historical/present/future dates with flexible input formats; rejects impossible calendar dates via strict normalization.

### Security

- RLS on tenant tables; no client INSERT on `sale_items`; `save_sale` / `archive_product` / `archive_expense` / **`archive_vendor`** / **`get_dashboard_kpis(date,date)`** / **`get_top_products(date,date)`** RPCs are `SECURITY DEFINER` with `auth.uid()` + `current_business_id()` / `business_id` scoping inside the function; execute granted to **`authenticated`** only (not `public`).
- Inventory ledger sync trigger functions **`SECURITY DEFINER`** with **`SET search_path = public`**; updates scoped by **`NEW.business_id`** / **`NEW.product_id`** only.
