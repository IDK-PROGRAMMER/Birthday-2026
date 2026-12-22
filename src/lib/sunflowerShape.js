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
const CLOSED_BUD_RADIUS = HEAD_RADIUS * 0.4;
const STEM_LENGTH = HEAD_RADIUS * 4;
const STEM_RADIUS = HEAD_RADIUS * 0.03;
const STEM_CURVE = STEM_RADIUS * 2;
const PETAL_COUNTS = [
  ...Array(12).fill(Math.floor(11100 / 21) + 1),
  ...Array(9).fill(Math.floor(11100 / 21)),
];

/** Return a repeatable set of surface points for a layered sunflower. */
export function createSunflowerShape(seed = 1) {
  const random = createRandom(seed);
  const points = [];

  addPetals(points, random);
  addDisc(points);
  addStem(points, random);
  addLeaves(points, random);
  addSepals(points, random);

  return points.map((point, index) => ({
    ...point,
    language: index % LANGUAGE_COUNT,
  }));
}

function addPetals(points, random) {
  let petalNumber = 0;

  PETAL_LAYERS.forEach((layer, layerIndex) => {
    const pointsPerPetal = PETAL_COUNTS.slice(
      petalNumber,
      petalNumber + layer.count,
    );

    pointsPerPetal.forEach((pointCount, layerPetalIndex) => {
      const variation = 0.94 + random() * 0.12;
      const angle = layer.baseAngle + (layerPetalIndex / layer.count) * Math.PI * 2;
      const twist = (random() * 2 - 1) * 0.1;
      addLeafSurface({
        points,
        pointCount,
        random,
        angle,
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
        petalNumber,
        jitter: 0.002,
      });
      petalNumber += 1;
    });

    if (layerIndex === 0) petalNumber = layer.count;
  });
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
      closedPosition: {
        x: radius * Math.cos(angle) * 0.15,
        y: 0.55 + radius * Math.sin(angle) * 0.15,
        z: radius * Math.sin(angle) * 0.15,
        w: 0,
      },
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
        closedPosition: { x: centerX + radialX, y: -0.18 - u * STEM_LENGTH, z: radialZ, w: 0 },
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
    const closedPose = part === 'petal'
      ? getClosedPetalPose(angle, u, v, petalNumber)
      : { position: { ...position, w: 0 }, direction, normal };

    points.push({
      position,
      closedPosition: closedPose.position,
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

function getClosedPetalPose(angle, u, v, petalNumber) {
  const radialShape = Math.sqrt(Math.max(0, 1 - ((u - 0.45) / 0.55) ** 2));
  const radius = CLOSED_BUD_RADIUS * radialShape;
  const around = angle + v * 0.25;
  const bloomDelay = 6 + (petalNumber < 13 ? 0 : 0.15 + ((petalNumber - 13) / 7) * 1.2)
    + stableVariation(petalNumber + 1901) * 0.15;

  return {
    position: {
      x: radius * Math.cos(around),
      y: -0.28 + u * 1.85,
      z: radius * Math.sin(around),
      w: bloomDelay,
    },
    direction: { x: 0, y: 1, z: 0 },
    normal: { x: Math.cos(around), y: 0, z: Math.sin(around) },
  };
}

function stableVariation(value) {
  const sample = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return sample - Math.floor(sample);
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
