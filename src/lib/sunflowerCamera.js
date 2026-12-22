import { BUILD_TIMING } from './buildTiming.js';
import {
  getHeadDiameter,
  getHeadFrame,
  HAPPY_PETAL_INDEX,
  PETALS,
  STEM_BEND,
  stemPoint,
  createSunflowerShape,
} from './sunflowerShape.js';

export const BUILD_CAMERA = Object.freeze({
  frontScreenFraction: 0.65,
  distanceInHeadDiameters: 1.1,
  sideAzimuthOffsetDegrees: 60,
  upTiltDegrees: 10,
  orbitDegrees: 25,
  followLagSeconds: 0.4,
  groundDistanceInHeadDiameters: 1.35,
  groundScreenFraction: 0.33,
  leafNudgeSeconds: 0.8,
  arrivalEaseSeconds: 0.8,
});
export const ROTATION_SECONDS_PER_TURN = 60;
export const FINAL_SHOT = Object.freeze({
  sweepEndsAt: 14,
  turnSeconds: 4,
  zoomInSeconds: 3.5,
  holdSeconds: 7,
  zoomOutSeconds: 4,
  zoomOutHintDelaySeconds: 0.5,
  zoomInScreenWidthLaptop: 0.7,
  zoomInScreenWidthPhone: 0.85,
  finalHeadWidthLaptop: 0.7,
  finalHeadWidthPhone: 0.9,
  get turnEndsAt() { return this.sweepEndsAt + this.turnSeconds; },
  get zoomInEndsAt() { return this.turnEndsAt + this.zoomInSeconds; },
  get holdEndsAt() { return this.zoomInEndsAt + this.holdSeconds; },
  get zoomOutEndsAt() { return this.holdEndsAt + this.zoomOutSeconds; },
  get hintStartsAt() { return this.zoomOutEndsAt + this.zoomOutHintDelaySeconds; },
});
const CAMERA_REFERENCE_ASPECT = 16 / 9;
const PHONE_DISTANCE_EXPANSION = 0.84;
const HEAD_CENTER = getHeadFrame().center;
const HEAD_DIAMETER = getHeadDiameter();
const FULL_FLOWER_BOUNDS = getFullFlowerBounds();
const BLOOM_CAMERA_KEYFRAMES = [
  makeTargetFrame(7.5, 4.5, { x: 0.28, y: -0.66, z: 0.7 }),
  makeTargetFrame(8.5, 4.1, { x: 0.34, y: -0.47, z: 0.81 }),
  makeTargetFrame(9.5, 3.7, { x: 0.38, y: -0.15, z: 0.9 }),
  makeTargetFrame(9.65, 3.6, { x: 0.4, y: -0.08, z: 0.91 }),
  makeTargetFrame(9.8, 3.5, { x: 0.41, y: 0, z: 0.91 }),
  makeTargetFrame(9.9, 3.4, { x: 0.42, y: 0.04, z: 0.91 }),
  makeOrbitFrame(10, 3.35, 25, 5),
  makeOrbitFrame(14, 3.1, 68, 8),
  makeOrbitFrame(18, 6.4, 68, 12),
];

export const CAMERA_KEYFRAMES = createCameraKeyframes();

export function growthFront(time) {
  if (time <= BUILD_TIMING.stemStart) return stemPoint(0);
  if (time < BUILD_TIMING.stemEnd) {
    const progress = (time - BUILD_TIMING.stemStart) / (BUILD_TIMING.stemEnd - BUILD_TIMING.stemStart);
    const eased = 0.5 * progress + 0.5 * smoothStep(progress);
    return stemPoint(eased);
  }
  const budProgress = clampUnit(
    (time - BUILD_TIMING.stemEnd) / (BUILD_TIMING.budComplete - BUILD_TIMING.stemEnd),
  );
  const easedBudProgress = smoothStep(budProgress);
  return mixPoint(stemPoint(1), HEAD_CENTER, easedBudProgress);
}

export function sampleCameraPath(time, aspect = CAMERA_REFERENCE_ASPECT, rotationTime = time) {
  const pose = time <= BUILD_TIMING.budComplete
    ? sampleBuildCamera(time, aspect)
    : time < BUILD_TIMING.bloomStart
      ? sampleBuildCamera(BUILD_TIMING.budComplete, aspect)
      : time >= FINAL_SHOT.sweepEndsAt
        ? sampleFinalShot(time, aspect)
        : sampleKeyframedCamera(time, aspect, rotationTime);
  return pose;
}

export function getFlowerTwirlAngle(time) {
  const speed = (Math.PI * 2) / ROTATION_SECONDS_PER_TURN;
  const acceleratedTime = Math.max(0, time - 10);
  if (acceleratedTime <= 3) return speed * acceleratedTime ** 2 / 6;
  if (time <= FINAL_SHOT.sweepEndsAt) return speed * (1.5 + acceleratedTime - 3);
  const startAngle = speed * (1.5 + FINAL_SHOT.sweepEndsAt - 13);
  const endAngle = startAngle + speed * FINAL_SHOT.turnSeconds / 2;
  const turnProgress = clampUnit((time - FINAL_SHOT.sweepEndsAt) / FINAL_SHOT.turnSeconds);
  return startAngle + (endAngle - startAngle) * (1 - (1 - turnProgress) ** 2);
}

export function getFinalFlowerAngle() {
  return getFlowerTwirlAngle(FINAL_SHOT.turnEndsAt);
}

export function getFinalPetalFrame(angle = getFinalFlowerAngle()) {
  const petal = PETALS[HAPPY_PETAL_INDEX];
  const headNormal = getHeadFrame().normal;
  const axis = petal.axis;
  const radial = normalize(cross(axis, headNormal));
  const distanceAlong = petal.length * 0.55;
  const phi = petal.openAngle - petal.openKappa * distanceAlong;
  const tangent = normalize(add(scale(headNormal, Math.cos(phi)), scale(radial, Math.sin(phi))));
  const normal = normalize(cross(tangent, axis));
  const alongDistance = Math.abs(petal.openKappa) < 0.0001
    ? distanceAlong * Math.cos(petal.openAngle)
    : (Math.sin(petal.openAngle) - Math.sin(phi)) / petal.openKappa;
  const radialDistance = Math.abs(petal.openKappa) < 0.0001
    ? distanceAlong * Math.sin(petal.openAngle)
    : (Math.cos(phi) - Math.cos(petal.openAngle)) / petal.openKappa;
  const focus = add(petal.hinge, add(scale(headNormal, alongDistance), scale(radial, radialDistance)));
  return {
    normal: rotateAroundY(normal, angle),
    tangent: rotateAroundY(tangent, angle),
    focus: rotateAroundY(focus, angle),
  };
}

export function getFinalCameraDistance(aspect, screenWidthFraction) {
  return getHappyPhraseWidth() / (2 * Math.tan(radians(40) / 2) * aspect * screenWidthFraction);
}

function sampleFinalShot(time, aspect) {
  const sweepPose = sampleKeyframedCamera(FINAL_SHOT.sweepEndsAt, aspect, FINAL_SHOT.sweepEndsAt);
  const frame = getFinalPetalFrame(getFinalFlowerAngle());
  const phone = aspect < 1;
  const zoomWidthFraction = phone ? FINAL_SHOT.zoomInScreenWidthPhone : FINAL_SHOT.zoomInScreenWidthLaptop;
  const zoomDistance = getFinalCameraDistance(aspect, zoomWidthFraction);
  const zoomPose = makePetalPose(frame, zoomDistance, time, 0.0015);
  const finalPose = makeFullFlowerPose(frame, getFullFlowerFitDistance(aspect), time, 0.005);
  let targetPose;
  if (time < FINAL_SHOT.turnEndsAt) {
    const turnProgress = smoothStep((time - FINAL_SHOT.sweepEndsAt) / FINAL_SHOT.turnSeconds);
    const endPose = makePetalPose(frame, getFullHeadFitDistance(aspect), FINAL_SHOT.turnEndsAt, 0.003);
    targetPose = interpolatePoses(sweepPose, endPose, turnProgress);
  } else if (time < FINAL_SHOT.zoomInEndsAt) {
    const progress = smoothStep((time - FINAL_SHOT.turnEndsAt) / FINAL_SHOT.zoomInSeconds);
    const startPose = makePetalPose(frame, getFullHeadFitDistance(aspect), time, 0.003);
    targetPose = interpolatePoses(startPose, zoomPose, progress);
  } else if (time < FINAL_SHOT.holdEndsAt) {
    targetPose = zoomPose;
  } else if (time < FINAL_SHOT.zoomOutEndsAt) {
    const progress = smoothStep((time - FINAL_SHOT.holdEndsAt) / FINAL_SHOT.zoomOutSeconds);
    targetPose = interpolatePoses(zoomPose, finalPose, progress);
  } else {
    targetPose = finalPose;
  }
  return targetPose;
}

function getFullHeadFitDistance(aspect) {
  const halfFovTangent = Math.tan(radians(40) / 2);
  const heightDistance = HEAD_DIAMETER / (2 * halfFovTangent * 0.9);
  const widthDistance = HEAD_DIAMETER / (2 * halfFovTangent * aspect * 0.9);
  return Math.max(heightDistance, widthDistance);
}

function makePetalPose(frame, distance, time, driftFraction) {
  const normal = frame.normal;
  const position = add(frame.focus, scale(normal, distance));
  const cameraUp = normalize(cross(normal, frame.tangent));
  const driftAmount = distance * driftFraction;
  const drift = { x: Math.sin(time * 0.31) * driftAmount, y: Math.sin(time * 0.23) * driftAmount * 0.4, z: Math.cos(time * 0.27) * driftAmount * 0.3 };
  return { position: add(position, drift), lookAt: frame.focus, target: frame.focus, up: cameraUp };
}

function makeFullFlowerPose(frame, distance, time, driftFraction) {
  const angle = getFinalFlowerAngle();
  const target = rotateAroundY(FULL_FLOWER_BOUNDS.center, angle);
  const position = add(target, scale(frame.normal, distance));
  const cameraUp = normalize(cross(frame.normal, frame.tangent));
  const driftAmount = distance * driftFraction;
  const drift = {
    x: Math.sin(time * 0.31) * driftAmount,
    y: Math.sin(time * 0.23) * driftAmount * 0.4,
    z: Math.cos(time * 0.27) * driftAmount * 0.3,
  };
  return { position: add(position, drift), lookAt: target, target, up: cameraUp };
}

export function getFullFlowerFitDistance(aspect) {
  const verticalHalfFov = radians(40) / 2;
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
  const limitingHalfFov = Math.min(verticalHalfFov, horizontalHalfFov);
  return (FULL_FLOWER_BOUNDS.radius / Math.sin(limitingHalfFov)) * 1.1;
}

function getFullFlowerBounds() {
  const positions = createSunflowerShape().map(({ position }) => position);
  let minY = Infinity;
  let maxY = -Infinity;
  let maxRadialDistance = 0;
  positions.forEach(({ x, y, z }) => {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    maxRadialDistance = Math.max(maxRadialDistance, Math.hypot(x, z));
  });
  const center = { x: 0, y: (minY + maxY) / 2, z: 0 };
  return {
    center,
    radius: Math.hypot(maxRadialDistance, (maxY - minY) / 2),
  };
}

function interpolatePoses(first, second, amount) {
  return {
    position: mixPoint(first.position, second.position, amount),
    lookAt: mixPoint(first.lookAt, second.lookAt, amount),
    target: mixPoint(first.target ?? first.lookAt, second.target ?? second.lookAt, amount),
    up: normalize(mixPoint(first.up ?? { x: 0, y: 1, z: 0 }, second.up ?? { x: 0, y: 1, z: 0 }, amount)),
  };
}

function getHappyPhraseWidth() {
  const petal = PETALS[HAPPY_PETAL_INDEX];
  const count = 100;
  const rowCount = 10;
  const acrossCount = 10;
  const u = 0.5;
  const widthAtU = (u * (1 - u) ** 1.5) / (0.4 * 0.6 ** 1.5);
  const cellArea = (petal.length / rowCount) * ((2 * petal.width * widthAtU) / acrossCount);
  const phraseAspect = 3;
  return Math.sqrt(cellArea * phraseAspect) * 2.5 * Math.sqrt(count / 100);
}

function createCameraKeyframes() {
  const existingFrames = [
    makeBuildFrame(0),
    makeBuildFrame(BUILD_TIMING.stemStart),
    makeBuildFrame((BUILD_TIMING.stemStart + BUILD_TIMING.stemEnd) / 2),
    makeBuildFrame(BUILD_TIMING.stemEnd),
    makeBuildFrame(BUILD_TIMING.budComplete),
    makeBuildFrame(BUILD_TIMING.bloomStart),
    makeBuildFrame(BUILD_TIMING.bloomStart + 0.5),
    ...BLOOM_CAMERA_KEYFRAMES,
  ];
  const finalFrame = getFinalPetalFrame();
  const turnPose = makePetalPose(finalFrame, getFullHeadFitDistance(CAMERA_REFERENCE_ASPECT), FINAL_SHOT.turnEndsAt, 0.003);
  const zoomPose = makePetalPose(
    finalFrame,
    getFinalCameraDistance(CAMERA_REFERENCE_ASPECT, FINAL_SHOT.zoomInScreenWidthLaptop),
    FINAL_SHOT.zoomInEndsAt,
    0.0015,
  );
  const finalPose = makeFullFlowerPose(
    finalFrame,
    getFullFlowerFitDistance(CAMERA_REFERENCE_ASPECT),
    FINAL_SHOT.zoomOutEndsAt,
    0.005,
  );
  return [
    ...existingFrames.filter(({ time }) => time < FINAL_SHOT.turnEndsAt),
    makeFrame(FINAL_SHOT.turnEndsAt, turnPose.position, turnPose.lookAt),
    makeFrame(FINAL_SHOT.zoomInEndsAt, zoomPose.position, zoomPose.lookAt),
    makeFrame(FINAL_SHOT.holdEndsAt, zoomPose.position, zoomPose.lookAt),
    makeFrame(FINAL_SHOT.zoomOutEndsAt, finalPose.position, finalPose.lookAt),
  ];
}

function sampleBuildCamera(time, aspect) {
  const clampedTime = Math.max(0, Math.min(BUILD_TIMING.budComplete, time));
  const target = growthFront(clampedTime);
  const buildProgress = clampUnit(
    (clampedTime - BUILD_TIMING.stemStart) / (BUILD_TIMING.budComplete - BUILD_TIMING.stemStart),
  );
  const initialProgress = clampUnit(clampedTime / BUILD_TIMING.stemStart);
  const groundDistance = BUILD_CAMERA.groundDistanceInHeadDiameters;
  const distanceScale = (groundDistance - (groundDistance - BUILD_CAMERA.distanceInHeadDiameters) * smoothStep(initialProgress)) * HEAD_DIAMETER;
  const panDistance = BUILD_CAMERA.distanceInHeadDiameters * HEAD_DIAMETER;
  const distance = clampedTime < BUILD_TIMING.stemStart
    ? distanceScale
    : panDistance;
  const bendAzimuth = radians(STEM_BEND.bendAzimuthDegrees);
  const orbit = radians(BUILD_CAMERA.orbitDegrees) * buildProgress;
  const azimuth = bendAzimuth + radians(BUILD_CAMERA.sideAzimuthOffsetDegrees) - orbit;
  const tilt = radians(BUILD_CAMERA.upTiltDegrees);
  let offset = {
    x: Math.cos(tilt) * Math.cos(azimuth) * distance,
    y: -Math.sin(tilt) * distance,
    z: Math.cos(tilt) * Math.sin(azimuth) * distance,
  };

  if (clampedTime >= BUILD_TIMING.stemStart && clampedTime <= BUILD_TIMING.budComplete) {
    offset = add(offset, leafCameraNudge(clampedTime, distance));
  }

  let frontScreenFraction = BUILD_CAMERA.frontScreenFraction;
  const arrivalStart = BUILD_TIMING.budComplete - BUILD_CAMERA.arrivalEaseSeconds;
  if (clampedTime >= arrivalStart) {
    const arrival = smoothStep((clampedTime - arrivalStart) / (BUILD_TIMING.budComplete - arrivalStart));
    frontScreenFraction = mixNumber(BUILD_CAMERA.frontScreenFraction, 0.5, arrival);
  }
  if (clampedTime < BUILD_TIMING.stemStart) frontScreenFraction = BUILD_CAMERA.groundScreenFraction;
  if (clampedTime >= BUILD_TIMING.budComplete) frontScreenFraction = 0.5;

  const phoneScale = getPhoneScale(aspect);
  const scaledPosition = add(target, scale(offset, phoneScale));
  return makePose(scaledPosition, target, frontScreenFraction, time);
}

function sampleKeyframedCamera(time, aspect, rotationTime) {
  const frame = interpolateKeyframes(CAMERA_KEYFRAMES, time);
  const frameTarget = time > 10
    ? rotateAroundY(HEAD_CENTER, getFlowerTwirlAngle(rotationTime))
    : frame.lookAt;
  const phoneScale = getPhoneScale(aspect);
  const offset = scale(subtract(frame.position, frame.lookAt), phoneScale);
  return makePose(add(frameTarget, offset), frameTarget, 0.5, time);
}

function makePose(position, target, frontScreenFraction, time) {
  const viewDirection = normalize(subtract(target, position));
  const right = normalize(cross(viewDirection, { x: 0, y: 1, z: 0 }));
  const cameraUp = normalize(cross(right, viewDirection));
  const distance = Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z);
  const verticalHalf = distance * Math.tan(radians(40) / 2);
  const screenOffset = (frontScreenFraction * 2 - 1) * verticalHalf;
  const lookAt = subtract(target, scale(cameraUp, screenOffset));
  const driftAmount = distance * 0.005;
  const drift = {
    x: Math.sin(time * 0.53) * driftAmount,
    y: Math.sin(time * 0.37 + 1.2) * driftAmount * 0.65,
    z: Math.cos(time * 0.43) * driftAmount * 0.45,
  };
  return { position: add(position, drift), lookAt, target, frontScreenFraction };
}

function leafCameraNudge(time, distance) {
  const nudge = { x: 0, y: 0, z: 0 };
  const returnProgress = smoothStep(
    (time - BUILD_TIMING.stemEnd) / (BUILD_TIMING.budComplete - BUILD_TIMING.stemEnd),
  );
  const returnScale = 1 - returnProgress;
  STEM_BEND.leafAnglesDegrees.forEach((leafAngle, index) => {
    const start = BUILD_TIMING.leafStarts[index];
    const progress = (time - start) / BUILD_CAMERA.leafNudgeSeconds;
    const amount = Math.exp(-progress * progress) * 0.1 * distance * returnScale;
    const angle = radians(leafAngle);
    nudge.x += Math.cos(angle) * amount;
    nudge.z += Math.sin(angle) * amount;
  });
  return nudge;
}

function makeBuildFrame(time) {
  const aspect = CAMERA_REFERENCE_ASPECT;
  const sampleTime = Math.min(time, BUILD_TIMING.budComplete);
  const pose = sampleBuildCamera(sampleTime, aspect);
  return makeFrame(time, pose.position, growthFront(sampleTime), pose.lookAt);
}

function makeTargetFrame(time, distance, direction) {
  return makeFrame(time, add(HEAD_CENTER, scale(normalize(direction), distance)), HEAD_CENTER);
}

function makeOrbitFrame(time, distance, azimuthDegrees, elevationDegrees) {
  const azimuth = radians(azimuthDegrees);
  const elevation = radians(elevationDegrees);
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
  return {
    position: hermite(frames, index, amount, duration, 'position'),
    lookAt: hermite(frames, index, amount, duration, 'lookAt'),
  };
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
  if (previous === current) return scale(subtract(next[field], current[field]), 1 / (next.time - current.time));
  if (next === current) return scale(subtract(current[field], previous[field]), 1 / (current.time - previous.time));
  return scale(subtract(next[field], previous[field]), 1 / (next.time - previous.time));
}

function getPhoneScale(aspect) {
  const ratio = CAMERA_REFERENCE_ASPECT / Math.max(aspect, 0.01);
  return 1 + (ratio - 1) * PHONE_DISTANCE_EXPANSION;
}

function smoothStep(value) {
  const amount = clampUnit(value);
  return amount * amount * (3 - 2 * amount);
}

function clampUnit(value) {
  return Math.min(1, Math.max(0, value));
}

function radians(degrees) {
  return (degrees * Math.PI) / 180;
}

function mixPoint(first, second, amount) {
  return {
    x: first.x + (second.x - first.x) * amount,
    y: first.y + (second.y - first.y) * amount,
    z: first.z + (second.z - first.z) * amount,
  };
}

function mixNumber(first, second, amount) {
  return first + (second - first) * amount;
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

function cross(first, second) {
  return {
    x: first.y * second.z - first.z * second.y,
    y: first.z * second.x - first.x * second.z,
    z: first.x * second.y - first.y * second.x,
  };
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return scale(vector, 1 / length);
}
