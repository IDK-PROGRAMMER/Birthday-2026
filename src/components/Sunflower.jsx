import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LessDepth,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { createPhraseAtlas } from '../lib/phraseAtlas';
import { BUILD_TIMING } from '../lib/buildTiming';
import {
  createSunflowerShape,
  getHeadDiameter,
  getHeadFrame,
  PETAL_COUNTS,
  PETALS,
} from '../lib/sunflowerShape';
import { sunflowerProgress } from '../lib/sunflowerProgress';
import { findPhraseAtScreenPosition } from '../lib/pickFlowerPhrase';
import {
  BUILD_CAMERA,
  FINAL_SHOT,
  getFlowerTwirlAngle,
  sampleCameraPath,
} from '../lib/sunflowerCamera';

const PART_COLORS = {
  petal: '--color-sunflower-yellow',
  disc: '--color-brown',
  stem: '--color-leaf-green',
  leaf: '--color-leaf-green',
  sepal: '--color-leaf-green',
};
const WHITE_COLOR = '--color-white';
const ASSEMBLY_SECONDS = BUILD_TIMING.animationEnd;
const BLOOM_START_SECONDS = BUILD_TIMING.bloomStart;
const BLOOM_DURATION_SECONDS = BUILD_TIMING.bloomEnd - BUILD_TIMING.bloomStart;
const INSTANCED_ATTRIBUTE_SLOT_COUNT = 9;
let didLogVertexAttributeLimit = false;
let animationClockSeconds = 0;
let developmentTimeFrozen = false;
let developmentTimeOverride = false;
// eslint-disable-next-line react-refresh/only-export-components -- shared by camera framing checks
export const FRAMING = {
  headWidthFractionLaptop: 0.85,
  headWidthFractionPhone: 0.85,
};
// eslint-disable-next-line react-refresh/only-export-components -- shared by camera fit checks
export const SUNFLOWER_CAMERA = {
  position: [0, 0, 10],
  fov: 40,
  near: 0.1,
  far: 40,
  target: [0, 0, 0],
};

const WORD_VERTEX_SHADER = `
  attribute vec4 aPosition;
  attribute vec3 aDirection;
  attribute vec3 aNormal;
  attribute vec4 aSurface;
  attribute vec4 aAtlasRect;
  attribute vec4 aColorPart;
  attribute vec4 aShade;
  attribute vec3 aClosedDirection;
  attribute vec3 aClosedNormal;
  uniform float progress;
  uniform float bloom;
  uniform float time;
  uniform vec4 petalHinges[21];
  uniform vec4 petalAxes[21];
  uniform vec4 petalMotion[21];
  uniform vec4 petalShape[21];
  uniform vec4 petalArc[21];
  uniform vec3 headCenter;
  uniform vec3 headNormal;
  uniform float headRadius;
  uniform vec3 cameraForward;
  uniform vec3 cameraRight;
  uniform vec3 cameraUp;
  varying vec2 vAtlasUv;
  varying vec3 vColor;
  varying float vU;
  varying float vV;
  varying float vPart;
  varying float vPetalBrightness;
  varying float vWordBrightness;
  varying float vFleck;
  varying vec3 vNormal;
  varying float vVisibility;
  varying float vGlow;
  varying float vFeatured;

  float hash(float value) {
    return fract(sin(value * 127.1 + 311.7) * 43758.5453);
  }

  float easeInOutCubic(float value) {
    return value < 0.5 ? 4.0 * value * value * value : 1.0 - pow(-2.0 * value + 2.0, 3.0) * 0.5;
  }

  float petalProgress(int index, float u, float elapsed) {
    vec4 motion = petalMotion[index];
    float raw = clamp((elapsed - motion.z - 0.35 * u) * motion.w / 2.2, 0.0, 1.0);
    return easeInOutCubic(raw);
  }

  float rawPetalAngleAt(int index, float u, float elapsed, float timeValue) {
    vec4 motion = petalMotion[index];
    float opening = petalProgress(index, u, elapsed);
    float angle = mix(motion.x, motion.y, opening);
    angle += 0.20943951 * u * u * opening * (1.0 - opening);
    angle += sin(timeValue * 1.04719755) * 0.02617994 * opening;
    return angle;
  }

  float petalAngleAt(int index, float u, float elapsed, float timeValue) {
    float angle = rawPetalAngleAt(index, u, elapsed, timeValue);
    if (petalHinges[index].w > 0.5) {
      int outerIndex = int(petalAxes[index].w + 0.5);
      angle = min(angle, rawPetalAngleAt(outerIndex, u, elapsed, timeValue) - 0.10471976);
    }
    return angle;
  }

  vec3 rotateAroundAxis(vec3 value, vec3 axis, float angle) {
    float cosine = cos(angle);
    float sine = sin(angle);
    return value * cosine + cross(axis, value) * sine + axis * dot(axis, value) * (1.0 - cosine);
  }

  float pointedWidth(float u) {
    if (u <= 0.0 || u >= 1.0) return 0.0;
    return u * pow(1.0 - u, 1.5) / (0.4 * pow(0.6, 1.5));
  }

  void main() {
    float instanceId = aPosition.w;
    float startTime = aShade.w;
    float flightEnd = aColorPart.w < 0.5 || (aColorPart.w > 0.5 && aColorPart.w < 1.5) || aColorPart.w > 3.5
      ? ${BUILD_TIMING.phraseFlightEnd.toFixed(1)}
      : ${BUILD_TIMING.stemLeafFlightEnd.toFixed(1)};
    float duration = min(2.0, max(0.35, flightEnd - startTime));
    float elapsed = progress * ${BUILD_TIMING.animationEnd.toFixed(1)};
    float flightRaw = clamp((elapsed - startTime) / duration, 0.0, 1.0);
    float flight = flightRaw * flightRaw * (3.0 - 2.0 * flightRaw);
    float isPrelude = step(0.5, 1.0 - step(0.5, mod(instanceId, 17.0)));
    float isHero = aColorPart.w > 0.5 && aColorPart.w < 3.5 ? aShade.z : 0.0;
    float isFeatured = step(1.5, aShade.y);
    float isStarted = step(startTime, elapsed);
    float visible = max(isPrelude * (1.0 - isStarted), isStarted);
    vec3 finalLocal = aPosition.xyz;
    vec3 openPosition = (modelMatrix * vec4(finalLocal, 1.0)).xyz;
    float animationSeconds = ${BUILD_TIMING.bloomStart.toFixed(1)} + bloom * ${BLOOM_DURATION_SECONDS.toFixed(1)};
    float discDelay = ${BUILD_TIMING.discRevealStart.toFixed(1)} + aSurface.z * ${BUILD_TIMING.discRevealSpread.toFixed(1)};
    float discProgress = clamp((animationSeconds - discDelay) / ${BUILD_TIMING.discRevealDuration.toFixed(1)}, 0.0, 1.0);
    vec3 finalPosition = openPosition;
    vec3 finalTangent = aDirection;
    vec3 finalNormal = aNormal;
    if (aColorPart.w < 0.5) {
      int petalIndex = int(aShade.x + 0.5);
      vec4 hingeData = petalHinges[petalIndex];
      vec4 axisData = petalAxes[petalIndex];
      vec4 shapeData = petalShape[petalIndex];
      vec4 arcData = petalArc[petalIndex];
      float opening = petalProgress(petalIndex, aSurface.z, animationSeconds);
      vec3 axis = normalize(axisData.xyz);
      vec3 radial = normalize(cross(axis, headNormal));
      float theta0 = petalAngleAt(petalIndex, aSurface.z, animationSeconds, time);
      float arcLength = mix(shapeData.z, shapeData.x, opening);
      float curvature = mix(arcData.y, arcData.z, opening);
      float distanceAlong = aSurface.z * arcLength;
      float phi = theta0 - curvature * distanceAlong;
      float alongDistance;
      float radialDistance;
      if (abs(curvature) < 0.0001) {
        alongDistance = distanceAlong * cos(theta0);
        radialDistance = distanceAlong * sin(theta0);
      } else {
        alongDistance = (sin(theta0) - sin(phi)) / curvature;
        radialDistance = (cos(phi) - cos(theta0)) / curvature;
      }
      float closedBaseRadius = shapeData.w;
      float baseRadius = mix(closedBaseRadius, arcData.x, opening);
      vec3 base = hingeData.xyz + radial * (baseRadius - arcData.x);
      vec3 tangent = normalize(headNormal * cos(phi) + radial * sin(phi));
      vec3 surfaceNormal = normalize(cross(tangent, axis));
      float petalCount = hingeData.w < 0.5 ? 13.0 : 8.0;
      float closedHalfWidth = min(shapeData.y * 0.45, 3.14159265 * closedBaseRadius / petalCount * 0.95);
      float halfWidth = mix(closedHalfWidth, shapeData.y, opening);
      float lateralDistance = aSurface.w * halfWidth * pointedWidth(aSurface.z);
      vec3 arcCenter = base + headNormal * alongDistance + radial * radialDistance;
      vec3 petalPosition = arcCenter + axis * lateralDistance;
      float layerOffset = hingeData.w < 0.5 ? 0.015 * 1.99 : 0.02 * 1.99;
      finalPosition = (modelMatrix * vec4(petalPosition + surfaceNormal * layerOffset, 1.0)).xyz;
      finalTangent = tangent;
      finalNormal = surfaceNormal;
    } else if (aColorPart.w > 0.5 && aColorPart.w < 1.5) {
      vec3 discOffset = aPosition.xyz - headCenter;
      vec3 discTangentOffset = discOffset - headNormal * dot(discOffset, headNormal);
      vec3 discClosedPosition = headCenter - headNormal * 0.14 + discTangentOffset * 0.12;
      vec3 discLocalPosition = mix(discClosedPosition, aPosition.xyz, discProgress);
      finalPosition = (modelMatrix * vec4(discLocalPosition, 1.0)).xyz;
      finalTangent = mix(aClosedDirection, aDirection, discProgress);
      finalNormal = mix(aClosedNormal, aNormal, discProgress);
    }
    finalTangent = normalize(mat3(modelMatrix) * finalTangent);
    finalNormal = normalize(mat3(modelMatrix) * finalNormal);
    float sphereHeight = hash(instanceId + 47.0) * 2.0 - 1.0;
    float sphereAngle = hash(instanceId + 71.0) * 6.2831853;
    float sphereRadius = headRadius * mix(1.2, 2.5, hash(instanceId + 97.0));
    float sphereRing = sqrt(max(0.0, 1.0 - sphereHeight * sphereHeight));
    vec3 sphereOffset = vec3(
      sphereRing * cos(sphereAngle),
      sphereHeight,
      sphereRing * sin(sphereAngle)
    ) * sphereRadius;
    vec3 startPosition = finalPosition + sphereOffset;
    float drift = 1.0 - flight;
    startPosition += (cameraRight * sin(time * 0.45 + instanceId) + cameraUp * cos(time * 0.37 + instanceId * 0.7)) * 0.12 * drift;
    float sideOffset = (hash(instanceId + 131.0) - 0.5) * 1.1;
    vec3 flightPosition = mix(startPosition, finalPosition, flight)
      + cameraRight * sin(3.14159265 * flightRaw) * sideOffset;
    vec3 normalBlend = mix(-cameraForward, finalNormal, flight);
    if (dot(normalBlend, normalBlend) < 0.0001) normalBlend = cameraRight;
    vec3 faceNormal = normalize(normalBlend);
    vec3 tangentCandidateBlend = mix(cameraRight, finalTangent, flight);
    if (dot(tangentCandidateBlend, tangentCandidateBlend) < 0.0001) tangentCandidateBlend = cameraUp;
    vec3 tangentCandidate = normalize(tangentCandidateBlend);
    vec3 tangentBlend = tangentCandidate - faceNormal * dot(tangentCandidate, faceNormal);
    if (dot(tangentBlend, tangentBlend) < 0.0001) tangentBlend = cross(faceNormal, cameraUp);
    vec3 tangent = normalize(tangentBlend);
    if (aColorPart.w > 1.5 && aColorPart.w < 3.5) {
      vec3 viewer = -cameraForward;
      vec3 projectedViewer = viewer - tangent * dot(viewer, tangent);
      vec3 projectedNormal = faceNormal - tangent * dot(faceNormal, tangent);
      if (dot(projectedViewer, projectedViewer) > 0.0001 && dot(projectedNormal, projectedNormal) > 0.0001) {
        projectedViewer = normalize(projectedViewer);
        projectedNormal = normalize(projectedNormal);
        if (dot(projectedNormal, projectedViewer) < 0.0) projectedNormal = -projectedNormal;
        float facingAngle = acos(clamp(dot(projectedNormal, projectedViewer), -1.0, 1.0));
        if (facingAngle > 1.04719755) {
          float turn = sign(dot(cross(projectedNormal, projectedViewer), tangent));
          faceNormal = rotateAroundAxis(projectedNormal, tangent, turn * (facingAngle - 1.04719755));
        } else {
          faceNormal = projectedNormal;
        }
      }
    }
    vec3 across = normalize(cross(faceNormal, tangent));
    float heroGrow = smoothstep(${BUILD_TIMING.stemStart.toFixed(1)}, ${BUILD_TIMING.heroFull.toFixed(1)}, elapsed);
    float heroFade = 1.0 - smoothstep(9.5, 11.0, elapsed);
    float heroAmount = isHero * heroGrow * heroFade;
    float heroScatter = isHero * (1.0 - flight);
    float heroScale = 5.0 + hash(instanceId + 173.0) * 3.0;
    float normalScale = mix(1.0, heroScale, max(heroAmount, heroScatter));
    normalScale *= mix(1.0, 2.5, isFeatured);
    vec3 heroLift = finalNormal * (0.01 + hash(instanceId + 239.0) * 0.02) * heroAmount;
    vec3 heroCenter = mix(flightPosition, finalPosition + heroLift, flight);
    if (heroAmount > 0.0) {
      vec3 heroNormal = mix(faceNormal, -cameraForward, heroAmount);
      faceNormal = dot(heroNormal, heroNormal) > 0.0001 ? normalize(heroNormal) : -cameraForward;
      vec3 cameraTangent = cameraRight - faceNormal * dot(cameraRight, faceNormal);
      if (dot(cameraTangent, cameraTangent) > 0.0001) {
        vec3 heroTangent = mix(tangent, normalize(cameraTangent), heroAmount);
        if (dot(heroTangent, heroTangent) > 0.0001) tangent = normalize(heroTangent);
      }
      across = normalize(cross(faceNormal, tangent));
    }
    vec2 localPosition = position.xy * aSurface.xy * normalScale;
    vec3 wordPosition = heroCenter + tangent * localPosition.x + across * localPosition.y;
    vAtlasUv = aAtlasRect.xy + uv * aAtlasRect.zw;
    vColor = aColorPart.rgb;
    vU = aSurface.z;
    vV = aSurface.w;
    vPart = aColorPart.w;
    vPetalBrightness = 0.96 + hash(aShade.x + 41.0) * 0.08;
    vWordBrightness = aShade.y > 1.5 ? 1.0 : aShade.y;
    vFleck = aColorPart.w > 0.5 && aColorPart.w < 1.5 ? aShade.z : 0.0;
    vNormal = faceNormal;
    vVisibility = visible;
    vGlow = min(1.0, (1.0 - flight) * 0.65 + max(heroAmount, heroScatter) * 0.35);
    vFeatured = isFeatured;
    gl_Position = projectionMatrix * viewMatrix * vec4(wordPosition, 1.0);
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
  varying float vVisibility;
  varying float vGlow;
  varying float vFeatured;

  void main() {
    float ink = texture2D(map, vAtlasUv).a;
    if (ink < 0.02 || vVisibility < 0.5) discard;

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

    color = mix(color * lighting, mix(color, whiteColor, 0.38) * (1.0 + vGlow), vGlow);
    gl_FragColor = vec4(color, 0.85);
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
  const [hoveredPhrase, setHoveredPhrase] = useState(null);
  const textureRef = useRef(null);
  const stageRef = useRef(null);
  const phrasePickerRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const registerPhrasePicker = useCallback((picker) => {
    phrasePickerRef.current = picker;
  }, []);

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
      window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  function showPhraseAt(clientX, clientY) {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds || !phrasePickerRef.current) return;
    const phrase = phrasePickerRef.current(clientX - bounds.left, clientY - bounds.top);
    if (!phrase) {
      setHoveredPhrase(null);
      return;
    }
    setHoveredPhrase({
      ...phrase,
      left: Math.max(8, Math.min(clientX - bounds.left + 12, bounds.width - 224)),
      top: Math.max(8, Math.min(clientY - bounds.top + 14, bounds.height - 104)),
    });
  }

  function handlePointerMove(event) {
    window.clearTimeout(hoverTimerRef.current);
    setHoveredPhrase(null);
    const { clientX, clientY } = event;
    hoverTimerRef.current = window.setTimeout(() => showPhraseAt(clientX, clientY), 1000);
  }

  function handleClick(event) {
    window.clearTimeout(hoverTimerRef.current);
    showPhraseAt(event.clientX, event.clientY);
  }

  function handlePointerLeave() {
    window.clearTimeout(hoverTimerRef.current);
    setHoveredPhrase(null);
  }

  return (
    <section ref={stageRef} className="sunflower-stage" aria-label="Sunflower made from birthday phrases">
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
        <FlowerAttributeDiagnostics />
        <FlowerCamera />
        {atlas && <>
          <AssemblyProgressDriver />
          <FlowerWords atlas={atlas} registerPhrasePicker={registerPhrasePicker} />
        </>}
        <DriftingStars />
      </Canvas>
      <div
        aria-label="Hover over or click a flower phrase to identify it"
        className="flower-phrase-interaction"
        onClick={handleClick}
        onPointerLeave={handlePointerLeave}
        onPointerMove={handlePointerMove}
      />
      {hoveredPhrase && (
        <div className="flower-phrase-tooltip" style={{ left: hoveredPhrase.left, top: hoveredPhrase.top }}>
          <strong>{hoveredPhrase.title}</strong>
          <span>{hoveredPhrase.text}</span>
          <small>{hoveredPhrase.language}</small>
        </div>
      )}
      <FinalScrollHint />
    </section>
  );
}

function FlowerAttributeDiagnostics() {
  const { gl } = useThree();

  useEffect(() => {
    if (!import.meta.env.DEV || didLogVertexAttributeLimit) return;
    didLogVertexAttributeLimit = true;
    console.info(
      `[Sunflower] Renderer max vertex attributes: ${gl.capabilities.maxAttributes}; flower uses ${INSTANCED_ATTRIBUTE_SLOT_COUNT + 2}.`,
    );
  }, [gl]);

  return null;
}

function FlowerCamera() {
  const { camera } = useThree();
  const { size } = useThree();
  const followedTargetRef = useRef(null);
  useFrame((_, delta) => {
    const reducedMotion = !developmentTimeOverride
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cameraTime = reducedMotion ? FINAL_SHOT.zoomOutEndsAt : animationClockSeconds;
    const path = sampleCameraPath(
      cameraTime,
      size.width / Math.max(size.height, 1),
      animationClockSeconds,
    );
    const isBuildFollow = cameraTime >= BUILD_TIMING.stemStart && cameraTime <= BUILD_TIMING.bloomStart;
    if (isBuildFollow) {
      const desiredTarget = new Vector3(path.target.x, path.target.y, path.target.z);
      if (!followedTargetRef.current || developmentTimeFrozen) {
        followedTargetRef.current = desiredTarget;
      } else {
        const response = 1 - Math.exp(-delta / BUILD_CAMERA.followLagSeconds);
        followedTargetRef.current.lerp(desiredTarget, response);
      }
      const shift = followedTargetRef.current.clone().sub(desiredTarget);
      path.position.x += shift.x;
      path.position.y += shift.y;
      path.position.z += shift.z;
      path.lookAt.x += shift.x;
      path.lookAt.y += shift.y;
      path.lookAt.z += shift.z;
    } else if (cameraTime < BUILD_TIMING.stemStart || cameraTime > BUILD_TIMING.bloomStart) {
      followedTargetRef.current = null;
    }
    camera.position.set(path.position.x, path.position.y, path.position.z);
    camera.up.set(path.up?.x ?? 0, path.up?.y ?? 1, path.up?.z ?? 0);
    camera.lookAt(path.lookAt.x, path.lookAt.y, path.lookAt.z);
    camera.updateMatrixWorld();
  });
  return null;
}

function FlowerWords({ atlas, registerPhrasePicker }) {
  const points = useMemo(() => createSunflowerShape(), []);
  const geometry = useMemo(() => createWordGeometry(points, atlas.phrases), [atlas, points]);
  const themeColors = useMemo(() => getThemeColors(), []);
  const headFrame = useMemo(() => getHeadFrame(), []);
  const cameraVectors = useMemo(() => ({
    forward: new Vector3(),
    right: new Vector3(),
    up: new Vector3(),
  }), []);
  const petalUniforms = useMemo(() => ({
    petalHinges: PETALS.map(({ hinge, layerIndex }) => new Vector4(hinge.x, hinge.y, hinge.z, layerIndex)),
    petalAxes: PETALS.map(({ axis, outerIndex }) => new Vector4(axis.x, axis.y, axis.z, outerIndex)),
    petalMotion: PETALS.map(({ closedAngle, openAngle, delay, speed }) => (
      new Vector4(closedAngle, openAngle, delay, speed)
    )),
    petalShape: PETALS.map(({ length, width, closedLength, closedBaseRadius }) => (
      new Vector4(length, width, closedLength, closedBaseRadius)
    )),
    petalArc: PETALS.map(({ openBaseRadius, closedKappa, openKappa }) => (
      new Vector4(openBaseRadius, closedKappa, openKappa, 0)
    )),
  }), []);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: {
      map: { value: atlas.texture },
      progress: { value: 0 },
      time: { value: 0 },
      bloom: { value: 0 },
      headCenter: { value: new Vector3(headFrame.center.x, headFrame.center.y, headFrame.center.z) },
      headNormal: { value: new Vector3(headFrame.normal.x, headFrame.normal.y, headFrame.normal.z) },
      headRadius: { value: getHeadDiameter() / 2 },
      ...Object.fromEntries(Object.entries(petalUniforms).map(([name, value]) => [name, { value }])),
      whiteColor: { value: themeColors.white },
      brownColor: { value: themeColors.disc },
      cameraForward: { value: cameraVectors.forward },
      cameraRight: { value: cameraVectors.right },
      cameraUp: { value: cameraVectors.up },
    },
    vertexShader: WORD_VERTEX_SHADER,
    fragmentShader: WORD_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    depthFunc: LessDepth,
    side: DoubleSide,
  }), [atlas, cameraVectors, headFrame, petalUniforms, themeColors]);
  const { camera } = useThree();
  const { size } = useThree();
  const group = useRef(null);
  const materialRef = useRef(null);

  useEffect(() => {
    materialRef.current = material;
  }, [material]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useEffect(() => {
    const reducedMotion = !developmentTimeOverride
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    registerPhrasePicker((x, y) => findPhraseAtScreenPosition(
      points,
      camera,
      size.width,
      size.height,
      x,
      y,
      getFlowerTwirlAngle(reducedMotion ? FINAL_SHOT.zoomOutEndsAt : animationClockSeconds),
    ));
    return () => registerPhrasePicker(null);
  }, [camera, points, registerPhrasePicker, size.height, size.width]);

  useFrame(() => {
    if (materialRef.current) {
      const uniforms = materialRef.current.uniforms;
      uniforms.progress.value = sunflowerProgress.current;
      uniforms.time.value = animationClockSeconds;
      const elapsed = sunflowerProgress.current * ASSEMBLY_SECONDS;
      uniforms.bloom.value = Math.max(0, Math.min(1,
        (elapsed - BLOOM_START_SECONDS) / BLOOM_DURATION_SECONDS));
      camera.getWorldDirection(cameraVectors.forward);
      cameraVectors.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      cameraVectors.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    }
    if (group.current) {
      const reducedMotion = !developmentTimeOverride
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      group.current.rotation.y = getFlowerTwirlAngle(
        reducedMotion ? FINAL_SHOT.zoomOutEndsAt : animationClockSeconds,
      );
    }
  });

  return (
    <group ref={group}>
      <mesh geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

function AssemblyProgressDriver() {
  const elapsedRef = useRef(0);
  const motionPreferenceRef = useRef(null);

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.info(
        `[Sunflower] Total animation length: ${FINAL_SHOT.zoomOutEndsAt.toFixed(1)} seconds; scroll hint at ${FINAL_SHOT.hintStartsAt.toFixed(1)} seconds.`,
      );
    }
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionPreferenceRef.current = motionPreference;
    const developmentClock = getDevelopmentClock(window.location.search, import.meta.env.DEV);
    developmentTimeOverride = developmentClock !== null;
    developmentTimeFrozen = developmentClock?.frozen ?? false;
    elapsedRef.current = developmentClock
      ? developmentClock.startSeconds
      : motionPreference.matches
        ? ASSEMBLY_SECONDS
        : 0;
    animationClockSeconds = elapsedRef.current;
    sunflowerProgress.current = developmentClock
      ? Math.min(1, elapsedRef.current / ASSEMBLY_SECONDS)
      : motionPreference.matches
        ? 1
        : Math.min(1, elapsedRef.current / ASSEMBLY_SECONDS);

    function handleMotionChange(event) {
      if (developmentTimeOverride) return;
      if (event.matches) {
        elapsedRef.current = ASSEMBLY_SECONDS;
        animationClockSeconds = ASSEMBLY_SECONDS;
        sunflowerProgress.current = 1;
      } else {
        elapsedRef.current = 0;
        animationClockSeconds = 0;
        sunflowerProgress.current = 0;
      }
    }

    motionPreference.addEventListener('change', handleMotionChange);
    return () => motionPreference.removeEventListener('change', handleMotionChange);
  }, []);

  useFrame((_, delta) => {
    if (developmentTimeFrozen) return;
    if (motionPreferenceRef.current?.matches && !developmentTimeOverride) {
      sunflowerProgress.current = 1;
      animationClockSeconds = ASSEMBLY_SECONDS;
      return;
    }
    elapsedRef.current += delta;
    animationClockSeconds = elapsedRef.current;
    sunflowerProgress.current = Math.min(1, elapsedRef.current / ASSEMBLY_SECONDS);
  });

  return null;
}

function FinalScrollHint() {
  const [visible, setVisible] = useState(() => (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    const timer = window.setInterval(() => {
      const reducedMotion = !developmentTimeOverride
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setVisible(reducedMotion || animationClockSeconds >= FINAL_SHOT.hintStartsAt);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <a className={`scroll-hint${visible ? ' scroll-hint-visible' : ''}`} href="#greeting">
      scroll down
    </a>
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

  useFrame(() => {
    if (materialRef.current) materialRef.current.uniforms.time.value = animationClockSeconds;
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

  const positions = new Float32Array(points.length * 4);
  const directions = new Float32Array(points.length * 3);
  const normals = new Float32Array(points.length * 3);
  const closedDirections = new Float32Array(points.length * 3);
  const closedNormals = new Float32Array(points.length * 3);
  const surfaceData = new Float32Array(points.length * 4);
  const rectangles = new Float32Array(points.length * 4);
  const colorParts = new Float32Array(points.length * 4);
  const shades = new Float32Array(points.length * 4);
  const themeColors = getThemeColors();
  const heroIndices = selectHeroIndices(points);

  points.forEach((point, index) => {
    const phrase = point.featured
      ? atlasPhrases.find(({ text }) => text === 'Happy Birthday')
      : atlasPhrases[point.language];
    const wordSize = calculateWordSize(point, phrase);
    positions.set([point.position.x, point.position.y, point.position.z, index], index * 4);
    directions.set([point.direction.x, point.direction.y, point.direction.z], index * 3);
    normals.set([point.normal.x, point.normal.y, point.normal.z], index * 3);
    closedDirections.set([point.closedDirection.x, point.closedDirection.y, point.closedDirection.z], index * 3);
    closedNormals.set([point.closedNormal.x, point.closedNormal.y, point.closedNormal.z], index * 3);
    surfaceData.set([wordSize.width, wordSize.height, point.u, point.v], index * 4);
    rectangles.set([
      phrase.u,
      1 - phrase.v - phrase.vHeight,
      phrase.uWidth,
      phrase.vHeight,
    ], index * 4);
    themeColors[point.part].toArray(colorParts, index * 4);
    colorParts[index * 4 + 3] = partNumber(point.part);
    shades.set([
      point.part === 'petal' ? point.petalNumber : -1,
      point.featured ? 2 : 0.96 + stableVariation(index + 107) * 0.08,
      point.part === 'disc'
        ? stableVariation(index + 821) > 0.79 ? 1 : 0
        : heroIndices.has(index) ? 1 : 0,
      point.startTime,
    ], index * 4);
  });

  setInstanceAttribute(geometry, 'aPosition', positions, 4);
  setInstanceAttribute(geometry, 'aDirection', directions, 3);
  setInstanceAttribute(geometry, 'aNormal', normals, 3);
  setInstanceAttribute(geometry, 'aClosedDirection', closedDirections, 3);
  setInstanceAttribute(geometry, 'aClosedNormal', closedNormals, 3);
  setInstanceAttribute(geometry, 'aSurface', surfaceData, 4);
  setInstanceAttribute(geometry, 'aAtlasRect', rectangles, 4);
  setInstanceAttribute(geometry, 'aColorPart', colorParts, 4);
  setInstanceAttribute(geometry, 'aShade', shades, 4);
  geometry.instanceCount = points.length;
  return geometry;
}

function calculateWordSize(point, phrase) {
  const areaPerPoint = getSurfaceAreaPerPoint(point);
  const targetArea = areaPerPoint * 0.65;
  const phraseAspect = phrase.width / phrase.height;
  const width = Math.sqrt(targetArea * phraseAspect);
  return { width, height: width / phraseAspect };
}

function selectHeroIndices(points) {
  const random = createSeededRandom(0x51f10e);
  const groups = new Map();
  points.forEach((point, index) => {
    if (point.part === 'disc' || point.part === 'sepal' || point.featured) return;
    const groupName = point.part === 'petal'
      ? `petal-${point.petalNumber}`
      : point.part === 'leaf'
        ? `leaf-${point.leafNumber}`
        : point.part;
    if (!groups.has(groupName)) groups.set(groupName, []);
    groups.get(groupName).push({ index, score: random() });
  });

  const heroes = new Set();
  for (const [groupName, candidates] of groups) {
    const requestedCount = groupName.startsWith('petal-')
      ? groupName === 'petal-0'
        ? 0
        : groupName === 'petal-1'
          ? 22
          : 11
      : groupName === 'stem'
        ? 69
        : groupName === 'leaf-2'
          ? 34
          : groupName.startsWith('leaf-')
            ? 33
            : 0;
    candidates.sort((first, second) => first.score - second.score);
    candidates.slice(0, requestedCount).forEach(({ index }) => heroes.add(index));
  }
  return heroes;
}

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// eslint-disable-next-line react-refresh/only-export-components -- shared by camera framing checks
export function getFramingDistance(aspect, isPhone, headWidth = getHeadDiameter(), fov = SUNFLOWER_CAMERA.fov) {
  const fraction = isPhone ? FRAMING.headWidthFractionPhone : FRAMING.headWidthFractionLaptop;
  return headWidth / (2 * Math.tan((fov * Math.PI) / 360) * aspect * fraction);
}

// eslint-disable-next-line react-refresh/only-export-components -- shared by camera framing checks
export function getFramingWidthFraction(aspect, distance, headWidth = getHeadDiameter(), fov = SUNFLOWER_CAMERA.fov) {
  return headWidth / (2 * Math.tan((fov * Math.PI) / 360) * aspect * distance);
}

// eslint-disable-next-line react-refresh/only-export-components -- development clock behavior tests
export function getDevelopmentClock(search, isDevelopment) {
  if (!isDevelopment) return null;
  const params = new URLSearchParams(search);
  const startSeconds = params.has('t') ? Number(params.get('t')) : Number.NaN;
  if (!Number.isFinite(startSeconds) || startSeconds < 0) return null;
  return { startSeconds, frozen: !params.has('play') };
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
    const pointCount = PETAL_COUNTS[point.petalNumber];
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
