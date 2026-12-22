import { afterEach, expect, test, vi } from 'vitest';
import { createPhraseAtlas } from '../src/lib/phraseAtlas';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('waits for fonts and packs every phrase once with atlas coordinates', async () => {
  const drawCalls = [];
  const contexts = [];
  const fontsReady = Promise.resolve();
  const createCanvas = () => {
    const context = {
      font: '',
      measureText: (text) => ({ width: [...text].length * 10 }),
      fillText: (...args) => drawCalls.push(args),
    };
    contexts.push(context);
    return { width: 0, height: 0, getContext: () => context };
  };
  vi.stubGlobal('document', {
    fonts: { ready: fontsReady },
    createElement: createCanvas,
  });

  const phrases = Array.from({ length: 118 }, (_, index) => ({
    lang: `Language ${index}`,
    text: index === 5 ? 'عيد ميلاد سعيد!' : `Phrase ${index}`,
  }));
  const atlas = await createPhraseAtlas(phrases);

  expect(contexts[0].font.endsWith('sans-serif')).toBe(true);
  expect(atlas.phrases).toHaveLength(119);
  expect(drawCalls).toHaveLength(119);
  expect(atlas.phrases.slice(0, 118).map(({ text }) => text)).toEqual(phrases.map(({ text }) => text));
  expect(atlas.phrases[118].text).toBe('Happy Birthday');
  expect(atlas.phrases[5].direction).toBe('rtl');
  expect(atlas.phrases.every(({ width }) => width >= 256)).toBe(true);
  expect(atlas.phrases.every(({ u, v, uWidth, vHeight }) => (
    u >= 0 && v >= 0 && u + uWidth <= 1 && v + vHeight <= 1
  ))).toBe(true);
  expect(atlas.texture.image).toBe(atlas.canvas);
  expect(atlas.texture.generateMipmaps).toBe(true);
  expect(atlas.texture.anisotropy).toBe(8);
});
