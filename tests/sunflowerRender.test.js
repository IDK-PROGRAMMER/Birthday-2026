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
    width: 256,
    height: 112,
    u: index / 118,
    v: 0,
    uWidth: 1 / 118,
    vHeight: 1,
  }));
  const points = createSunflowerShape();
  const geometry = createWordGeometry(points, atlasPhrases);

  expect(geometry.instanceCount).toBe(22000);
  expect(Object.keys(geometry.attributes)).toHaveLength(12);
  expect(Object.keys(geometry.attributes).length).toBeLessThanOrEqual(12);
  expect(geometry.getAttribute('aClosedPosition').itemSize).toBe(4);
  const outerPetalIndex = points.findIndex(({ part, petalNumber }) => part === 'petal' && petalNumber === 0);
  const innerPetalIndex = points.findIndex(({ part, petalNumber }) => part === 'petal' && petalNumber === 13);
  const outerBloomStart = geometry.getAttribute('aClosedPosition').getW(outerPetalIndex);
  const innerBloomStart = geometry.getAttribute('aClosedPosition').getW(innerPetalIndex);
  expect(outerBloomStart).toBeGreaterThanOrEqual(6);
  expect(outerBloomStart).toBeLessThan(6.15);
  expect(innerBloomStart).toBeGreaterThan(outerBloomStart);
  expect(innerBloomStart).toBeLessThanOrEqual(7.5);
  for (const attributeName of [
    'aPosition',
    'aDirection',
    'aNormal',
    'aClosedPosition',
    'aClosedDirection',
    'aClosedNormal',
    'aSurface',
    'aAtlasRect',
    'aColorPart',
    'aShade',
  ]) {
    expect(geometry.getAttribute(attributeName).version).toBe(1);
  }

  geometry.dispose();
});
