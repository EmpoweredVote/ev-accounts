import { describe, expect, it } from 'vitest';
import { itemNumberForms, sameItem, storedForm } from './itemNumber.js';

describe('item numbers', () => {
  it('treats two- and four-digit years as the same item, but not different types', () => {
    expect(sameItem('Ord 21-05', 'Ord 2021-05')).toBe(true);
    expect(sameItem('Ord 21-05', 'Res 21-05')).toBe(false);
  });
  it('stores two-digit years through 2023 and four-digit from 2024', () => {
    expect(storedForm('Ord 2021-05')).toBe('Ord 21-05');
    expect(storedForm('App Ord 2023-08')).toBe('App Ord 23-08');
    expect(storedForm('Ord 24-18')).toBe('Ord 2024-18');
    expect(storedForm('Res 2026-24')).toBe('Res 2026-24');
  });
  it('lists the forms a bill may be stored under', () => {
    expect(itemNumberForms('Ord 2021-05')).toEqual(['Ord 2021-05', 'Ord 21-05']);
  });
});
