import { describe, expect, it } from 'vitest';
import { eventDate, shorten } from '../../services/notify.service.js';

describe('notifications Family', () => {
  it('raccourcit les longs messages', () => {
    expect(shorten('court')).toBe('court');
    expect(shorten('a'.repeat(300))).toHaveLength(180);
    expect(shorten('a'.repeat(300)).endsWith('…')).toBe(true);
  });
  it('écrit la date en français', () => {
    const d = new Date(2026, 11, 20, 18, 30);
    expect(eventDate(d, false)).toMatch(/^dim\. 20 déc\.?,? 18:30$/);
    expect(eventDate(d, true)).toMatch(/^dim\. 20 déc\.?$/);
  });
});
