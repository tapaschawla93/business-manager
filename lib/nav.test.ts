import { describe, expect, it } from 'vitest';
import { MAIN_NAV_ITEMS, isMainNavActive, shouldShowHomeButton } from '@/lib/nav';

describe('MAIN_NAV_ITEMS', () => {
  it('keeps the seven-item order for the main menu', () => {
    expect(MAIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'Sales',
      'Expenses',
      'Customers',
      'Events',
      'Inventory',
      'Help',
    ]);
  });

  it('does not include Vendors, Products, or Settings in the main menu', () => {
    const hrefs = MAIN_NAV_ITEMS.map((item) => item.href);
    expect(hrefs).not.toContain('/vendors');
    expect(hrefs).not.toContain('/products');
    expect(hrefs).not.toContain('/settings');
  });
});

describe('isMainNavActive', () => {
  it('matches dashboard only on the home path', () => {
    expect(isMainNavActive('/', '/')).toBe(true);
    expect(isMainNavActive('/sales', '/')).toBe(false);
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
    expect(shouldShowHomeButton('/settings')).toBe(true);
  });
});
