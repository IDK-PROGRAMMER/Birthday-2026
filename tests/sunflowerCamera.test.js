import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import {
  createSunflowerShape,
  getHeadDiameter,
  getHeadFrame,
  getStemLength,
  stemPoint,
} from '../src/lib/sunflowerShape';
import {
  CAMERA_KEYFRAMES,
  getFlowerTwirlAngle,
  ROTATION_SECONDS_PER_TURN,
  sampleCameraPath,
} from '../src/lib/sunflowerCamera';

test('camera keyframes have increasing times and complete path data', () => {
  expect(CAMERA_KEYFRAMES.length).toBeGreaterThan(10);
  CAMERA_KEYFRAMES.forEach((frame, index) => {
    expect(frame.easing).toBeTruthy();
    expect(frame.position).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) }));
    expect(frame.lookAt).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) }));
    if (index > 0) expect(frame.time).toBeGreaterThan(CAMERA_KEYFRAMES[index - 1].time);
  });
});

test('camera path has no large 60 fps position steps', () => {
  const maximumStep = (getStemLength() + getHeadDiameter()) * 0.02;
  for (const aspect of [16 / 9, 390 / 844]) {
    let previous = sampleCameraPath(0, aspect).position;
    for (let frame = 1; frame <= 18 * 60; frame += 1) {
      const current = sampleCameraPath(frame / 60, aspect).position;
      expect(distance(previous, current), `${aspect} frame ${frame}`).toBeLessThanOrEqual(maximumStep);
      previous = current;
    }
  }
});

test('camera target follows the same stem growth front as the shape', () => {
  for (const time of [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5]) {
    const growthFront = stemPoint(Math.min(1, (time - 2) / 3));
    const target = sampleCameraPath(time).lookAt;
    expect(distance(target, growthFront), `${time}s growth front`).toBeLessThan(1e-8);
  }
});

test('head centre stays on screen at 20 times, on laptop and phone aspects', () => {
  const headCenter = getHeadFrame().center;
  for (const aspect of [16 / 9, 390 / 844]) {
    for (let sample = 0; sample < 20; sample += 1) {
      const time = (18 * sample) / 19;
      const path = sampleCameraPath(time, aspect);
      const angle = getFlowerTwirlAngle(time);
      const center = rotateY(headCenter, angle);
      const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
      camera.position.set(path.position.x, path.position.y, path.position.z);
      camera.lookAt(path.lookAt.x, path.lookAt.y, path.lookAt.z);
      camera.updateMatrixWorld();
      const projected = new Vector3(center.x, center.y, center.z).project(camera);
      expect(Math.abs(projected.x), `${aspect} at ${time}s x`).toBeLessThan(1);
      expect(Math.abs(projected.y), `${aspect} at ${time}s y`).toBeLessThan(1);
    }
  }
});

test('head fills about 85% of the viewport width at the end of the bloom', () => {
  const headPoints = createSunflowerShape().filter(({ part }) => ['petal', 'disc', 'sepal'].includes(part));
  for (const aspect of [16 / 9, 390 / 844]) {
    const path = sampleCameraPath(10, aspect);
    const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
    camera.position.set(path.position.x, path.position.y, path.position.z);
    camera.lookAt(path.lookAt.x, path.lookAt.y, path.lookAt.z);
    camera.updateMatrixWorld();
    const projected = headPoints.map(({ position }) => (
      new Vector3(position.x, position.y, position.z).project(camera).x
    ));
    const widthFraction = (Math.max(...projected) - Math.min(...projected)) / 2;
    expect(widthFraction, `${aspect} width fraction`).toBeGreaterThanOrEqual(0.80);
    expect(widthFraction, `${aspect} width fraction`).toBeLessThanOrEqual(0.90);
  }
});

test('flower twirl stays still through the build and eases to one turn per minute', () => {
  const normalSpeed = (Math.PI * 2) / ROTATION_SECONDS_PER_TURN;
  expect(getFlowerTwirlAngle(0)).toBe(0);
  expect(getFlowerTwirlAngle(9.99)).toBe(0);
  expect(getFlowerTwirlAngle(10)).toBe(0);
  expect(getFlowerTwirlAngle(13)).toBeCloseTo(normalSpeed * 1.5, 10);
  expect(getFlowerTwirlAngle(14) - getFlowerTwirlAngle(13)).toBeCloseTo(normalSpeed, 10);
});

function distance(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y, first.z - second.z);
}

function rotateY(point, angle) {
  return {
    x: point.x * Math.cos(angle) + point.z * Math.sin(angle),
    y: point.y,
    z: -point.x * Math.sin(angle) + point.z * Math.cos(angle),
  };
}
