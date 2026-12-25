import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_ACTION_GRID_CLASS,
  TODAY_SUMMARY_GRID_CLASS,
} from '@/lib/dashboard/layout';

describe('dashboard layout grids', () => {
  it('keeps Record Sales and Record Expenses side by side on every viewport', () => {
    expect(DASHBOARD_ACTION_GRID_CLASS.split(/\s+/)).toContain('grid-cols-2');
    expect(DASHBOARD_ACTION_GRID_CLASS).not.toMatch(/grid-cols-1/);
    expect(DASHBOARD_ACTION_GRID_CLASS).not.toMatch(/sm:grid-cols-2/);
  });

  it('keeps Today summary tiles side by side on every viewport', () => {
    expect(TODAY_SUMMARY_GRID_CLASS.split(/\s+/)).toContain('grid-cols-2');
    expect(TODAY_SUMMARY_GRID_CLASS).not.toMatch(/grid-cols-1/);
    expect(TODAY_SUMMARY_GRID_CLASS).not.toMatch(/sm:grid-cols-3/);
  });
});
