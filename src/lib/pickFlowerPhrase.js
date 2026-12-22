import languageData from '../data/languageData.json';
import { Vector3 } from 'three';

const MAX_PICK_DISTANCE = 48;

export function findPhraseAtScreenPosition(points, camera, width, height, x, y, rotationAngle) {
  const projected = new Vector3();
  const cosine = Math.cos(rotationAngle);
  const sine = Math.sin(rotationAngle);
  let closestPoint = null;
  let closestDistance = MAX_PICK_DISTANCE ** 2;
  let closestDepth = Infinity;

  points.forEach((point) => {
    const { x: pointX, y: pointY, z: pointZ } = point.position;
    projected.set(
      pointX * cosine + pointZ * sine,
      pointY,
      -pointX * sine + pointZ * cosine,
    ).project(camera);
    const screenX = (projected.x + 1) * width / 2;
    const screenY = (1 - projected.y) * height / 2;
    const distance = (screenX - x) ** 2 + (screenY - y) ** 2;
    if (distance < closestDistance || (distance === closestDistance && projected.z < closestDepth)) {
      closestPoint = point;
      closestDistance = distance;
      closestDepth = projected.z;
    }
  });

  if (!closestPoint) return null;
  const phrase = closestPoint.featured ? languageData[0] : languageData[closestPoint.language];
  return {
    title: 'Happy birthday',
    text: phrase.text,
    language: phrase.lang,
  };
}
