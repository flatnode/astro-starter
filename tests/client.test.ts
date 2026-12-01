import { describe, expect, it } from 'vitest';
import { laravelQuery, limiter } from '../src/flatnode/client.ts';

describe('laravelQuery', () => {
  it('writes nested filters with bracketed keys and arrays as comma lists', () => {
    expect(laravelQuery({ offset: 1, limit: 50, sort: ['-date', 'title'], filter: { date: { gte: '2026-01-01' }, slug: { eq: 'a b' } }, locale: undefined })).toBe(
      'offset=1&limit=50&sort=-date%2Ctitle&filter%5Bdate%5D%5Bgte%5D=2026-01-01&filter%5Bslug%5D%5Beq%5D=a%20b',
    );
    expect(laravelQuery({})).toBe('');
  });
});

describe('limiter', () => {
  it('runs at most n tasks at once', async () => {
    const run = limiter(2);
    let active = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        run(async () => {
          active++;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
        }),
      ),
    );
    expect(peak).toBe(2);
  });
});
