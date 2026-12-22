import { afterEach, expect, test, vi } from 'vitest';
import { createWordGeometry, getDevelopmentClock } from '../src/components/Sunflower';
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

  const atlasPhrases = Array.from({ length: 119 }, (_, index) => ({
    text: index === 118 ? 'Happy Birthday' : `Phrase ${index}`,
    width: 256 + (index % 5) * 37,
    height: 112,
    u: index / 119,
    v: 0,
    uWidth: 1 / 119,
    vHeight: 1,
  }));
  const points = createSunflowerShape();
  const geometry = createWordGeometry(points, atlasPhrases);

  expect(geometry.instanceCount).toBe(22000);
  expect(Object.keys(geometry.attributes)).toHaveLength(11);
  expect(Object.keys(geometry.attributes).length).toBeLessThanOrEqual(12);
  expect(geometry.getAttribute('aShade').itemSize).toBe(4);
  const surface = geometry.getAttribute('aSurface');
  points.forEach((point, index) => {
    const phrase = point.featured ? atlasPhrases[118] : atlasPhrases[point.language];
    const quadAspect = surface.getX(index) / surface.getY(index);
    const phraseAspect = phrase.width / phrase.height;
    expect(Math.abs(quadAspect / phraseAspect - 1), `word ${index} aspect`).toBeLessThanOrEqual(0.02);
  });
  const outerPetalIndex = points.findIndex(({ part, petalNumber }) => part === 'petal' && petalNumber === 0);
  const innerPetalIndex = points.findIndex(({ part, petalNumber }) => part === 'petal' && petalNumber === 13);
  expect(geometry.getAttribute('aShade').getX(outerPetalIndex)).toBe(0);
  expect(geometry.getAttribute('aShade').getX(innerPetalIndex)).toBe(13);
  const featuredPoints = points.map((point, index) => ({ point, index }))
    .filter(({ point }) => point.featured);
  expect(featuredPoints).toHaveLength(100);
  expect(featuredPoints.every(({ point }) => point.part === 'petal' && point.petalNumber === 0)).toBe(true);
  expect(featuredPoints.every(({ index }) => Math.abs(geometry.getAttribute('aAtlasRect').getX(index) - 118 / 119) < 1e-6)).toBe(true);
  expect(featuredPoints.every(({ index }) => geometry.getAttribute('aShade').getY(index) === 2)).toBe(true);
  const heroIndices = points.map((point, index) => ({ point, index }))
    .filter(({ point, index }) => point.part !== 'disc' && geometry.getAttribute('aShade').getZ(index) > 0.5);
  expect(heroIndices).toHaveLength(400);
  expect(heroIndices.every(({ point }) => ['petal', 'stem', 'leaf'].includes(point.part))).toBe(true);
  expect(new Set(heroIndices.filter(({ point }) => point.part === 'petal').map(({ point }) => point.petalNumber)).size)
    .toBe(20);
  expect(heroIndices.every(({ point }) => !point.featured)).toBe(true);
  expect(heroIndices.filter(({ point }) => point.part === 'stem')).toHaveLength(69);
  expect(heroIndices.filter(({ point }) => point.part === 'leaf')).toHaveLength(100);
  for (const attributeName of [
    'aPosition',
    'aDirection',
    'aNormal',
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

test('freezes or resumes a development clock from the URL only in development', () => {
  expect(getDevelopmentClock('?t=5.5', true)).toEqual({ startSeconds: 5.5, frozen: true });
  expect(getDevelopmentClock('?t=3&play', true)).toEqual({ startSeconds: 3, frozen: false });
  expect(getDevelopmentClock('?t=5.5', false)).toBeNull();
  expect(getDevelopmentClock('?t=invalid', true)).toBeNull();
});
