import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';

export default function HelpPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Import, backup & restore"
        description="Each module has a ⋮ menu: download its CSV template and upload filled data. Dashboard only exports a full backup workbook and can restore from that file."
      />

      <Card className="border-border/80 shadow-sm">
        <CardContent className="space-y-6 p-5 text-sm leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">Workbook import order (Dashboard Restore)</h2>
            <p className="text-muted-foreground">
              Sheets are applied in this order. Each insert is its own commit — an error on a later sheet does not undo
              earlier sheets.
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-foreground">
              <li>Products</li>
              <li>Inventory</li>
              <li>Customers</li>
              <li>Vendors</li>
              <li>
                Sales (one row per sold line; <code className="rounded bg-muted px-1 text-xs">product_id</code> from backup
                or <code className="rounded bg-muted px-1 text-xs">product_name</code> matching Products).{' '}
                <code className="rounded bg-muted px-1 text-xs">sale_price</code> is the unit price. Dates are normalized
                to YYYY-MM-DD.
              </li>
              <li>Expenses</li>
            </ol>
            <p className="text-muted-foreground">
              Past years of CSV data should be loaded in this order instead: Products, then tags (Settings, including
              event names), Customers, Sales CSV, Expenses, and Inventory last. Sales and expenses do not change stock.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">Sales and expense CSV columns</h2>
            <p className="text-muted-foreground">
              Sales accepts a tag column named <code className="rounded bg-muted px-1 text-xs">tag</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">sale_tag</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">sale_tag_id</code>, or{' '}
              <code className="rounded bg-muted px-1 text-xs">event</code> (label or uuid; blank uses the default tag,
              which is General unless you changed it).{' '}
              <code className="rounded bg-muted px-1 text-xs">total_amount</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">sale_amount</code>, and{' '}
              <code className="rounded bg-muted px-1 text-xs">line_total</code> are the line total. If those are empty,{' '}
              <code className="rounded bg-muted px-1 text-xs">sale_price</code> is the price for one unit, not the line
              total. Expenses accept <code className="rounded bg-muted px-1 text-xs">expense_tag</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">expense_tag_id</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">tag</code>,{' '}
              <code className="rounded bg-muted px-1 text-xs">sale_tag</code>, or{' '}
              <code className="rounded bg-muted px-1 text-xs">event</code> the same way. Customer CSV phones still dedupe
              on normalized digits.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">Per-module CSV</h2>
            <p className="text-muted-foreground">
              Columns match each page&apos;s template. Import affects only that entity type (use Restore for a full
              snapshot).
            </p>
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {[
                { href: '/products', label: 'Products' },
                { href: '/inventory', label: 'Inventory' },
                { href: '/customers', label: 'Customers' },
                { href: '/vendors', label: 'Vendors' },
                { href: '/sales', label: 'Sales' },
                { href: '/expenses', label: 'Expenses' },
              ].map((x) => (
                <li key={x.href}>
                  <Link href={x.href} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {x.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">Backup &amp; Restore</h2>
            <p className="text-muted-foreground">
              <strong>Export backup</strong> on the dashboard downloads an <code className="rounded bg-muted px-1 text-xs">.xlsx</code> that matches the import pipeline.
              <strong> Restore</strong> reads that file the same way: rows merge with your current data (duplicate keys are skipped;
              nothing is wiped automatically). The <strong>Inventory Ledger</strong> tab is informational and is not imported.
            </p>
            <p className="text-muted-foreground">
              Sale &amp; expense tags and defaults:{' '}
              <Link href="/settings" className="font-semibold text-primary underline-offset-4 hover:underline">
                Settings
              </Link>
              .
            </p>
            <p className="text-muted-foreground">
              <Link href="/settings#google-sheet" className="font-semibold text-primary underline-offset-4 hover:underline">
                Google Sheet backup
              </Link>{' '}
              copies this business into a sheet you can read. It replaces only the app&apos;s own tabs. Download as Excel file is the same tabs when Google is not set up. Neither file is the Restore workbook.
            </p>
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
