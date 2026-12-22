import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LessDepth,
  ShaderMaterial,
} from 'three';
import { createPhraseAtlas } from '../lib/phraseAtlas';
import { createSunflowerShape } from '../lib/sunflowerShape';

const PART_COLORS = {
  petal: '--color-sunflower-yellow',
  disc: '--color-brown',
  stem: '--color-leaf-green',
  leaf: '--color-leaf-green',
  sepal: '--color-leaf-green',
};
const WHITE_COLOR = '--color-white';
const PETAL_POINT_COUNTS = [...Array(12).fill(529), ...Array(9).fill(528)];
const ROTATION_SECONDS_PER_TURN = 60;
const FLOWER_ROTATION_SPEED = (2 * Math.PI) / ROTATION_SECONDS_PER_TURN;
// eslint-disable-next-line react-refresh/only-export-components -- shared by camera fit checks
export const SUNFLOWER_CAMERA = {
  position: [0, 4.2, 12],
  fov: 40,
  near: 0.1,
  far: 40,
  target: [0, -2.8, 0],
};

const WORD_VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute vec3 aDirection;
  attribute vec3 aNormal;
  attribute vec2 aSize;
  attribute vec4 aAtlasRect;
  attribute vec3 aColor;
  attribute float aU;
  attribute float aV;
  attribute float aPart;
  attribute float aPetalBrightness;
  attribute float aWordBrightness;
  attribute float aFleck;
  varying vec2 vAtlasUv;
  varying vec3 vColor;
  varying float vU;
  varying float vV;
  varying float vPart;
  varying float vPetalBrightness;
  varying float vWordBrightness;
  varying float vFleck;
  varying vec3 vNormal;

  void main() {
    vec2 localPosition = position.xy * aSize;
    vec3 tangent = normalize(aDirection - aNormal * dot(aDirection, aNormal));
    vec3 across = normalize(cross(aNormal, tangent));
    vec3 wordPosition = aPosition + tangent * localPosition.x + across * localPosition.y;
    vAtlasUv = aAtlasRect.xy + uv * aAtlasRect.zw;
    vColor = aColor;
    vU = aU;
    vV = aV;
    vPart = aPart;
    vPetalBrightness = aPetalBrightness;
    vWordBrightness = aWordBrightness;
    vFleck = aFleck;
    vNormal = normalize(mat3(modelMatrix) * aNormal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(wordPosition, 1.0);
  }
`;

const WORD_FRAGMENT_SHADER = `
  uniform sampler2D map;
  uniform vec3 whiteColor;
  uniform vec3 brownColor;
  varying vec2 vAtlasUv;
  varying vec3 vColor;
  varying float vU;
  varying float vV;
  varying float vPart;
  varying float vPetalBrightness;
  varying float vWordBrightness;
  varying float vFleck;
  varying vec3 vNormal;

  void main() {
    float ink = texture2D(map, vAtlasUv).a;
    if (ink < 0.02) discard;

    vec3 surfaceNormal = normalize(vNormal);
    if (!gl_FrontFacing) surfaceNormal = -surfaceNormal;
    vec3 lightDirection = normalize(vec3(-0.45, 0.7, 0.7));
    float lighting = 0.35 + 0.65 * max(dot(surfaceNormal, lightDirection), 0.0);
    vec3 color = vColor;
    if (vPart < 0.5) {
      vec3 base = mix(vColor, brownColor, 0.2);
      vec3 tip = mix(vColor, whiteColor, 0.16);
      color = mix(base, tip, smoothstep(0.02, 0.98, vU));
      color *= 0.72 + 0.28 * smoothstep(0.0, 0.45, vU);
      color *= vPetalBrightness * vWordBrightness;
    } else if (vPart < 1.5) {
      vec3 darkBrown = vColor * 0.58;
      vec3 fleckBrown = mix(vColor, whiteColor, 0.22);
      color = mix(darkBrown, fleckBrown, vFleck);
      color *= vWordBrightness;
    } else if (vPart > 2.5) {
      float middleLine = 1.0 - smoothstep(0.02, 0.16, abs(vV));
      color = mix(vColor, mix(vColor, whiteColor, 0.48), middleLine);
      color *= vWordBrightness;
    } else {
      color *= vWordBrightness;
    }

    gl_FragColor = vec4(color * lighting, 0.85);
    #include <colorspace_fragment>
  }
`;

const STAR_VERTEX_SHADER = `
  uniform float time;
  void main() {
    vec3 starPosition = position;
    starPosition.y = mod(starPosition.y + time * 0.12 + 7.0, 14.0) - 7.0;
    vec4 viewPosition = modelViewMatrix * vec4(starPosition, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = 2.0;
  }
`;

const STAR_FRAGMENT_SHADER = `
  void main() {
    vec2 point = gl_PointCoord - vec2(0.5);
    float edge = 1.0 - smoothstep(0.25, 0.5, length(point));
    gl_FragColor = vec4(0.96, 0.96, 0.92, edge * 0.28);
  }
`;

export function Sunflower() {
  const [atlas, setAtlas] = useState(null);
  const textureRef = useRef(null);

  useEffect(() => {
    let active = true;
    createPhraseAtlas().then((result) => {
      if (active) {
        textureRef.current = result.texture;
        setAtlas(result);
      } else {
        result.texture.dispose();
      }
    });
    return () => {
      active = false;
      textureRef.current?.dispose();
    };
  }, []);

  return (
    <section className="sunflower-stage" aria-label="Sunflower made from birthday phrases">
      <Canvas
        className="sunflower-canvas"
        camera={{
          position: SUNFLOWER_CAMERA.position,
          fov: SUNFLOWER_CAMERA.fov,
          near: SUNFLOWER_CAMERA.near,
          far: SUNFLOWER_CAMERA.far,
        }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true }}
      >
        <FlowerCamera />
        {atlas && <FlowerWords atlas={atlas} />}
        <DriftingStars />
      </Canvas>
    </section>
  );
}

function FlowerCamera() {
  const { camera, gl } = useThree();
  const controlsRef = useRef(null);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(...SUNFLOWER_CAMERA.target);
    controls.enableRotate = false;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enableDamping = true;
    controls.minDistance = 4.5;
    controls.maxDistance = camera.position.distanceTo(controls.target);
    controls.zoomSpeed = 0.7;
    controls.update();
    controlsRef.current = controls;

    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl]);

  useFrame(() => controlsRef.current?.update());
  return null;
}

function FlowerWords({ atlas }) {
  const points = useMemo(() => createSunflowerShape(), []);
  const geometry = useMemo(() => createWordGeometry(points, atlas.phrases), [atlas, points]);
  const themeColors = useMemo(() => getThemeColors(), []);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: {
      map: { value: atlas.texture },
      whiteColor: { value: themeColors.white },
      brownColor: { value: themeColors.disc },
    },
    vertexShader: WORD_VERTEX_SHADER,
    fragmentShader: WORD_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    depthFunc: LessDepth,
    side: DoubleSide,
  }), [atlas, themeColors]);
  const viewport = useThree((state) => state.viewport);
  const scale = getFlowerScale(viewport.width, viewport.height);
  const group = useRef(null);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * FLOWER_ROTATION_SPEED;
  });

  return (
    <group ref={group} scale={scale}>
      <mesh geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

function DriftingStars() {
  const stars = useMemo(() => createStars(), []);
  const materialRef = useRef(null);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  }), []);

  useEffect(() => {
    materialRef.current = material;
  }, [material]);

  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.time.value = clock.elapsedTime;
  });

  useEffect(() => () => {
    stars.dispose();
    material.dispose();
  }, [material, stars]);

  return <points geometry={stars} material={material} />;
}

// eslint-disable-next-line react-refresh/only-export-components -- instance buffer diagnostics
export function createWordGeometry(points, atlasPhrases) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -0.5, -0.5, 0,
    0.5, -0.5, 0,
    0.5, 0.5, 0,
    -0.5, 0.5, 0,
  ], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([
    0, 0,
    1, 0,
    1, 1,
    0, 1,
  ], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  const positions = new Float32Array(points.length * 3);
  const directions = new Float32Array(points.length * 3);
  const normals = new Float32Array(points.length * 3);
  const sizes = new Float32Array(points.length * 2);
  const rectangles = new Float32Array(points.length * 4);
  const colors = new Float32Array(points.length * 3);
  const surfaceU = new Float32Array(points.length);
  const surfaceV = new Float32Array(points.length);
  const parts = new Float32Array(points.length);
  const petalBrightness = new Float32Array(points.length);
  const wordBrightness = new Float32Array(points.length);
  const flecks = new Float32Array(points.length);
  const themeColors = getThemeColors();

  points.forEach((point, index) => {
    const phrase = atlasPhrases[point.language];
    const wordSize = calculateWordSize(point, phrase);
    positions.set([point.position.x, point.position.y, point.position.z], index * 3);
    directions.set([point.direction.x, point.direction.y, point.direction.z], index * 3);
    normals.set([point.normal.x, point.normal.y, point.normal.z], index * 3);
    sizes.set([wordSize.width, wordSize.height], index * 2);
    rectangles.set([
      phrase.u,
      1 - phrase.v - phrase.vHeight,
      phrase.uWidth,
      phrase.vHeight,
    ], index * 4);
    themeColors[point.part].toArray(colors, index * 3);
    surfaceU[index] = point.u;
    surfaceV[index] = point.v;
    parts[index] = partNumber(point.part);
    petalBrightness[index] = 0.96 + stableVariation(point.petalNumber + 41) * 0.08;
    wordBrightness[index] = 0.96 + stableVariation(index + 107) * 0.08;
    flecks[index] = point.part === 'disc' && stableVariation(index + 821) > 0.79 ? 1 : 0;
  });

  setInstanceAttribute(geometry, 'aPosition', positions, 3);
  setInstanceAttribute(geometry, 'aDirection', directions, 3);
  setInstanceAttribute(geometry, 'aNormal', normals, 3);
  setInstanceAttribute(geometry, 'aSize', sizes, 2);
  setInstanceAttribute(geometry, 'aAtlasRect', rectangles, 4);
  setInstanceAttribute(geometry, 'aColor', colors, 3);
  setInstanceAttribute(geometry, 'aU', surfaceU, 1);
  setInstanceAttribute(geometry, 'aV', surfaceV, 1);
  setInstanceAttribute(geometry, 'aPart', parts, 1);
  setInstanceAttribute(geometry, 'aPetalBrightness', petalBrightness, 1);
  setInstanceAttribute(geometry, 'aWordBrightness', wordBrightness, 1);
  setInstanceAttribute(geometry, 'aFleck', flecks, 1);
  geometry.instanceCount = points.length;
  return geometry;
}

function calculateWordSize(point, phrase) {
  const areaPerPoint = getSurfaceAreaPerPoint(point);
  const targetArea = areaPerPoint * 0.65;
  const phraseAspect = Math.max(1, phrase.width / phrase.height);
  const width = Math.sqrt(targetArea * phraseAspect);
  return { width, height: width / phraseAspect };
}

// eslint-disable-next-line react-refresh/only-export-components -- shared by camera fit checks
export function getFlowerScale(viewportWidth, viewportHeight) {
  return Math.min(viewportWidth / 5.6, viewportHeight / 11, 1);
}

function setInstanceAttribute(geometry, name, values, itemSize) {
  const attribute = new InstancedBufferAttribute(values, itemSize);
  attribute.needsUpdate = true;
  geometry.setAttribute(name, attribute);
}

function getSurfaceAreaPerPoint(point) {
  if (point.part === 'petal') {
    const outer = point.petalNumber < 13;
    const length = outer ? 1.45 : 1.12;
    const width = outer ? 0.43 : 0.37;
    const pointCount = PETAL_POINT_COUNTS[point.petalNumber];
    return getParametricCellArea(point.u, length, width, pointCount);
  }

  if (point.part === 'disc') {
    const discRadius = (0.54 + 1.45) * 0.3;
    const averageCellArea = (Math.PI * discRadius ** 2) / 3300;
    return averageCellArea * 2.7 * Math.max(point.u, 0.02) ** 1.26;
  }

  if (point.part === 'stem') {
    const headRadius = 0.54 + 1.45;
    const stemRadius = headRadius * 0.03;
    const stemLength = headRadius * 4;
    return (2 * Math.PI * stemRadius * stemLength) / 2640;
  }

  return getParametricCellArea(point.u, 1.75, 0.48, 1320);
}

function getParametricCellArea(u, length, width, pointCount) {
  const rowCount = Math.ceil(Math.sqrt(pointCount));
  const sideCount = Math.ceil(pointCount / rowCount);
  const alongStep = length / rowCount;
  const acrossStep = (2 * width * pointedWidth(u)) / sideCount;
  return alongStep * acrossStep;
}

function pointedWidth(u) {
  if (u <= 0 || u >= 1) return 0;
  return (u * (1 - u) ** 1.5) / (0.4 * 0.6 ** 1.5);
}

function partNumber(part) {
  return { petal: 0, disc: 1, stem: 2, leaf: 3, sepal: 4 }[part];
}

function stableVariation(value) {
  const sample = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return sample - Math.floor(sample);
}

function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    ...Object.fromEntries(Object.entries(PART_COLORS).map(([part, variable]) => [
      part,
      new Color(styles.getPropertyValue(variable).trim()),
    ])),
    white: new Color(styles.getPropertyValue(WHITE_COLOR).trim()),
  };
}

function createStars() {
  const geometry = new BufferGeometry();
  const positions = [];
  for (let index = 0; index < 54; index += 1) {
    positions.push(
      Math.sin(index * 91.7) * 4.8,
      ((index * 1.73) % 13) - 6.5,
      -1.5 - (index % 5) * 0.4,
    );
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}
