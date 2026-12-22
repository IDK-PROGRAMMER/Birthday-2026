import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import languageData from '../data/languageData.json';

const ATLAS_WIDTH = 2048;
const FONT_SIZE = 48;
const FONT_FAMILY = '"Noto Sans", "Noto Sans Arabic", "Noto Sans Hebrew", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans CJK JP", sans-serif';
const HORIZONTAL_PADDING = 20;
const VERTICAL_PADDING = 16;
const MIN_PHRASE_WIDTH = 256;
const ROW_HEIGHT = 112;
const TEXT_COLOR = '#f5f5f0';
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufefc]/u;
const FEATURED_PHRASE = { lang: 'English featured', text: 'Happy Birthday' };

/** Draw each phrase once and return its shared texture and atlas coordinates. */
export async function createPhraseAtlas(phrases = languageData) {
  const atlasPhrases = phrases.some(({ text }) => text === FEATURED_PHRASE.text)
    ? phrases
    : [...phrases, FEATURED_PHRASE];
  await document.fonts.ready;

  const measureCanvas = document.createElement('canvas');
  const measureContext = measureCanvas.getContext('2d');
  if (!measureContext) throw new Error('Canvas 2D is not available.');
  measureContext.font = `${FONT_SIZE}px ${FONT_FAMILY}`;

  const layout = packPhrases(atlasPhrases, measureContext);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_WIDTH;
  canvas.height = layout.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available.');

  context.font = `${FONT_SIZE}px ${FONT_FAMILY}`;
  context.fillStyle = TEXT_COLOR;
  context.textBaseline = 'middle';

  layout.items.forEach(({ phrase, x, y, width, direction }) => {
    context.direction = direction;
    context.textAlign = 'center';
    const textX = x + width / 2;
    context.fillText(phrase.text, textX, y + ROW_HEIGHT / 2, width);
  });

  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return {
    texture,
    canvas,
    phrases: layout.items.map(({ phrase, x, y, width, direction }) => ({
      language: phrase.lang,
      text: phrase.text,
      x,
      y,
      width,
      height: ROW_HEIGHT,
      u: x / canvas.width,
      v: y / canvas.height,
      uWidth: width / canvas.width,
      vHeight: ROW_HEIGHT / canvas.height,
      direction,
    })),
  };
}

function packPhrases(phrases, context) {
  const items = [];
  let x = HORIZONTAL_PADDING;
  let y = VERTICAL_PADDING;

  phrases.forEach((phrase) => {
    const textWidth = Math.ceil(context.measureText(phrase.text).width);
    const width = Math.max(MIN_PHRASE_WIDTH, textWidth + HORIZONTAL_PADDING * 2);
    if (x + width + HORIZONTAL_PADDING > ATLAS_WIDTH) {
      x = HORIZONTAL_PADDING;
      y += ROW_HEIGHT + VERTICAL_PADDING;
    }

    items.push({
      phrase,
      x,
      y,
      width,
      direction: RIGHT_TO_LEFT.test(phrase.text) ? 'rtl' : 'ltr',
    });
    x += width + HORIZONTAL_PADDING;
  });

  return { items, height: y + ROW_HEIGHT + VERTICAL_PADDING };
}
