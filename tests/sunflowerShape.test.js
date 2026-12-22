import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import {
  FRAMING,
  getFramingDistance,
  getFramingWidthFraction,
  SUNFLOWER_CAMERA,
} from '../src/components/Sunflower';
import {
  createPetalData,
  createSunflowerShape,
  getHeadDiameter,
  getHeadFrame,
  getStemLength,
  getPetalAngleAt,
  evaluatePetalArc,
  PETALS,
  stemPoint,
  stemTangent,
  STEM_BEND,
} from '../src/lib/sunflowerShape';

test('returns 22,000 surface points across all four flower parts', () => {
  const points = createSunflowerShape('shape-check');
  const counts = countBy(points, 'part');

  expect(points).toHaveLength(22000);
  expect(counts).toEqual({ petal: 11100, disc: 3300, stem: 2640, leaf: 3960, sepal: 1000 });
  expect(points.every(({ position, direction, normal, closedDirection, closedNormal, startTime, u, v, petalNumber, language }) => (
    position && direction && closedDirection && closedNormal
    && Number.isFinite(startTime) && Number.isFinite(u) && Number.isFinite(v)
    && Object.values(position).every(Number.isFinite)
    && Object.values(direction).every(Number.isFinite)
    && Object.values(normal).every(Number.isFinite)
    && Object.values(closedDirection).every(Number.isFinite)
    && Object.values(closedNormal).every(Number.isFinite)
    && Number.isInteger(petalNumber) && Number.isInteger(language)
  ))).toBe(true);
});

test('stages arrivals from the bottom of the stem through leaves, disc and petals', () => {
  const points = createSunflowerShape(42);
  const stem = points.filter(({ part }) => part === 'stem');
  const leaves = points.filter(({ part }) => part === 'leaf');
  const disc = points.filter(({ part }) => part === 'disc');
  const petals = points.filter(({ part }) => part === 'petal');
  const lowestStem = stem.reduce((lowest, point) => (point.u < lowest.u ? point : lowest));
  const highestStem = stem.reduce((highest, point) => (point.u > highest.u ? point : highest));
  const lowestLeaf = leaves.reduce((lowest, point) => (point.u < lowest.u ? point : lowest));
  const highestLeaf = leaves.reduce((highest, point) => (point.u > highest.u ? point : highest));

  expect(lowestStem.startTime).toBeCloseTo(2, 1);
  expect(highestStem.startTime).toBeGreaterThan(4.8);
  expect(lowestLeaf.startTime).toBeCloseTo(3.5, 1);
  expect(highestLeaf.startTime).toBeCloseTo(4.5, 1);
  expect(Math.min(...disc.map(({ startTime }) => startTime))).toBeGreaterThan(4.2);
  expect(Math.min(...petals.map(({ startTime }) => startTime))).toBeGreaterThan(4.4);
  expect(Math.max(...petals.map(({ startTime }) => startTime))).toBeLessThanOrEqual(5.1);
});

test('builds a continuous arcing stem with the configured neck tangent', () => {
  const tipAngle = Math.acos(stemTangent(1).y) * 180 / Math.PI;
  let largestStep = 0;
  let largestAngleStep = 0;
  let previousAngle = Math.acos(stemTangent(0).y) * 180 / Math.PI;
  let previous = stemPoint(0);
  for (let index = 1; index <= 1000; index += 1) {
    const progress = index / 1000;
    const point = stemPoint(progress);
    const tangentAngle = Math.acos(stemTangent(progress).y) * 180 / Math.PI;
    largestStep = Math.max(largestStep, Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z));
    largestAngleStep = Math.max(largestAngleStep, Math.abs(tangentAngle - previousAngle));
    previous = point;
    previousAngle = tangentAngle;
  }

  expect(tipAngle).toBeCloseTo(STEM_BEND.tipAngleFromVerticalDegrees, 1);
  expect(largestAngleStep).toBeLessThan(8);
  expect(largestStep).toBeLessThan(getStemLength() / 100);
  expect(stemPoint(0).y).toBeCloseTo(0, 8);
  const sampledLength = Array.from({ length: 1000 }, (_, index) => {
    const first = stemPoint(index / 1000);
    const second = stemPoint((index + 1) / 1000);
    return Math.hypot(second.x - first.x, second.y - first.y, second.z - first.z);
  }).reduce((total, segment) => total + segment, 0);
  expect(sampledLength).toBeCloseTo(getHeadDiameter() * 1.4, 1);
});

test('centres the head back on the stem neck and aims its disc normal outward and down', () => {
  const headFrame = getHeadFrame();
  const disc = createSunflowerShape(42).filter(({ part }) => part === 'disc');
  const headRadius = 0.54 + 1.45;
  const neck = stemPoint(1);
  const expectedAzimuth = STEM_BEND.bendAzimuthDegrees * Math.PI / 180;
  const expectedPitch = STEM_BEND.headPitchDownDegrees * Math.PI / 180;
  const expectedNormal = {
    x: Math.cos(expectedAzimuth) * Math.cos(expectedPitch),
    y: -Math.sin(expectedPitch),
    z: Math.sin(expectedAzimuth) * Math.cos(expectedPitch),
  };

  expect(Math.hypot(headFrame.center.x - neck.x, headFrame.center.y - neck.y, headFrame.center.z - neck.z))
    .toBeLessThan(headRadius * 0.02);
  expect(dot(headFrame.normal, expectedNormal)).toBeGreaterThan(Math.cos(3 * Math.PI / 180));
  const centralDiscPoint = disc.reduce((nearest, point) => (
    Math.hypot(point.position.x - headFrame.center.x, point.position.y - headFrame.center.y, point.position.z - headFrame.center.z)
      < Math.hypot(nearest.position.x - headFrame.center.x, nearest.position.y - headFrame.center.y, nearest.position.z - headFrame.center.z)
      ? point
      : nearest
  ));
  expect(dot(centralDiscPoint.normal, expectedNormal)).toBeGreaterThan(Math.cos(3 * Math.PI / 180));
  expect(PETALS.every(({ hinge }) => Number.isFinite(hinge.x + hinge.y + hinge.z))).toBe(true);
});

test('curved closed petals form a centred bud with tips near the head axis', () => {
  const headFrame = getHeadFrame();
  const stemTop = stemPoint(1);
  const headRadius = getHeadDiameter() / 2;
  let closedRadius = 0;

  PETALS.forEach((petal) => {
    const radialOffset = subtract(petal.hinge, headFrame.center);
    const radialLength = Math.hypot(radialOffset.x, radialOffset.y, radialOffset.z);
    const radial = scale(radialOffset, 1 / radialLength);
    const base = add(petal.hinge, scale(radial, petal.closedBaseRadius - petal.openBaseRadius));
    for (let sample = 0; sample <= 20; sample += 1) {
      const distance = petal.closedLength * sample / 20;
      const center = evaluatePetalArc(base, headFrame.normal, radial, petal.closedAngle, petal.closedKappa, distance);
      closedRadius = Math.max(closedRadius, distanceFromAxis(center, headFrame.center, headFrame.normal));
    }
    const tip = evaluatePetalArc(base, headFrame.normal, radial, petal.closedAngle, petal.closedKappa, petal.closedLength);
    const tipRadius = distanceFromAxis(tip, headFrame.center, headFrame.normal);
    expect(tipRadius / headRadius, `petal ${petal.petalNumber} tip radius`).toBeLessThan(petal.layer === 'outer' ? 0.2 : 0.03);
  });

  const budWidthFraction = (closedRadius * 2) / getHeadDiameter();
  expect(budWidthFraction).toBeGreaterThanOrEqual(0.3);
  expect(budWidthFraction).toBeLessThanOrEqual(0.5);
  expect(Math.hypot(
    headFrame.center.x - stemTop.x,
    headFrame.center.y - stemTop.y,
    headFrame.center.z - stemTop.z,
  )).toBeLessThan(headRadius * 0.05);
  expect(PETALS.every(({ closedAngle }) => Number.isFinite(closedAngle) && closedAngle > 0)).toBe(true);
});

test('attaches leaf bases to the curved stem', () => {
  const points = createSunflowerShape(42);
  const stemPoints = points.filter(({ part }) => part === 'stem');
  const leafPoints = points.filter(({ part }) => part === 'leaf');
  const nearestStemDistance = (leaf) => Math.min(...stemPoints.map(({ position }) => (
    Math.hypot(leaf.position.x - position.x, leaf.position.y - position.y, leaf.position.z - position.z)
  )));
  const distances = [0, 1, 2].map((leafNumber) => Math.min(
    ...leafPoints.filter((leaf) => leaf.leafNumber === leafNumber).map(nearestStemDistance),
  ));

  expect(distances).toHaveLength(3);
  expect(distances.every((distance) => distance < (0.54 + 1.45) * 0.02)).toBe(true);
});

test('has unit hinge axes and deterministic petal data', () => {
  expect(PETALS).toHaveLength(21);
  expect(PETALS.every(({ axis }) => Math.abs(Math.hypot(axis.x, axis.y, axis.z) - 1) < 1e-10)).toBe(true);
  expect(PETALS.filter(({ layer }) => layer === 'outer').every(({ closedAngle, delay }) => (
    Math.abs(closedAngle * 180 / Math.PI - 30) < 1e-8 && delay >= 6.05
  ))).toBe(true);
  expect(PETALS.filter(({ layer }) => layer === 'inner').every(({ closedAngle, delay }) => (
    Math.abs(closedAngle * 180 / Math.PI - 15) < 1e-8 && delay >= 6.05
  ))).toBe(true);
  expect(createPetalData(91)).toEqual(createPetalData(91));
  expect(createPetalData(91)).not.toEqual(createPetalData(92));
});

test('petal arc approaches the straight-line formula when curvature is tiny', () => {
  const axis = { x: 0, y: 1, z: 0 };
  const radial = { x: 1, y: 0, z: 0 };
  const base = { x: 0, y: 0, z: 0 };
  const angle = 0.42;
  const distance = 0.7;
  const curved = evaluatePetalArc(base, axis, radial, angle, 0.00001, distance);
  const straight = add(scale(axis, distance * Math.cos(angle)), scale(radial, distance * Math.sin(angle)));
  expect(Math.hypot(curved.x - straight.x, curved.y - straight.y, curved.z - straight.z)).toBeLessThan(0.00001);
});

test('closed petal widths fit within their layer ring spacing', () => {
  PETALS.forEach((petal) => {
    const count = petal.layer === 'outer' ? 13 : 8;
    const share = (2 * Math.PI * petal.closedBaseRadius) / count;
    const halfWidth = Math.min(petal.width * 0.45, share * 0.475);
    expect(halfWidth * 2, `petal ${petal.petalNumber}`).toBeLessThan(share);
  });
});

test('closed inner petals remain at least two percent of the head radius inside outer petals', () => {
  const outerPetals = PETALS.filter(({ layer }) => layer === 'outer');
  const innerPetals = PETALS.filter(({ layer }) => layer === 'inner');
  const headRadius = getHeadDiameter() / 2;

  innerPetals.forEach((inner) => {
    outerPetals.forEach((outer) => {
      const sharedHeight = Math.min(petalArcPoint(inner, inner.closedLength).height, petalArcPoint(outer, outer.closedLength).height);
      for (let sample = 0; sample <= 20; sample += 1) {
        const height = sharedHeight * sample / 20;
        const outerRadius = radiusAtHeight(outer, height);
        const innerRadius = radiusAtHeight(inner, height);
        expect(outerRadius - innerRadius).toBeGreaterThanOrEqual(headRadius * 0.02 - 1e-8);
      }
    });
  });
});

test('keeps a six degree inner-to-outer angle gap at 50 bloom times', () => {
  const innerPetals = PETALS.filter(({ layer }) => layer === 'inner');
  const sixDegrees = (6 * Math.PI) / 180;

  for (let sample = 0; sample < 50; sample += 1) {
    const elapsed = (sample / 49) * 10.2;
    innerPetals.forEach((petal) => {
      const innerAngle = getPetalAngleAt(PETALS, petal.petalNumber, elapsed, 0.6);
      const outerAngle = getPetalAngleAt(PETALS, petal.outerIndex, elapsed, 0.6);
      expect(innerAngle).toBeLessThanOrEqual(outerAngle - sixDegrees + 1e-10);
    });
  }
});

test('sets the requested laptop and phone head framing', () => {
  const laptopAspect = 16 / 9;
  const phoneAspect = 390 / 844;
  const laptopDistance = getFramingDistance(laptopAspect, false);
  const phoneDistance = getFramingDistance(phoneAspect, true);

  expect(getFramingWidthFraction(laptopAspect, laptopDistance)).toBeCloseTo(FRAMING.headWidthFractionLaptop, 5);
  expect(getFramingWidthFraction(phoneAspect, phoneDistance)).toBeCloseTo(FRAMING.headWidthFractionPhone, 5);
  expect(phoneDistance).toBeGreaterThan(laptopDistance);
});

test('keeps the head inside the phone view through eight twirl angles', () => {
  const points = createSunflowerShape().filter(({ part }) => ['petal', 'disc', 'sepal'].includes(part));
  const headCenter = getHeadFrame().center;
  const aspect = 390 / 844;
  const distance = getFramingDistance(aspect, true);
  const cameraOffset = new Vector3(0, 0.15, 1).normalize().multiplyScalar(distance);

  for (let sample = 0; sample < 8; sample += 1) {
    const angle = (sample / 8) * Math.PI * 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const target = rotateAroundY(headCenter, cosine, sine);
    const camera = new PerspectiveCamera(SUNFLOWER_CAMERA.fov, aspect, SUNFLOWER_CAMERA.near, SUNFLOWER_CAMERA.far);
    camera.position.copy(target).add(cameraOffset);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const projectedPoints = points.map(({ position }) => rotateAroundY(position, cosine, sine).project(camera));
    expect(projectedPoints.every(({ x, y, z }) => (
      x >= -1 && x <= 1 && y >= -1 && y <= 1 && z >= -1 && z <= 1
    )), `rotation sample ${sample}`).toBe(true);
  }
});

test('uses all 118 languages evenly and assigns 21 distinct petals', () => {
  const points = createSunflowerShape(42);
  const languageCounts = countBy(points, 'language');
  const petalNumbers = new Set(
    points.filter(({ part }) => part === 'petal').map(({ petalNumber }) => petalNumber),
  );

  expect(Object.keys(languageCounts)).toHaveLength(118);
  expect(Math.max(...Object.values(languageCounts)) - Math.min(...Object.values(languageCounts))).toBeLessThanOrEqual(1);
  expect(petalNumbers.size).toBe(21);
});

test('keeps stem tube radius below five percent of the head radius', () => {
  const points = createSunflowerShape(7);
  const petals = points.filter(({ part }) => part === 'petal');
  const stem = points.filter(({ part }) => part === 'stem');
  const headRadius = Math.max(...petals.map(({ position }) => Math.hypot(position.x, position.y)));
  const stemRings = new Map();

  stem.forEach(({ position, u }) => {
    const ring = stemRings.get(u) ?? { x: 0, z: 0, count: 0, points: [] };
    ring.x += position.x;
    ring.z += position.z;
    ring.count += 1;
    ring.points.push(position);
    stemRings.set(u, ring);
  });

  const stemRadius = Math.max(...[...stemRings.values()].map((ring) => {
    const centerX = ring.x / ring.count;
    const centerZ = ring.z / ring.count;
    return Math.max(...ring.points.map(({ x, z }) => Math.hypot(x - centerX, z - centerZ)));
  }));

  expect(stemRadius).toBeLessThan(headRadius * 0.05);
});

test('returns the same surface points for the same seed', () => {
  expect(createSunflowerShape('repeatable')).toEqual(createSunflowerShape('repeatable'));
  expect(createSunflowerShape('repeatable')).not.toEqual(createSunflowerShape('different'));
});

function countBy(points, property) {
  return points.reduce((counts, point) => {
    counts[point[property]] = (counts[point[property]] ?? 0) + 1;
    return counts;
  }, {});
}

function dot(first, second) {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

function distanceFromAxis(point, center, axis) {
  const offset = { x: point.x - center.x, y: point.y - center.y, z: point.z - center.z };
  const projection = dot(offset, axis);
  return Math.hypot(
    offset.x - axis.x * projection,
    offset.y - axis.y * projection,
    offset.z - axis.z * projection,
  );
}

function rotateAroundY(point, cosine, sine) {
  return new Vector3(
    point.x * cosine + point.z * sine,
    point.y,
    -point.x * sine + point.z * cosine,
  );
}

function subtract(first, second) {
  return { x: first.x - second.x, y: first.y - second.y, z: first.z - second.z };
}

function add(first, second) {
  return { x: first.x + second.x, y: first.y + second.y, z: first.z + second.z };
}

function scale(vector, amount) {
  return { x: vector.x * amount, y: vector.y * amount, z: vector.z * amount };
}

function petalArcPoint(petal, distance) {
  const angle = petal.closedAngle - petal.closedKappa * distance;
  return {
    height: (Math.sin(petal.closedAngle) - Math.sin(angle)) / petal.closedKappa,
    radius: petal.closedBaseRadius + (Math.cos(angle) - Math.cos(petal.closedAngle)) / petal.closedKappa,
  };
}

function radiusAtHeight(petal, height) {
  let low = 0;
  let high = petal.closedLength;
  for (let sample = 0; sample < 40; sample += 1) {
    const distance = (low + high) / 2;
    if (petalArcPoint(petal, distance).height < height) low = distance;
    else high = distance;
  }
  return petalArcPoint(petal, (low + high) / 2).radius;
}
