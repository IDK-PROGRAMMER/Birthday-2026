import { BUILD_TIMING } from './buildTiming.js';

const LANGUAGE_COUNT = 118;
const GOLDEN_ANGLE = (137.5 * Math.PI) / 180;
export const HAPPY_PETAL_INDEX = 0;
export const STEM_BEND = {
  bendAzimuthDegrees: 35,
  tipAngleFromVerticalDegrees: 32,
  headPitchDownDegrees: 5,
  straightFraction: 0.3,
  neckBlendStartFraction: 0.92,
  neckBlendFullFraction: 0.96,
  neckBlendEndFraction: 0.995,
  neckBlendStrength: 0.18,
  leafAnglesDegrees: [35, 215, 35],
  leafPitchDegrees: 35,
  leafStemPositions: [0.2, 0.38, 0.55],
  leafLengthHeadRadiusFraction: 0.6,
};
const PETAL_LAYERS = [
  { count: 13, baseAngle: 0, length: 1.45, width: 0.43, rise: 0.22 },
  { count: 8, baseAngle: Math.PI / 13, length: 1.12, width: 0.37, rise: 0.31 },
];

const PART_COUNTS = {
  petal: 11100,
  disc: 3300,
  stem: 2640,
  leaf: 3960,
  sepal: 1000,
};

const PETAL_BASE_RADIUS = 0.54;
const HEAD_RADIUS = PETAL_BASE_RADIUS + PETAL_LAYERS[0].length;
const STEM_LENGTH = HEAD_RADIUS * 2 * 1.4;
const STEM_RADIUS = HEAD_RADIUS * 0.03;
export const PETAL_COUNTS = [100, ...Array(20).fill(550)];
const STEM_CURVE_DATA = createStemCurveData();

const HEAD_FRAME = createHeadFrame();
/** Seeded hinge and motion data shared by the shader's 21 petal instances. */
export const PETALS = createPetalData().map((petal) => ({
  ...petal,
  hinge: transformHeadPoint(petal.hinge),
  axis: normalize(transformHeadVector(petal.axis)),
}));

/** Return a repeatable set of surface points for a layered sunflower. */
export function createSunflowerShape(seed = 1) {
  const random = createRandom(seed);
  const points = [];
  const petals = createPetalData(seed);

  addPetals(points, random, petals);
  addDisc(points);
  addStem(points, random);
  addLeaves(points, random);
  addSepals(points, random);

  return points.map((point, index) => {
    const transformed = point.part === 'stem' || point.part === 'leaf'
      ? point
      : transformHeadSurface(point);
    return {
      ...transformed,
      language: index % LANGUAGE_COUNT,
    };
  });
}

function addPetals(points, random, petals) {
  petals.forEach((petal) => {
    const layer = PETAL_LAYERS[petal.layerIndex];
    const pointCount = PETAL_COUNTS[petal.petalNumber];
    const variation = 0.94 + random() * 0.12;
    const twist = (random() * 2 - 1) * 0.1;
    addLeafSurface({
      points,
      pointCount,
      random,
      angle: petal.angle,
      base: { x: 0, y: 0, z: 0 },
      baseRadius: PETAL_BASE_RADIUS,
      length: layer.length * variation,
      width: layer.width * variation,
      rise: layer.rise,
      curl: 0.11 * variation,
      twist,
      cup: 0.12,
      bowl: 0.14,
      part: 'petal',
      petalNumber: petal.petalNumber,
      jitter: petal.petalNumber === HAPPY_PETAL_INDEX ? 0 : 0.002,
    });
  });
}

export function createPetalData(seed = 1) {
  const geometryRandom = createRandom(seed);
  const motionRandom = createRandom(`${seed}:petals`);
  const petalRecords = [];
  const ranksByLayer = PETAL_LAYERS.map(({ count }) => goldenAngleRanks(count));
  let petalNumber = 0;

  PETAL_LAYERS.forEach((layer, layerIndex) => {
    for (let layerPetalIndex = 0; layerPetalIndex < layer.count; layerPetalIndex += 1) {
      const variation = 0.94 + geometryRandom() * 0.12;
      const twist = (geometryRandom() * 2 - 1) * 0.1;
      const angle = layer.baseAngle + (layerPetalIndex / layer.count) * Math.PI * 2;
      const layerRank = ranksByLayer[layerIndex][layerPetalIndex];
      const radial = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
      const axis = normalize({ x: -radial.y, y: radial.x, z: 0 });
      const nearestOuterIndex = layerIndex === 0
        ? petalNumber
        : Math.round(angle / (Math.PI * 2 / PETAL_LAYERS[0].count)) % PETAL_LAYERS[0].count;
      const nominalOpenAngle = layerIndex === 0 ? 70 : 42;
      const nominalClosedAngle = layerIndex === 0 ? 30 : 15;
      const openLength = layer.length * variation;
      const closedLength = HEAD_RADIUS * (layerIndex === 0 ? 0.7 : 0.45);
      const closedBaseRadius = HEAD_RADIUS * (layerIndex === 0 ? 0.3 : 0.21);
      const openBaseRadius = PETAL_BASE_RADIUS;
      const closedKappa = layerIndex === 0
        ? radians(82) / closedLength
        : solveInnerCurvature(nominalClosedAngle, closedLength, closedBaseRadius, HEAD_RADIUS * 0.02);
      const delayJitter = randomBetween(motionRandom, -0.15, 0.15);
      const delayBase = layerIndex === 0 ? 6 : 7.15;

      petalRecords.push({
        petalNumber,
        layer: layerIndex === 0 ? 'outer' : 'inner',
        layerIndex,
        layerRank,
        angle,
        hinge: {
          x: openBaseRadius * radial.x,
          y: openBaseRadius * radial.y,
          z: 0,
        },
        axis,
        closedAngle: radians(nominalClosedAngle),
        openAngle: radians(nominalOpenAngle + randomBetween(motionRandom, -4, 4)),
        delay: Math.max(6.05, delayBase + layerRank * 0.05 + delayJitter),
        delayBase,
        delayJitter,
        speed: randomBetween(motionRandom, 0.9, 1.1),
        outerIndex: nearestOuterIndex,
        length: openLength,
        width: layer.width * variation,
        twist,
        curl: 0.11 * variation,
        openBaseRadius,
        closedBaseRadius,
        closedLength,
        closedKappa,
        openKappa: radians(-10) / openLength,
      });
      for (let pointIndex = 0; pointIndex < PETAL_COUNTS[petalNumber]; pointIndex += 1) geometryRandom();
      petalNumber += 1;
    }
  });

  PETAL_LAYERS.forEach((_, layerIndex) => {
    const rankedPetals = petalRecords.filter(({ layerIndex: petalLayer }) => petalLayer === layerIndex)
      .sort((first, second) => first.layerRank - second.layerRank);
    let previousDelay = -Infinity;
    rankedPetals.forEach((petal) => {
      petal.delay = Math.max(
        6.05,
        petal.delayBase + petal.layerRank * 0.05 + petal.delayJitter,
        previousDelay + 0.001,
      );
      delete petal.delayBase;
      delete petal.delayJitter;
      previousDelay = petal.delay;
    });
  });

  return petalRecords;
}

export function getPetalAngleAt(petals, petalNumber, elapsed, u, breathing = 0) {
  const petal = petals[petalNumber];
  const progress = easeInOutCubic(clampUnit(
    ((elapsed - petal.delay - 0.35 * u) * petal.speed) / 2.2,
  ));
  const curled = radians(12) * u ** 2 * progress * (1 - progress);
  let angle = petal.closedAngle + (petal.openAngle - petal.closedAngle) * progress + curled + breathing;

  if (petal.layerIndex === 1) {
    const outerAngle = getPetalAngleAt(petals, petal.outerIndex, elapsed, u, breathing);
    angle = Math.min(angle, outerAngle - radians(6));
  }

  return angle;
}

export function evaluatePetalArc(base, axis, radial, theta0, kappa, distance) {
  const phi = theta0 - kappa * distance;
  let alongDistance;
  let radialDistance;
  if (Math.abs(kappa) < 0.0001) {
    alongDistance = distance * Math.cos(theta0);
    radialDistance = distance * Math.sin(theta0);
  } else {
    alongDistance = (Math.sin(theta0) - Math.sin(phi)) / kappa;
    radialDistance = (Math.cos(phi) - Math.cos(theta0)) / kappa;
  }

  return addVectors(
    addVectors(base, scaleVector(axis, alongDistance)),
    scaleVector(radial, radialDistance),
  );
}

export function getPetalArcTangent(axis, radial, theta) {
  return normalize(addVectors(scaleVector(axis, Math.cos(theta)), scaleVector(radial, Math.sin(theta))));
}

export function stemPoint(t) {
  const progress = clampUnit(t);
  return sampleStemPosition(STEM_CURVE_DATA.samples, progress);
}

export function stemTangent(t) {
  const progress = clampUnit(t);
  const baseDirection = getProfileDirection(progress);
  const blend = getNeckBlend(progress);
  if (blend === 0) return baseDirection;
  const position = stemPoint(progress);
  const toHead = normalize(subtractVectors(STEM_CURVE_DATA.endpoint, position));
  return normalize(addVectors(scaleVector(baseDirection, 1 - blend), scaleVector(toHead, blend)));
}

export function getHeadFrame() {
  return {
    center: { ...HEAD_FRAME.center },
    normal: { ...HEAD_FRAME.normal },
  };
}

export function getStemLength() {
  return STEM_LENGTH;
}

export function getHeadDiameter() {
  return HEAD_RADIUS * 2;
}

function addDisc(points) {
  const discRadius = HEAD_RADIUS * 0.3;

  for (let index = 0; index < PART_COUNTS.disc; index += 1) {
    const progress = (index + 0.5) / PART_COUNTS.disc;
    const radius = discRadius * progress ** 1.35;
    const angle = index * GOLDEN_ANGLE;
    const bowl = -0.12 * Math.sqrt(Math.max(0, 1 - (radius / discRadius) ** 2));
    const edgeSlope = (0.12 * radius) / (discRadius ** 2 * Math.sqrt(Math.max(0.0004, 1 - (radius / discRadius) ** 2)));

    points.push({
      position: { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: bowl },
      direction: normalize({ x: -Math.sin(angle), y: Math.cos(angle), z: 0 }),
      normal: normalize({ x: -edgeSlope * Math.cos(angle), y: -edgeSlope * Math.sin(angle), z: 1 }),
      closedDirection: normalize({ x: -Math.sin(angle), y: 0, z: Math.cos(angle) }),
      closedNormal: normalize({ x: Math.cos(angle), y: 0, z: Math.sin(angle) }),
      part: 'disc',
      startTime: getArrivalStartTime('disc', radius / discRadius),
      u: radius / discRadius,
      v: ((angle / (Math.PI * 2)) % 1) * 2 - 1,
      petalNumber: -1,
      featured: false,
    });
  }
}

function addStem(points, random) {
  const aroundCount = 24;
  const alongCount = PART_COUNTS.stem / aroundCount;

  for (let alongIndex = 0; alongIndex < alongCount; alongIndex += 1) {
    for (let aroundIndex = 0; aroundIndex < aroundCount; aroundIndex += 1) {
      const u = clampUnit((alongIndex + 0.5 + randomBetween(random, -0.08, 0.08)) / alongCount);
      const v = (aroundIndex / aroundCount) * 2 - 1;
      const angle = v * Math.PI;
      const tangent = stemTangent(u);
      const side = normalize(crossProduct(tangent, { x: 0, y: 0, z: 1 }));
      const normal = normalize(crossProduct(tangent, side));
      const center = stemPoint(u);
      const radius = STEM_RADIUS * (1 + 2 / 3 * smoothstep(0.85, 1, u));
      const radial = addVectors(scaleVector(side, radius * Math.cos(angle)), scaleVector(normal, radius * Math.sin(angle)));

      points.push({
        position: addVectors(center, radial),
        direction: tangent,
        normal: normalize(addVectors(scaleVector(side, Math.cos(angle)), scaleVector(normal, Math.sin(angle)))),
        closedDirection: tangent,
        closedNormal: normalize(addVectors(scaleVector(side, Math.cos(angle)), scaleVector(normal, Math.sin(angle)))),
        part: 'stem',
        startTime: getArrivalStartTime('stem', u),
        u,
        v,
        petalNumber: -1,
      });
    }
  }
}

function addLeaves(points, random) {
  const leaves = [
    { stemT: STEM_BEND.leafStemPositions[0], length: HEAD_RADIUS * STEM_BEND.leafLengthHeadRadiusFraction, width: 0.36 },
    { stemT: STEM_BEND.leafStemPositions[1], length: HEAD_RADIUS * STEM_BEND.leafLengthHeadRadiusFraction, width: 0.38 },
    { stemT: STEM_BEND.leafStemPositions[2], length: HEAD_RADIUS * STEM_BEND.leafLengthHeadRadiusFraction, width: 0.34 },
  ];
  const pointCount = PART_COUNTS.leaf / leaves.length;

  leaves.forEach((leaf, index) => {
    const azimuth = radians(STEM_BEND.leafAnglesDegrees[index]);
    const outward = { x: Math.cos(azimuth), y: 0, z: Math.sin(azimuth) };
    const direction = normalize(addVectors(
      scaleVector(outward, Math.cos(radians(STEM_BEND.leafPitchDegrees))),
      { x: 0, y: Math.sin(radians(STEM_BEND.leafPitchDegrees)), z: 0 },
    ));
    const side = normalize(crossProduct({ x: 0, y: 1, z: 0 }, direction));
    const normal = normalize(crossProduct(direction, side));
    const base = stemPoint(leaf.stemT);
    const transform = (vector, isPoint = false) => {
      const mapped = addVectors(
        addVectors(scaleVector(direction, vector.x), scaleVector(side, vector.y)),
        scaleVector(normal, vector.z),
      );
      return isPoint ? addVectors(base, mapped) : mapped;
    };
    addLeafSurface({
      points,
      pointCount,
      random,
      angle: 0,
      base: { x: 0, y: 0, z: 0 },
      baseRadius: 0,
      length: leaf.length,
      width: leaf.width,
      rise: 0,
      curl: 0.08,
      twist: (random() * 2 - 1) * 0.06,
      cup: 0.035,
      bowl: 0,
      part: 'leaf',
      petalNumber: -1,
      leafNumber: index,
      jitter: 0.003,
      transform,
    });
  });
}

function addSepals(points, random) {
  const sepalCount = 13;
  const pointsPerSepal = [
    ...Array(12).fill(77),
    76,
  ];

  pointsPerSepal.forEach((pointCount, index) => {
    const angle = (index / sepalCount) * Math.PI * 2;
    addLeafSurface({
      points,
      pointCount,
      random,
      angle,
      base: { x: 0, y: 0, z: -0.17 },
      baseRadius: 0.32,
      length: 0.78 + random() * 0.08,
      width: 0.18,
      rise: -0.025,
      curl: 0.03,
      twist: (random() * 2 - 1) * 0.04,
      cup: 0.025,
      bowl: 0,
      part: 'sepal',
      petalNumber: -1,
      jitter: 0.003,
    });
  });
}

function addLeafSurface({
  points,
  pointCount,
  random,
  angle,
  base,
  baseRadius,
  length,
  width,
  rise,
  curl,
  twist,
  cup,
  bowl,
  part,
  petalNumber,
  leafNumber = -1,
  jitter,
  transform = null,
}) {
  const rowCount = Math.ceil(Math.sqrt(pointCount));
  const sideCount = Math.ceil(pointCount / rowCount);

  for (let index = 0; index < pointCount; index += 1) {
    const u = clampUnit(
      (Math.floor(index / sideCount) + 0.5 + randomBetween(random, -jitter, jitter)) / rowCount,
    );
    const rowStart = Math.floor(index / sideCount) * sideCount;
    const rowLength = Math.min(sideCount, pointCount - rowStart);
    const v = ((index - rowStart + 0.5) / rowLength) * 2 - 1;
    const widthAtU = pointedWidth(u);
    const petalLength = length * u - curl * smoothstep(0.78, 1, u);
    const across = v * width * widthAtU;
    const twistedAcross = across * Math.cos(twist * u);
    const radialDistance = baseRadius + petalLength;
    const bowlDepth = bowl * (radialDistance / HEAD_RADIUS) ** 2;
    const z = base.z + rise * Math.sin(u * Math.PI * 0.72)
      + across * Math.sin(twist * u) + cup * v ** 2 * Math.sin(Math.PI * u) + bowlDepth;
    const tangentX = Math.cos(angle) * length - Math.sin(angle) * widthAtU * width * 0.12;
    const tangentY = Math.sin(angle) * length + Math.cos(angle) * widthAtU * width * 0.12;
    const acrossDistance = width * widthAtU;
    const dzDu = rise * Math.PI * 0.72 * Math.cos(u * Math.PI * 0.72)
      + cup * v ** 2 * Math.PI * Math.cos(Math.PI * u)
      + (2 * bowl * radialDistance * length) / HEAD_RADIUS ** 2;
    const dzDv = width * widthAtU * Math.sin(twist * u)
      + 2 * cup * v * Math.sin(Math.PI * u);
    const normal = surfaceNormal(
      { x: length * Math.cos(angle), y: length * Math.sin(angle), z: dzDu },
      { x: acrossDistance * -Math.sin(angle), y: acrossDistance * Math.cos(angle), z: dzDv },
    );

    const position = {
        x: base.x + (baseRadius + petalLength) * Math.cos(angle) - twistedAcross * Math.sin(angle),
        y: base.y + (baseRadius + petalLength) * Math.sin(angle) + twistedAcross * Math.cos(angle),
        z,
      };
    const direction = normalize({ x: tangentX, y: tangentY, z: rise * Math.PI * 0.72 * Math.cos(u * Math.PI * 0.72) });
    const mappedPosition = transform ? transform(position, true) : position;
    const mappedDirection = transform ? normalize(transform(direction)) : direction;
    const mappedNormal = transform ? normalize(transform(normal)) : normal;

    points.push({
      position: mappedPosition,
      direction: mappedDirection,
      normal: mappedNormal,
      closedDirection: mappedDirection,
      closedNormal: mappedNormal,
      part,
      startTime: getArrivalStartTime(part, u),
      u,
      v,
      petalNumber,
      featured: petalNumber === HAPPY_PETAL_INDEX,
      leafNumber,
    });
  }
}

function getArrivalStartTime(part, u) {
  if (part === 'stem') return BUILD_TIMING.stemStart + u * (BUILD_TIMING.stemEnd - BUILD_TIMING.stemStart);
  if (part === 'leaf') return BUILD_TIMING.leafStarts[0] + u * (BUILD_TIMING.leafEnd - BUILD_TIMING.leafStarts[0]);
  if (part === 'disc') return BUILD_TIMING.discStart + u * (BUILD_TIMING.discEnd - BUILD_TIMING.discStart);
  if (part === 'petal') return BUILD_TIMING.petalStart + u * (BUILD_TIMING.petalEnd - BUILD_TIMING.petalStart);
  return BUILD_TIMING.discStart + u * (BUILD_TIMING.discEnd - BUILD_TIMING.discStart);
}

function surfaceNormal(along, across) {
  return normalize({
    x: along.y * across.z - along.z * across.y,
    y: along.z * across.x - along.x * across.z,
    z: along.x * across.y - along.y * across.x,
  });
}

function pointedWidth(u) {
  if (u <= 0 || u >= 1) return 0;
  const raw = u * (1 - u) ** 1.5;
  const maximum = 0.4 * 0.6 ** 1.5;
  return raw / maximum;
}

function smoothstep(start, end, value) {
  const progress = clampUnit((value - start) / (end - start));
  return progress * progress * (3 - 2 * progress);
}

function createHeadFrame() {
  const azimuth = radians(STEM_BEND.bendAzimuthDegrees);
  const pitch = radians(STEM_BEND.headPitchDownDegrees);
  const normal = {
    x: Math.cos(azimuth) * Math.cos(pitch),
    y: -Math.sin(pitch),
    z: Math.sin(azimuth) * Math.cos(pitch),
  };
  const xAxis = { x: Math.sin(azimuth), y: 0, z: -Math.cos(azimuth) };
  const yAxis = normalize(crossProduct(normal, xAxis));

  return {
    center: stemPoint(1),
    normal,
    xAxis,
    yAxis,
    zAxis: scaleVector(yAxis, -1),
  };
}

function transformHeadPoint(point) {
  return addVectors(HEAD_FRAME.center, transformHeadVector(point));
}

function transformHeadVector(vector) {
  // Convert the original XY surface into a head-local frame with its normal on +Y.
  const headLocal = { x: vector.x, y: vector.z, z: -vector.y };
  return addVectors(
    addVectors(scaleVector(HEAD_FRAME.xAxis, headLocal.x), scaleVector(HEAD_FRAME.normal, headLocal.y)),
    scaleVector(HEAD_FRAME.zAxis, headLocal.z),
  );
}

function transformHeadSurface(point) {
  return {
    ...point,
    position: transformHeadPoint(point.position),
    direction: normalize(transformHeadVector(point.direction)),
    normal: normalize(transformHeadVector(point.normal)),
    closedDirection: normalize(transformHeadVector(point.closedDirection)),
    closedNormal: normalize(transformHeadVector(point.closedNormal)),
  };
}

function createStemCurveData() {
  const forward = {
    x: Math.cos(radians(STEM_BEND.bendAzimuthDegrees)),
    y: 0,
    z: Math.sin(radians(STEM_BEND.bendAzimuthDegrees)),
  };
  const sampleCount = 2048;
  const integrate = (target) => {
    const samples = [{ t: 0, position: { x: 0, y: 0, z: 0 } }];
    let previousDirection = getProfileDirection(0);
    for (let index = 1; index <= sampleCount; index += 1) {
      const t = index / sampleCount;
      const previousPosition = samples[index - 1].position;
      const baseDirection = getProfileDirection(t);
      const blend = target ? getNeckBlend(t) : 0;
      const towardTarget = blend > 0 ? normalize(subtractVectors(target, previousPosition)) : baseDirection;
      const direction = normalize(addVectors(
        scaleVector(baseDirection, 1 - blend),
        scaleVector(towardTarget, blend),
      ));
      const step = STEM_LENGTH / sampleCount;
      const position = addVectors(previousPosition, scaleVector(addVectors(previousDirection, direction), step * 0.5));
      samples.push({ t, position });
      previousDirection = direction;
    }
    return samples;
  };
  let endpoint = integrate(null).at(-1).position;
  for (let iteration = 0; iteration < 5; iteration += 1) endpoint = integrate(endpoint).at(-1).position;
  const samples = integrate(endpoint);
  endpoint = samples.at(-1).position;

  return {
    forward,
    endpoint,
    samples,
  };
}

function sampleStemPosition(samples, t) {
  const scaled = t * (samples.length - 1);
  const index = Math.min(samples.length - 2, Math.floor(scaled));
  const blend = scaled - index;
  return addVectors(
    samples[index].position,
    scaleVector(subtractVectors(samples[index + 1].position, samples[index].position), blend),
  );
}

function getProfileDirection(t) {
  const normalized = clampUnit((t - STEM_BEND.straightFraction) / (1 - STEM_BEND.straightFraction));
  const easing = normalized * normalized * (3 - 2 * normalized);
  const angle = radians(STEM_BEND.tipAngleFromVerticalDegrees) * easing;
  const azimuth = radians(STEM_BEND.bendAzimuthDegrees);
  return {
    x: Math.sin(angle) * Math.cos(azimuth),
    y: Math.cos(angle),
    z: Math.sin(angle) * Math.sin(azimuth),
  };
}

function getNeckBlend(t) {
  const start = smoothstep(STEM_BEND.neckBlendStartFraction, STEM_BEND.neckBlendFullFraction, t);
  const end = 1 - smoothstep(STEM_BEND.neckBlendEndFraction, 1, t);
  return STEM_BEND.neckBlendStrength * start * end;
}

function solveInnerCurvature(thetaDegrees, length, baseRadius, targetRadius) {
  const theta = radians(thetaDegrees);
  let low = radians(thetaDegrees * 2 + 0.1);
  let high = radians(160);
  for (let iteration = 0; iteration < 64; iteration += 1) {
    const totalTurn = (low + high) * 0.5;
    const curvature = totalTurn / length;
    const tipRadius = baseRadius + (Math.cos(theta - totalTurn) - Math.cos(theta)) / curvature;
    if (tipRadius > targetRadius) low = totalTurn;
    else high = totalTurn;
  }
  return ((low + high) * 0.5) / length;
}

function addVectors(first, second) {
  return { x: first.x + second.x, y: first.y + second.y, z: first.z + second.z };
}

function subtractVectors(first, second) {
  return { x: first.x - second.x, y: first.y - second.y, z: first.z - second.z };
}

function scaleVector(vector, scalar) {
  return { x: vector.x * scalar, y: vector.y * scalar, z: vector.z * scalar };
}

function clampUnit(value) {
  return Math.min(1, Math.max(0, value));
}

function normalize(vector) {
  const magnitude = Math.hypot(vector.x, vector.y, vector.z);
  return { x: vector.x / magnitude, y: vector.y / magnitude, z: vector.z / magnitude };
}

function radians(degrees) {
  return (degrees * Math.PI) / 180;
}

function goldenAngleRanks(count) {
  const order = Array.from({ length: count }, (_, index) => index)
    .sort((first, second) => (
      ((first * GOLDEN_ANGLE) % (Math.PI * 2)) - ((second * GOLDEN_ANGLE) % (Math.PI * 2))
    ));
  const ranks = Array(count);
  order.forEach((petalIndex, rank) => { ranks[petalIndex] = rank; });
  return ranks;
}

function easeInOutCubic(value) {
  return value < 0.5 ? 4 * value ** 3 : 1 - ((-2 * value + 2) ** 3) / 2;
}

function crossProduct(first, second) {
  return {
    x: first.y * second.z - first.z * second.y,
    y: first.z * second.x - first.x * second.z,
    z: first.x * second.y - first.y * second.x,
  };
}

function randomBetween(random, minimum, maximum) {
  return minimum + random() * (maximum - minimum);
}

function createRandom(seed) {
  let state = typeof seed === 'number' ? seed >>> 0 : hashString(String(seed));
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}
