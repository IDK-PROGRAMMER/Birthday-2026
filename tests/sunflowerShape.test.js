import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { getFlowerScale, SUNFLOWER_CAMERA } from '../src/components/Sunflower';
import { createSunflowerShape } from '../src/lib/sunflowerShape';

test('returns 22,000 surface points across all four flower parts', () => {
  const points = createSunflowerShape('shape-check');
  const counts = countBy(points, 'part');

  expect(points).toHaveLength(22000);
  expect(counts).toEqual({ petal: 11100, disc: 3300, stem: 2640, leaf: 3960, sepal: 1000 });
  expect(points.every(({ position, direction, normal, closedPosition, closedDirection, closedNormal, startTime, u, v, petalNumber, language }) => (
    position && direction && closedPosition && closedDirection && closedNormal
    && Number.isFinite(startTime) && Number.isFinite(u) && Number.isFinite(v)
    && Object.values(position).every(Number.isFinite)
    && Object.values(direction).every(Number.isFinite)
    && Object.values(normal).every(Number.isFinite)
    && Object.values(closedPosition).every(Number.isFinite)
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
  const lowestStem = stem.reduce((lowest, point) => (point.u > lowest.u ? point : lowest));
  const highestStem = stem.reduce((highest, point) => (point.u < highest.u ? point : highest));
  const lowestLeaf = leaves.reduce((lowest, point) => (point.u < lowest.u ? point : lowest));
  const highestLeaf = leaves.reduce((highest, point) => (point.u > highest.u ? point : highest));

  expect(lowestStem.startTime).toBeCloseTo(2, 1);
  expect(highestStem.startTime).toBeGreaterThan(4.8);
  expect(lowestLeaf.startTime).toBeCloseTo(3.5, 1);
  expect(highestLeaf.startTime).toBeCloseTo(4.5, 1);
  expect(Math.min(...disc.map(({ startTime }) => startTime))).toBeGreaterThan(4.2);
  expect(Math.min(...petals.map(({ startTime }) => startTime))).toBeGreaterThan(4.5);
  expect(Math.max(...petals.map(({ startTime }) => startTime))).toBeLessThanOrEqual(6);
});

test('keeps the closed bud between 30% and 50% of the open head width', () => {
  const petals = createSunflowerShape(42).filter(({ part }) => part === 'petal');
  const openXs = petals.map(({ position }) => position.x);
  const closedXs = petals.map(({ closedPosition }) => closedPosition.x);
  const openWidth = Math.max(...openXs) - Math.min(...openXs);
  const closedWidth = Math.max(...closedXs) - Math.min(...closedXs);

  expect(closedWidth / openWidth).toBeGreaterThanOrEqual(0.3);
  expect(closedWidth / openWidth).toBeLessThanOrEqual(0.5);
});

test('gives every closed position four finite components including its bloom delay', () => {
  const points = createSunflowerShape(23);

  expect(points.every(({ closedPosition }) => (
    Object.values(closedPosition).length === 4
    && Object.values(closedPosition).every(Number.isFinite)
  ))).toBe(true);
  expect(points.filter(({ part }) => part !== 'petal')
    .every(({ closedPosition }) => closedPosition.w === 0)).toBe(true);
});

test('fits the point bounds inside the starting phone camera view', () => {
  const points = createSunflowerShape();
  const aspect = 390 / 844;
  const camera = new PerspectiveCamera(SUNFLOWER_CAMERA.fov, aspect, SUNFLOWER_CAMERA.near, SUNFLOWER_CAMERA.far);
  camera.position.fromArray(SUNFLOWER_CAMERA.position);
  camera.lookAt(...SUNFLOWER_CAMERA.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const initialDistance = new Vector3(...SUNFLOWER_CAMERA.position).length();
  const viewportHeight = 2 * Math.tan((SUNFLOWER_CAMERA.fov * Math.PI) / 360) * initialDistance;
  const scale = getFlowerScale(viewportHeight * aspect, viewportHeight);
  const projectedPoints = points.map(({ position }) => (
    new Vector3(position.x * scale, position.y * scale, position.z * scale).project(camera)
  ));

  expect(projectedPoints.every(({ x, y, z }) => (
    x >= -1 && x <= 1 && y >= -1 && y <= 1 && z >= -1 && z <= 1
  ))).toBe(true);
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
