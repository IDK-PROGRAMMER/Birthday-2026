import { afterEach, expect, test, vi } from 'vitest';
import { createWordGeometry } from '../src/components/Sunflower';
import { createSunflowerShape } from '../src/lib/sunflowerShape';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('uploads 22,000 instances with fresh instance attributes', () => {
  const theme = {
    '--color-sunflower-yellow': '#ffc21a',
    '--color-brown': '#b07a45',
    '--color-leaf-green': '#6baf5b',
    '--color-white': '#f5f5f0',
  };
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name) => theme[name] }));

  const atlasPhrases = Array.from({ length: 118 }, (_, index) => ({
    width: 150,
    height: 72,
    u: index / 118,
    v: 0,
    uWidth: 1 / 118,
    vHeight: 1,
  }));
  const geometry = createWordGeometry(createSunflowerShape(), atlasPhrases);

  expect(geometry.instanceCount).toBe(22000);
  expect(Object.keys(geometry.attributes)).toHaveLength(10);
  expect(Object.keys(geometry.attributes).length).toBeLessThanOrEqual(12);
  for (const attributeName of [
    'aPosition',
    'aStartPosition',
    'aDirection',
    'aNormal',
    'aSurface',
    'aAtlasRect',
    'aColorPart',
    'aShade',
  ]) {
    expect(geometry.getAttribute(attributeName).version).toBe(1);
  }

  geometry.dispose();
});
