import { expect, test } from 'vitest';
import { parseColors } from '../src/lib/parseColors';

test('shows single asterisks as green', () => {
  expect(parseColors('*sunshine*')).toEqual([
    { text: 'sunshine', color: 'green' },
  ]);
});

test('shows double asterisks as yellow', () => {
  expect(parseColors('**sunshine**')).toEqual([
    { text: 'sunshine', color: 'yellow' },
  ]);
});

test('shows double equals as brown', () => {
  expect(parseColors('==sunshine==')).toEqual([
    { text: 'sunshine', color: 'brown' },
  ]);
});

test('shows plain text as white', () => {
  expect(parseColors('sunshine')).toEqual([
    { text: 'sunshine', color: 'white' },
  ]);
});

test('parses several markers in one line', () => {
  expect(parseColors('plain *green*, **yellow**, ==brown==')).toEqual([
    { text: 'plain ', color: 'white' },
    { text: 'green', color: 'green' },
    { text: ', ', color: 'white' },
    { text: 'yellow', color: 'yellow' },
    { text: ', ', color: 'white' },
    { text: 'brown', color: 'brown' },
  ]);
});

test('preserves emoji and non-English text', () => {
  expect(parseColors('नमस्ते *🌻*')).toEqual([
    { text: 'नमस्ते ', color: 'white' },
    { text: '🌻', color: 'green' },
  ]);
});
