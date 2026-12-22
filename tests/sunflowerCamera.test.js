import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import {
  createSunflowerShape,
  getHeadDiameter,
  getHeadFrame,
  getStemLength,
  stemPoint,
} from '../src/lib/sunflowerShape';
import { BUILD_TIMING } from '../src/lib/buildTiming';
import {
  BUILD_CAMERA,
  CAMERA_KEYFRAMES,
  FINAL_SHOT,
  getFinalCameraDistance,
  getFullFlowerFitDistance,
  getFinalFlowerAngle,
  getFinalPetalFrame,
  getFlowerTwirlAngle,
  growthFront,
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
    for (let frame = 1; frame <= FINAL_SHOT.hintStartsAt * 60; frame += 1) {
      const current = sampleCameraPath(frame / 60, aspect).position;
      expect(distance(previous, current), `${aspect} frame ${frame}`).toBeLessThanOrEqual(maximumStep);
      previous = current;
    }
  }
});

test('final shot faces and levels the featured petal, holds, and ends on a fitted flower', () => {
  const finalAngle = getFinalFlowerAngle();
  expect(getFlowerTwirlAngle(FINAL_SHOT.turnEndsAt + 3)).toBeCloseTo(finalAngle, 10);
  const frame = getFinalPetalFrame(finalAngle);
  const close = sampleCameraPath(FINAL_SHOT.zoomInEndsAt, 16 / 9);
  const cameraDirection = unit(subtract(close.target, close.position));
  expect(dot(cameraDirection, multiply(frame.normal, -1))).toBeGreaterThan(Math.cos(5 * Math.PI / 180));
  const screenRight = unit(cross(close.up, multiply(cameraDirection, -1)));
  expect(dot(screenRight, frame.tangent)).toBeGreaterThan(Math.cos(5 * Math.PI / 180));

  const holdStart = sampleCameraPath(FINAL_SHOT.zoomInEndsAt, 16 / 9);
  const holdEnd = sampleCameraPath(FINAL_SHOT.holdEndsAt, 16 / 9);
  expect(distance(holdStart.position, holdEnd.position)).toBeLessThan(distance(holdStart.position, holdStart.target) * 0.0031);
  expect(FINAL_SHOT.holdEndsAt - FINAL_SHOT.zoomInEndsAt).toBe(7);

  const flowerPoints = createSunflowerShape();
  for (const aspect of [16 / 9, 390 / 844]) {
    for (const time of [FINAL_SHOT.zoomOutEndsAt, FINAL_SHOT.zoomOutEndsAt + 4]) {
      const finalPose = sampleCameraPath(time, aspect);
      const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
      camera.position.set(finalPose.position.x, finalPose.position.y, finalPose.position.z);
      camera.up.set(finalPose.up.x, finalPose.up.y, finalPose.up.z);
      camera.lookAt(finalPose.lookAt.x, finalPose.lookAt.y, finalPose.lookAt.z);
      camera.updateMatrixWorld();
      const angle = getFinalFlowerAngle();
      const projected = flowerPoints.map(({ position }) => (
        new Vector3(...Object.values(rotateY(position, angle))).project(camera)
      ));
      const minX = Math.min(...projected.map(({ x }) => x));
      const maxX = Math.max(...projected.map(({ x }) => x));
      const minY = Math.min(...projected.map(({ y }) => y));
      const maxY = Math.max(...projected.map(({ y }) => y));
      expect(minX, `${aspect} at ${time}s left`).toBeGreaterThan(-1);
      expect(maxX, `${aspect} at ${time}s right`).toBeLessThan(1);
      expect(minY, `${aspect} at ${time}s bottom`).toBeGreaterThan(-1);
      expect(maxY, `${aspect} at ${time}s top`).toBeLessThan(1);
    }
  }

  expect(getFinalCameraDistance(16 / 9, FINAL_SHOT.zoomInScreenWidthLaptop)).toBeGreaterThan(0);
  expect(getFullFlowerFitDistance(390 / 844)).toBeGreaterThan(getFullFlowerFitDistance(16 / 9));
});

test('camera target follows the same stem growth front as the shape', () => {
  for (const time of [BUILD_TIMING.stemStart, 2.5, 3, 3.5, 4, 4.5, BUILD_TIMING.stemEnd, BUILD_TIMING.budComplete]) {
    expect(distance(sampleCameraPath(time).target, growthFront(time)), `${time}s growth front`).toBeLessThan(1e-8);
  }
});

test('ground base starts in the lower third and the growth front stays at 65 percent', () => {
  const ground = sampleCameraPath(0);
  const pan = sampleCameraPath(3.5);
  const groundFraction = projectVerticalFraction(ground, stemPoint(0), 16 / 9);
  const panFraction = projectVerticalFraction(pan, growthFront(3.5), 16 / 9);
  expect(groundFraction).toBeCloseTo(0.33, 2);
  expect(panFraction).toBeCloseTo(BUILD_CAMERA.frontScreenFraction, 2);
});

test('growth front is continuous, monotonic through stem construction and reaches the neck', () => {
  const headRadius = getHeadDiameter() / 2;
  const stemTop = stemPoint(1);
  expect(distance(growthFront(BUILD_TIMING.stemEnd), stemTop)).toBeLessThan(headRadius * 0.01);
  let previous = growthFront(BUILD_TIMING.stemStart);
  for (let frame = 1; frame <= (BUILD_TIMING.stemEnd - BUILD_TIMING.stemStart) * 60; frame += 1) {
    const current = growthFront(BUILD_TIMING.stemStart + frame / 60);
    expect(current.y).toBeGreaterThanOrEqual(previous.y);
    expect(distance(previous, current)).toBeLessThanOrEqual(headRadius * 0.02);
    previous = current;
  }
});

test('damped follow settles within ten percent of the growth front', () => {
  let followed = growthFront(BUILD_TIMING.stemStart);
  for (let frame = 1; frame <= 6.5 * 60; frame += 1) {
    const time = BUILD_TIMING.stemStart + frame / 60;
    const target = growthFront(time);
    const response = 1 - Math.exp(-(1 / 60) / BUILD_CAMERA.followLagSeconds);
    followed = mix(followed, target, response);
    if (time >= BUILD_TIMING.budComplete + BUILD_CAMERA.followLagSeconds) {
      expect(distance(followed, target), `${time}s target`).toBeLessThan(getHeadDiameter() * 0.05);
    }
  }
});

test('head centre stays in view throughout the bloom on laptop and phone aspects', () => {
  const headCenter = getHeadFrame().center;
  for (const aspect of [16 / 9, 390 / 844]) {
    for (let sample = 0; sample < 20; sample += 1) {
      const time = BUILD_TIMING.bloomStart + ((18 - BUILD_TIMING.bloomStart) * sample) / 19;
      const path = sampleCameraPath(time, aspect);
      const angle = getFlowerTwirlAngle(time);
      const center = rotateY(headCenter, angle);
      const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
      camera.position.set(path.position.x, path.position.y, path.position.z);
      camera.up.set(path.up?.x ?? 0, path.up?.y ?? 1, path.up?.z ?? 0);
      camera.lookAt(path.lookAt.x, path.lookAt.y, path.lookAt.z);
      camera.updateMatrixWorld();
      const projected = new Vector3(center.x, center.y, center.z).project(camera);
      expect(Math.abs(projected.x), `${aspect} at ${time}s x`).toBeLessThan(1);
      expect(Math.abs(projected.y), `${aspect} at ${time}s y`).toBeLessThan(1);
    }
  }
});

test('pan holds the bud and meets the first bloom keyframe within one percent of head radius', () => {
  const panEnd = sampleCameraPath(BUILD_TIMING.budComplete).position;
  const firstBloom = sampleCameraPath(BUILD_TIMING.bloomStart + 0.5).position;
  expect(distance(panEnd, firstBloom)).toBeLessThan(getHeadDiameter() * 0.005);
  expect(BUILD_TIMING.bloomStart - BUILD_TIMING.budComplete).toBeCloseTo(0.5, 8);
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

function subtract(first, second) {
  return { x: first.x - second.x, y: first.y - second.y, z: first.z - second.z };
}

function unit(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

function multiply(vector, amount) {
  return { x: vector.x * amount, y: vector.y * amount, z: vector.z * amount };
}

function dot(first, second) {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

function cross(first, second) {
  return {
    x: first.y * second.z - first.z * second.y,
    y: first.z * second.x - first.x * second.z,
    z: first.x * second.y - first.y * second.x,
  };
}

function mix(first, second, amount) {
  return {
    x: first.x + (second.x - first.x) * amount,
    y: first.y + (second.y - first.y) * amount,
    z: first.z + (second.z - first.z) * amount,
  };
}

function projectVerticalFraction(path, point, aspect) {
  const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
  camera.position.set(path.position.x, path.position.y, path.position.z);
  camera.lookAt(path.lookAt.x, path.lookAt.y, path.lookAt.z);
  camera.updateMatrixWorld();
  return (new Vector3(point.x, point.y, point.z).project(camera).y + 1) / 2;
}

function rotateY(point, angle) {
  return {
    x: point.x * Math.cos(angle) + point.z * Math.sin(angle),
    y: point.y,
    z: -point.x * Math.sin(angle) + point.z * Math.cos(angle),
  };
}
