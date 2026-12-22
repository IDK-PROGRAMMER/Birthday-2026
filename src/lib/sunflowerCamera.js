import { getHeadFrame, stemPoint } from './sunflowerShape.js';

export const ROTATION_SECONDS_PER_TURN = 60;
const CAMERA_REFERENCE_ASPECT = 16 / 9;
const PHONE_DISTANCE_EXPANSION = 0.84;
const HEAD_CENTER = getHeadFrame().center;

export const CAMERA_KEYFRAMES = createCameraKeyframes();

export function sampleCameraPath(time, aspect = CAMERA_REFERENCE_ASPECT, rotationTime = time) {
  const frame = interpolateKeyframes(CAMERA_KEYFRAMES, time);
  const viewTarget = getCameraTarget(time, frame.lookAt, rotationTime);
  const aspectRatioScale = CAMERA_REFERENCE_ASPECT / Math.max(aspect, 0.01);
  const phoneScale = 1 + (aspectRatioScale - 1) * PHONE_DISTANCE_EXPANSION;
  const offset = subtract(frame.position, frame.lookAt);
  const driftAmount = Math.hypot(offset.x, offset.y, offset.z) * phoneScale * 0.005;
  const drift = {
    x: Math.sin(time * 0.53) * driftAmount,
    y: Math.sin(time * 0.37 + 1.2) * driftAmount * 0.65,
    z: Math.cos(time * 0.43) * driftAmount * 0.45,
  };
  return {
    position: add(viewTarget, add(scale(offset, phoneScale), drift)),
    lookAt: viewTarget,
  };
}

export function getFlowerTwirlAngle(time) {
  const speed = (Math.PI * 2) / ROTATION_SECONDS_PER_TURN;
  const acceleratedTime = Math.max(0, time - 10);
  if (acceleratedTime <= 3) return speed * acceleratedTime ** 2 / 6;
  return speed * (1.5 + acceleratedTime - 3);
}

function createCameraKeyframes() {
  const frames = [
    makeFrame(0, add(HEAD_CENTER, scale(normalize({ x: 0.18, y: -0.97, z: 0.2 }), 10.0)), HEAD_CENTER),
    makeGrowthFrame(2, 9.0),
  ];

  const buildDistances = [8.4, 7.8, 7.2, 6.6, 6.0, 5.5];
  for (let frameIndex = 0; frameIndex < buildDistances.length; frameIndex += 1) {
    const time = 2.5 + frameIndex * 0.5;
    const growthFront = stemPoint(Math.min(1, (time - 2) / 3));
    frames.push(makeGrowthFrame(time, buildDistances[frameIndex], growthFront));
  }

  frames.push(
    makeGrowthFrame(5.5, 5.0, HEAD_CENTER),
    makeTargetFrame(6.5, 4.8, { x: 0.2, y: -0.83, z: 0.52 }),
    makeTargetFrame(7.5, 4.5, { x: 0.28, y: -0.66, z: 0.7 }),
    makeTargetFrame(8.5, 4.1, { x: 0.34, y: -0.47, z: 0.81 }),
    makeTargetFrame(9.5, 3.7, { x: 0.38, y: -0.15, z: 0.9 }),
    makeTargetFrame(9.65, 3.6, { x: 0.4, y: -0.08, z: 0.91 }),
    makeTargetFrame(9.8, 3.5, { x: 0.41, y: 0, z: 0.91 }),
    makeTargetFrame(9.9, 3.4, { x: 0.42, y: 0.04, z: 0.91 }),
    makeOrbitFrame(10, 3.35, 25, 5),
    makeOrbitFrame(14, 3.1, 68, 8),
    makeOrbitFrame(18, 6.4, 68, 12),
  );
  return frames;
}

function makeGrowthFrame(time, distance, growthFront = stemPoint(Math.min(1, (time - 2) / 3))) {
  const offset = normalize({ x: 0.18, y: -0.97, z: 0.2 });
  return makeFrame(time, add(growthFront, scale(offset, distance)), growthFront);
}

function makeTargetFrame(time, distance, direction) {
  return makeFrame(time, add(HEAD_CENTER, scale(normalize(direction), distance)), HEAD_CENTER);
}

function makeOrbitFrame(time, distance, azimuthDegrees, elevationDegrees) {
  const azimuth = (azimuthDegrees * Math.PI) / 180;
  const elevation = (elevationDegrees * Math.PI) / 180;
  const offset = {
    x: distance * Math.sin(azimuth) * Math.cos(elevation),
    y: distance * Math.sin(elevation),
    z: distance * Math.cos(azimuth) * Math.cos(elevation),
  };
  return makeFrame(time, add(HEAD_CENTER, offset), HEAD_CENTER);
}

function makeFrame(time, position, lookAt) {
  return { time, position, lookAt, easing: 'smooth' };
}

function interpolateKeyframes(frames, time) {
  if (time <= frames[0].time) return frames[0];
  if (time >= frames.at(-1).time) return frames.at(-1);
  let index = 0;
  while (index < frames.length - 2 && time > frames[index + 1].time) index += 1;
  const first = frames[index];
  const second = frames[index + 1];
  const duration = second.time - first.time;
  const amount = (time - first.time) / duration;
  const position = hermite(frames, index, amount, duration, 'position');
  const lookAt = hermite(frames, index, amount, duration, 'lookAt');
  return { position, lookAt };
}

function hermite(frames, index, amount, duration, field) {
  const first = frames[index];
  const second = frames[index + 1];
  const previous = frames[Math.max(0, index - 1)];
  const next = frames[Math.min(frames.length - 1, index + 2)];
  const firstTangent = getTangent(previous, first, second, field);
  const secondTangent = getTangent(first, second, next, field);
  const t2 = amount * amount;
  const t3 = t2 * amount;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + amount;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return add(
    add(scale(first[field], h00), scale(firstTangent, h10 * duration)),
    add(scale(second[field], h01), scale(secondTangent, h11 * duration)),
  );
}

function getTangent(previous, current, next, field) {
  const easing = current.easing === 'smooth' ? 1 : 0.7;
  if (previous === current) return scale(subtract(next[field], current[field]), easing / (next.time - current.time));
  if (next === current) return scale(subtract(current[field], previous[field]), easing / (current.time - previous.time));
  return scale(subtract(next[field], previous[field]), easing / (next.time - previous.time));
}

function getCameraTarget(time, pathTarget, rotationTime) {
  if (time >= 2 && time <= 5.5) {
    const progress = Math.min(1, Math.max(0, (time - 2) / 3));
    return stemPoint(progress);
  }
  if (time > 10) {
    return rotateAroundY(HEAD_CENTER, getFlowerTwirlAngle(rotationTime));
  }
  return pathTarget;
}

function rotateAroundY(point, angle) {
  return {
    x: point.x * Math.cos(angle) + point.z * Math.sin(angle),
    y: point.y,
    z: -point.x * Math.sin(angle) + point.z * Math.cos(angle),
  };
}

function add(first, second) {
  return { x: first.x + second.x, y: first.y + second.y, z: first.z + second.z };
}

function subtract(first, second) {
  return { x: first.x - second.x, y: first.y - second.y, z: first.z - second.z };
}

function scale(vector, amount) {
  return { x: vector.x * amount, y: vector.y * amount, z: vector.z * amount };
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return scale(vector, 1 / length);
}
