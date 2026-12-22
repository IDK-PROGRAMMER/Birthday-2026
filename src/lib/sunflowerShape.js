const LANGUAGE_COUNT = 118;
const GOLDEN_ANGLE = (137.5 * Math.PI) / 180;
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
const STEM_LENGTH = HEAD_RADIUS * 4;
const STEM_RADIUS = HEAD_RADIUS * 0.03;
const STEM_CURVE = STEM_RADIUS * 2;
const PETAL_COUNTS = [
  ...Array(12).fill(Math.floor(11100 / 21) + 1),
  ...Array(9).fill(Math.floor(11100 / 21)),
];

/** Seeded hinge and motion data shared by the shader's 21 petal instances. */
export const PETALS = createPetalData();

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

  return points.map((point, index) => ({
    ...point,
    language: index % LANGUAGE_COUNT,
  }));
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
      jitter: 0.002,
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
      const nominalClosedAngle = layerIndex === 0 ? 14 : 8;
      const delayJitter = randomBetween(motionRandom, -0.15, 0.15);
      const delayBase = layerIndex === 0 ? 6 : 7.15;

      petalRecords.push({
        petalNumber,
        layer: layerIndex === 0 ? 'outer' : 'inner',
        layerIndex,
        layerRank,
        angle,
        hinge: {
          x: PETAL_BASE_RADIUS * radial.x,
          y: PETAL_BASE_RADIUS * radial.y - 0.09,
          z: 0,
        },
        axis,
        closedAngle: radians(nominalClosedAngle),
        openAngle: radians(nominalOpenAngle + randomBetween(motionRandom, -4, 4)),
        delay: delayBase + layerRank * 0.05 + delayJitter,
        delayBase,
        delayJitter,
        speed: randomBetween(motionRandom, 0.9, 1.1),
        outerIndex: nearestOuterIndex,
        length: layer.length * variation,
        width: layer.width * variation,
        twist,
        curl: 0.11 * variation,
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

export function rotatePointAroundHinge(point, hinge, axis, angle) {
  const offset = { x: point.x - hinge.x, y: point.y - hinge.y, z: point.z - hinge.z };
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const axisDotOffset = dot(axis, offset);
  const cross = crossProduct(axis, offset);

  return {
    x: hinge.x + offset.x * cosine + cross.x * sine + axis.x * axisDotOffset * (1 - cosine),
    y: hinge.y + offset.y * cosine + cross.y * sine + axis.y * axisDotOffset * (1 - cosine),
    z: hinge.z + offset.z * cosine + cross.z * sine + axis.z * axisDotOffset * (1 - cosine),
  };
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
      const centerX = stemCenterX(u);
      const radialX = STEM_RADIUS * Math.cos(angle);
      const radialZ = STEM_RADIUS * Math.sin(angle);
      const slopeX = STEM_CURVE * 2 * Math.PI * Math.cos(2 * Math.PI * u);

      points.push({
        position: {
          x: centerX + radialX,
          y: -0.18 - u * STEM_LENGTH,
          z: radialZ,
        },
        direction: normalize({ x: slopeX, y: -STEM_LENGTH, z: 0 }),
        normal: normalize({ x: Math.cos(angle), y: 0, z: Math.sin(angle) }),
        closedDirection: normalize({ x: slopeX, y: -STEM_LENGTH, z: 0 }),
        closedNormal: normalize({ x: Math.cos(angle), y: 0, z: Math.sin(angle) }),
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
    { angle: 0.36, stemU: 0.24, length: 1.72, width: 0.47, lift: 0.15 },
    { angle: Math.PI - 0.4, stemU: 0.52, length: 1.95, width: 0.52, lift: 0.18 },
    { angle: 0.48, stemU: 0.76, length: 1.58, width: 0.44, lift: 0.12 },
  ];
  const pointCount = PART_COUNTS.leaf / leaves.length;

  leaves.forEach((leaf) => {
    addLeafSurface({
      points,
      pointCount,
      random,
      angle: leaf.angle,
      base: { x: stemCenterX(leaf.stemU), y: -0.18 - leaf.stemU * STEM_LENGTH, z: 0 },
      baseRadius: 0,
      length: leaf.length,
      width: leaf.width,
      rise: leaf.lift,
      curl: 0.08,
      twist: (random() * 2 - 1) * 0.06,
      cup: 0.035,
      bowl: 0,
      part: 'leaf',
      petalNumber: -1,
      jitter: 0.003,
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
  jitter,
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
    const closedPose = { direction, normal };

    points.push({
      position,
      direction,
      normal,
      closedDirection: closedPose.direction,
      closedNormal: closedPose.normal ?? normal,
      part,
      startTime: getArrivalStartTime(part, u),
      u,
      v,
      petalNumber,
    });
  }
}

function getArrivalStartTime(part, u) {
  if (part === 'stem') return 2 + (1 - u) * 3;
  if (part === 'leaf') return 3.5 + u * 1.0;
  if (part === 'disc') return 4.25 + u * 0.35;
  if (part === 'petal') return 4.5 + u * 1.1;
  return 4.1 + u * 0.25;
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

function stemCenterX(u) {
  return STEM_CURVE * Math.sin(2 * Math.PI * u);
}

function smoothstep(start, end, value) {
  const progress = clampUnit((value - start) / (end - start));
  return progress * progress * (3 - 2 * progress);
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

function dot(first, second) {
  return first.x * second.x + first.y * second.y + first.z * second.z;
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
