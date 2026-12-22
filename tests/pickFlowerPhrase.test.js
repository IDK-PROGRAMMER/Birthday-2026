import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import languageData from '../src/data/languageData.json';
import { findPhraseAtScreenPosition } from '../src/lib/pickFlowerPhrase';

function makeCamera() {
  const camera = new PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

test('finds the phrase and language under the pointer', () => {
  const points = [{ position: { x: 0, y: 0, z: 0 }, language: 4, featured: false }];

  expect(findPhraseAtScreenPosition(points, makeCamera(), 400, 400, 200, 200, 0)).toEqual({
    title: 'Happy birthday',
    text: languageData[4].text,
    language: languageData[4].lang,
  });
});

test('identifies featured petal words as the English version', () => {
  const points = [{ position: { x: 0, y: 0, z: 0 }, language: 17, featured: true }];

  expect(findPhraseAtScreenPosition(points, makeCamera(), 400, 400, 200, 200, 0)).toEqual({
    title: 'Happy birthday',
    text: languageData[0].text,
    language: languageData[0].lang,
  });
});

test('does not select a phrase far from the pointer', () => {
  const camera = makeCamera();
  const projected = new Vector3(0, 0, 0).project(camera);
  const x = (projected.x + 1) * 200;
  const y = (1 - projected.y) * 200;
  const points = [{ position: { x: 0, y: 0, z: 0 }, language: 0, featured: false }];

  expect(findPhraseAtScreenPosition(points, camera, 400, 400, x + 80, y + 80, 0)).toBeNull();
});
