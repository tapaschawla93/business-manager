import {
  CalendarDays,
  CircleHelp,
  LayoutDashboard,
  ShoppingCart,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

/** Primary shell nav (desktop sidebar + mobile slide-over menu — same items). */
export const MAIN_NAV_ITEMS: ReadonlyArray<{ href: string; label: string; Icon: LucideIcon }> = [
  { href: '/', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/sales', label: 'Sales', Icon: ShoppingCart },
  { href: '/expenses', label: 'Expenses', Icon: Wallet },
  { href: '/customers', label: 'Customers', Icon: Users },
  { href: '/events', label: 'Events', Icon: CalendarDays },
  { href: '/inventory', label: 'Inventory', Icon: Warehouse },
  { href: '/help', label: 'Help', Icon: CircleHelp },
];

export function isMainNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
