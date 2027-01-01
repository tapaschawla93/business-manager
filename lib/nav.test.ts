import { describe, expect, it } from 'vitest';
import { MAIN_NAV_ITEMS, isMainNavActive, shouldShowHomeButton } from '@/lib/nav';

describe('MAIN_NAV_ITEMS', () => {
  it('keeps the eight-item order for the main menu', () => {
    expect(MAIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'Sales',
      'Expenses',
      'Customers',
      'Events',
      'Products',
      'Inventory',
      'Help',
    ]);
  });

  it('places Products after Events and does not include Vendors or Settings', () => {
    const hrefs = MAIN_NAV_ITEMS.map((item) => item.href);
    expect(hrefs).toContain('/products');
    expect(hrefs.indexOf('/products')).toBe(hrefs.indexOf('/events') + 1);
    expect(hrefs).not.toContain('/vendors');
    expect(hrefs).not.toContain('/settings');
  });
});

describe('isMainNavActive', () => {
  it('matches dashboard only on the home path', () => {
    expect(isMainNavActive('/', '/')).toBe(true);
    expect(isMainNavActive('/sales', '/')).toBe(false);
  });

  it('highlights Products on /products and nested product paths', () => {
    expect(isMainNavActive('/products', '/products')).toBe(true);
    expect(isMainNavActive('/products/new', '/products')).toBe(true);
    expect(isMainNavActive('/inventory', '/products')).toBe(false);
  });
});

describe('shouldShowHomeButton', () => {
  it('hides the Home shortcut on the Dashboard and auth screens', () => {
    expect(shouldShowHomeButton('/')).toBe(false);
    expect(shouldShowHomeButton('/login')).toBe(false);
    expect(shouldShowHomeButton('/set-password')).toBe(false);
  });

  it('shows the Home shortcut on Sales Records and other signed-in pages', () => {
    expect(shouldShowHomeButton('/sales')).toBe(true);
    expect(shouldShowHomeButton('/expenses')).toBe(true);
    expect(shouldShowHomeButton('/events/abc')).toBe(true);
    expect(shouldShowHomeButton('/products')).toBe(true);
    expect(shouldShowHomeButton('/settings')).toBe(true);
  });
});
