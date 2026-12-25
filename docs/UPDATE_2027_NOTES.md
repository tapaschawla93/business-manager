# Update notes (December 2026)

These notes describe the minimum changes on the existing Business Manager app. Apply the SQL files yourself on Supabase. This repository does not run them against a live project.

## What changed and why

Sales and purchases were coupled to stock, so a sale could fail with “Insufficient stock” and an expense could move inventory. Inventory is now a count Tapas maintains himself. Events needed a place to record what was sold and what was spent, using the event **name** as the existing sale/expense tag. Customer search needed phone and event, not only name. Bulk upload of older sheets needed the original unit-price meaning of `sale_price` back, plus tag aliases.

The products page also failed `next build` because `filteredProducts` was used before it was declared. That is a reorder only.

## Migrations, in order

Apply these after the migrations already on the project, in this order:

1. `supabase/migrations/20261204120000_decouple_inventory.sql`
2. `supabase/migrations/20261204130000_customer_phone_digits.sql`
3. `supabase/migrations/20261204140000_events.sql`
4. `supabase/migrations/20261204150000_ensure_general_sale_tag.sql`
5. `supabase/migrations/20261204160000_reject_general_event.sql`
6. `supabase/migrations/20261205120000_normalize_tag_label_and_delete_sale_tag.sql`
7. `supabase/migrations/20261209120000_businesses_google_sheet_id.sql`

A fresh empty project also needs `supabase/migrations/20250301000000_baseline_businesses_profiles.sql`, which already sits before the first historical file. See `docs/fresh-database.md`. Do not load `schema.sql` and then replay migrations.

On the live database, run `20261205120000_normalize_tag_label_and_delete_sale_tag.sql` if it is not already applied, and run `20261209120000_businesses_google_sheet_id.sql` for the Google Sheet columns. The baseline file is dated before migrations that are already applied, so a plain `supabase db push` will not apply it. Use `supabase db push --include-all` if you want the CLI to apply that earlier file as well. On a database that already has `businesses` and `profiles`, the baseline does nothing else.

`supabase/schema.sql` matches this end state for a new database. Do not apply `schema.sql` on top of a database that already ran the older migrations.

After the SQL is applied, reload the PostgREST schema cache if new RPCs do not appear (`save_event_entries`, `normalize_phone_digits`, `resolve_sale_tag_id`, `delete_sale_tag`).

### What must be applied before deploying the app

All seven files above. The app reads `sale_tags.is_event`, `inventory_items.last_counted_at`, and `client_ref`. Those columns are not optional at runtime. The fifth file rejects an event named General. The sixth file normalises Unicode spaces in that check and adds `delete_sale_tag`, which the Events and Settings screens call when a tag or event is deleted. The seventh file adds `businesses.google_sheet_id` for Copy to Google Sheet. The Excel download still works before that column exists.

## Inventory

Sales (`save_sale`, `update_sale`, `archive_sale`) and expenses no longer read or write `inventory_items.current_stock`. `p_skip_stock_check` and `archive_expense(p_reverse_inventory)` are still accepted so existing clients and bulk import keep working; they do nothing to stock.

Dropped triggers:

- `inventory_items_push_to_ledger_trigger`
- `inventory_pull_to_items_trigger`
- `expenses_sync_inventory_trigger`

Tables and existing quantities are kept. `archive_product` still sets `inventory_items.product_id` to null and does not delete the count. `product_components` remains the bill of materials and is not deducted on sale.

On `/inventory`, **Update count** sets `current_stock` and `last_counted_at`, and appends `inventory_stock_counts` (item, quantity, time). A row is low stock when `reorder_level` is set and `current_stock <= reorder_level`. Dashboard `inventory_value` is still `current_stock * unit_cost` on `inventory_items`.

Catalog cost can still be updated from a product-linked expense via `sync_product_cost_from_expense`. That RPC does not move stock.

## Events

An event is a row in `sale_tags` with `is_event = true`. The **name of the event is `sale_tags.label`**. The same id is stored on `sales.sale_tag_id` and `expenses.expense_tag_id`. Dashboard **Scope** already lists every tag by label, so the event appears there under its name.

Adding an event from `/events` looks up an active tag with the same name, case-insensitive. If one exists it is reused and marked `is_event`. If not, a tag is inserted with that exact name. This never updates `businesses.default_sale_tag_id`.

`/events/[id]` has two grids:

- **Items sold** — one product line per row (quantity, unit price, line total, payment mode, optional customer name and phone). Save calls `save_event_entries`, which calls `save_sale` with `p_sale_tag_id` set to the event. Edit calls `update_sale` with the same tag. Delete calls `archive_sale` after a confirm dialog.
- **Costs** — description, amount, payment mode, optional vendor. These are normal `expenses` rows (`quantity` 1, `update_inventory` false, `category` `Event` when created here) with `expense_tag_id` set to the event. Delete calls `archive_expense` after a confirm dialog.

`sales.client_ref` and `expenses.client_ref` are nullable uuids, unique on `(business_id, client_ref)` when not null. The browser keeps the same `client_ref` if a save is retried. `save_event_entries` returns the existing row instead of inserting another.

### Dashboard, without double counting

Event rows are ordinary sales and expenses, so **All tags** already includes them. All tags still sums every expense once.

A **non-event** tag scope is unchanged: the expense side of `get_dashboard_kpis` and `get_monthly_performance` is COGS (`sale_items.quantity * cost_price_snapshot`) for sales in that tag. Tagged expenses are not added on top.

An **event** tag scope uses expenses whose `expense_tag_id` is that event, and does **not** also add COGS. Product cost snapshots and the event’s cost rows are not both counted. Revenue is still the tagged sales.

### Newest first

`lib/events/sortEvents.ts`:

- Events list and event detail entries: `event_date` when it is set, otherwise `created_at`, descending. The same date breaks the tie on `created_at` descending. An entry uses its own sale or expense date first, then the event date.
- Sales tag picker, expenses tag picker, dashboard Scope, and the customer event filter use `sortTagsForMenus`. The tag labelled **General** (any capitalization, trimmed) is pinned first. If the business default is a different tag, that default is pinned immediately after General and the option is labelled “(default)”. Every other tag is newest-first with the same date rule. The sales and expense pickers also show the word “default” on the business default row.

## Customers

Search matches the name, a partial phone (digits only; `+91` and a leading `0` are stripped when that still leaves a useful number), or an event/tag label. The event dropdown lists those labels newest-first.

`save_sale` / `update_sale` match an existing customer when the stored phone’s digits equal the new phone’s digits (`normalize_phone_digits`, same idea as the app: drop non-digits, then a leading `91` on 12 digits or a leading `0` on 11 digits). The stored phone text is not rewritten, so existing customers keep the format they were saved with. A brand-new customer stores the trimmed phone that was typed.

## Default tag is General

Verified in the repo, not renamed:

- `20260402120000_sale_tags_dashboard_filter.sql` inserts a tag labelled `General` when a business has no tags, sets `default_sale_tag_id` only when it is null, and backfills null sale and expense tags.
- Signup and approval RPCs (`create_business_for_user` and `manual_approve_signup_request` in `schema.sql`) insert `General` and set `default_sale_tag_id` to that row.

`save_sale` used to reject a null tag. It now calls `resolve_sale_tag_id`: the tag you passed, otherwise the business default, otherwise a tag whose label matches `general` (any case). It does not create a tag and does not change the default. `update_sale` keeps the sale’s current tag when the caller omits one.

The sales and expense forms, CSV import, and workbook import use `pickBusinessDefaultTagId`: the business default if that tag is still active, otherwise General, otherwise the first tag. A sale or expense that already has a tag keeps it.

The gap in the 2026-04 backfill is a business that already had other tags, no General label, and a null default. `20261204150000_ensure_general_sale_tag.sql` inserts `General` only when no active tag matches `general` case-insensitively, and sets the default only when it is null. It does not rename tags someone edited (for example `general stall`).

An event cannot be created or renamed to **General** (trimmed, any capitalization), and that tag cannot be marked as an event. The Events page, Settings, and `findOrCreateEventTag` / `updateSaleTagEvent` / `renameSaleTag` return “General is the default sales tag and cannot be an event.” The trigger `sale_tags_reject_general_event` in `20261204160000_reject_general_event.sql` raises the same rule on insert or update, so a direct write cannot turn General into an event.

## Bulk upload

Past-year CSV order: **Products → tags (Settings, including event names) → Customers → Sales CSV → Expenses → Inventory last.**

Workbook Restore sheet order is unchanged (Products, Inventory, Customers, Vendors, Sales, Expenses). Sales in that workbook now run dates through `normalizeDateYmd` and pass `p_skip_stock_check: true`. `sale_price` on the workbook sheet is still the unit price.

Sales CSV:

- Tag column: `tag`, `sale_tag`, `sale_tag_id`, or `event` (label or uuid). Blank uses the default tag.
- `total_amount`, `sale_amount`, and `line_total` are the **line total** (divided by quantity).
- If none of those is present, `sale_price` is the **unit price**. That is the rule from commit `d79ad55`. Commit `a79752c` also divided `sale_price` by quantity, which under-counted older sheets that stored a unit price in that column.

Expenses CSV accepts `expense_tag`, `expense_tag_id`, `tag`, `sale_tag`, or `event`. Customer CSV phone dedupe is unchanged.

Existing template headers are still accepted. The sales template still shows `total_amount` as the line total.

A second upload of the same sales CSV or workbook is not skipped by `sale_ref` or the workbook `id` label. Those values are not stored on the sale. Matching them would need a new column. Skipping on date, customer, and product instead could hide a real repeat purchase, so that check was left out. The workbook still skips a row only when its key matches a key built from sales already in the database. For a filled sheet `id`, that key is the database UUID, not the label in the file.

## Left untouched

Vercel project settings, other repositories, and the separate Event POS app. No live Supabase migration was applied from this change. Branches other than the pull request branch were not deleted.
