import { expect, test } from 'vitest';
import { getCounterValues } from '../src/lib/counterValues';

test('counters use the shared animation progress and reach their exact totals', () => {
  expect(getCounterValues(0)).toEqual({ sentences: 0, languages: 0 });
  expect(getCounterValues(0.5)).toEqual({ sentences: 11000, languages: 59 });
  expect(getCounterValues(1)).toEqual({ sentences: 22000, languages: 118 });
  expect(getCounterValues(1.5)).toEqual({ sentences: 22000, languages: 118 });
});
