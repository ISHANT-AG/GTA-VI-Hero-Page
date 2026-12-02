'use client'

/**
 * Heatwave: a full-screen WebGL game-title hero. A sunset bay in three.js with the title carved in 3D chrome letters
 * (click a letter to knock it and raise the wanted level), a cast of cut-outs standing ankle-deep in a real water
 * reflection, a police helicopter with a searchlight, and a game-menu navbar plus HUD laid over it.
 *
 * Dependencies: `react`, `three`, `lucide-react`. Tailwind CSS v4 utilities are used for layout.
 * Fonts are not bundled: pass CSS font-family stacks (`displayFont`, `scriptFont`, `sansFont`) for faces your page loads.
 *
 * Usage: <Heatwave title='Heatwave' numeral='VI' script='Vice City' cast={cast} scenery={scenery} navLinks={links} />
 */

// React Imports
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, HTMLAttributes, ReactNode, RefObject } from 'react'

// Third-party Imports
import { Menu, Star, X } from 'lucide-react'
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Raycaster,
  RedFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Spherical,
  TextureLoader,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three'
import type { Intersection, Texture } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

/** A picture used as a cut-out: where to load it from and its pixel size (only the aspect ratio matters). */
export interface HeatwavePicture {
  /** Image URL or data URI. Use an absolute or data URL; root-relative paths do not resolve in isolated previews. */
  src: string
  /** Intrinsic width in pixels. */
  width: number
  /** Intrinsic height in pixels. */
  height: number
}

/** Where a character stands in the bay. */
export interface HeatwavePlacement {
  /** Sideways position in world units (0 is the centre of the pier). */
  x: number
  /** Distance towards the camera in world units. */
  z: number
  /** Standing height in world units. */
  height: number
}

/** One character standing on the pier in front of the title. */
export interface HeatwaveCastMember {
  /** Stable key for the character. */
  id: string
  /** Display name of the character. */
  name: string
  /** The cut-out picture (transparent background). */
  picture: HeatwavePicture
  /** Placement on wide screens (aspect 0.9 and above) and on tall ones. */
  place: { wide: HeatwavePlacement; tall: HeatwavePlacement }
}

/** The set pieces that can fill the bay, each optional. Missing pieces are simply left out of the scene. */
export type HeatwaveSceneryKey =
  | 'skyline'
  | 'sunset'
  | 'hotel'
  | 'motel'
  | 'lifeguard'
  | 'billboard'
  | 'neonSign'
  | 'flamingo'
  | 'palmTall'
  | 'palms'
  | 'palmSmall'
  | 'helicopter'
  | 'blimp'
  | 'plane'
  | 'parachute'
  | 'boat'

/** Cut-out pictures keyed by the part of the bay they stand in. */
export type HeatwaveScenery = Partial< Record< HeatwaveSceneryKey, HeatwavePicture>>

/** A navbar link. */
export interface HeatwaveNavLink {
  /** Visible text of the link. */
  label: string
  /** Link target. */
  href: string
  /** Marks the link for the page being shown (sets `aria-current="page"`). Defaults to false. */
  current?: boolean
}

/** Colours of a carved word: the face gradient, its side and its bevel edge, as CSS hex strings. */
export interface HeatwavePalette {
  /** Top of the face gradient. */
  top: string
  /** Middle of the face gradient. */
  mid: string
  /** Bottom of the face gradient. */
  bottom: string
  /** Colour of the letter's side. */
  side: string
  /** Colour of the bevelled edge. */
  edge: string
}

/** Size of a carved word's letters, in world units. */
export interface HeatwaveLetterSize {
  /** Height of each letter. */
  height: number
  /** Thickness of each letter. */
  depth: number
  /** Rounding of the edges. */
  bevel: number
}

/** Accessible and UI strings, overridable for translation. */
export interface HeatwaveLabels {
  /** Small caption above the mission line. Defaults to "New mission". */
  missionKicker: string
  /** Screen-reader text for the wanted level (0 to 5). Defaults to "Wanted level N of 5". */
  wantedLevel: (level: number) => string
  /** Accessible name of the menu button while closed. Defaults to "Open menu". */
  openMenu: string
  /** Accessible name of the menu button while open. Defaults to "Close menu". */
  closeMenu: string
  /** Accessible name of the navigation landmark. Defaults to "Primary". */
  primaryNav: string
}

/** Props of the Heatwave hero. Every content prop is optional and renders nothing when left out. */
export interface HeatwaveProps extends Omit< HTMLAttributes< HTMLDivElement >, 'title' | 'children'> {
  /** The word carved in 3D across the bay (letters are uppercased). Also the brand text in the navbar is `brand`. */
  title?: string
  /** A second word standing behind the title in neon chrome, also shown as the chip next to the brand. */
  numeral?: string
  /** A line of neon script under the title. */
  script?: string
  /** Brand name shown next to the logo in the navbar. */
  brand?: string
  /** Logo element shown before the brand. Decorative; keep it `aria-hidden`. */
  logo?: ReactNode
  /** Href of the brand link. Defaults to "#". */
  homeHref?: string
  /** Links shown in the navbar and the mobile menu, numbered in order. */
  navLinks?: HeatwaveNavLink[]
  /** Short platform line shown in the navbar on extra-wide screens. */
  platforms?: string
  /** The mission line at the top left of the HUD (wide screens). */
  mission?: string
  /** The release line under the play button. */
  release?: string
  /** Hint under the cash counter (wide screens). */
  hint?: string
  /** Cash shown in the HUD, in dollars; it counts up from 0 once the scene is ready. Defaults to 0. */
  cash?: number
  /** Label of the play button. Defaults to "Play". */
  playLabel?: string
  /** Key cap shown on the large play button; pressing Enter on the page activates it. Hidden when empty. */
  playKey?: string
  /** Href of the play button. Defaults to "#". */
  playHref?: string
  /** Called when a play button is clicked. */
  onPlay?: () => void
  /** The characters standing on the pier, left to right. Pass a stable array (module constant or memoised). */
  cast?: HeatwaveCastMember[]
  /** The set pieces of the bay. Pass a stable object (module constant or memoised). */
  scenery?: HeatwaveScenery
  /** UI strings, merged over the English defaults. */
  labels?: Partial< HeatwaveLabels>
  /** CSS font-family for the display type: the HUD cash, the brand and the carved title letters. */
  displayFont?: string
  /** CSS font-family for the script lines: the mission line and the neon script. */
  scriptFont?: string
  /** CSS font-family for the navbar and small HUD text. Defaults to the theme's `--font-sans`. */
  sansFont?: string
  /** Letter size of the title. Defaults to `{ height: 3.6, depth: 1.3, bevel: 0.12 }`. */
  titleSize?: HeatwaveLetterSize
  /** Letter size of the numeral. Defaults to `{ height: 15, depth: 3, bevel: 0.36 }`. */
  numeralSize?: HeatwaveLetterSize
  /** Colours of the title. Defaults to a sunset chrome. */
  titlePalette?: HeatwavePalette
  /** Colours of the numeral. Defaults to a neon chrome. */
  numeralPalette?: HeatwavePalette
  /** How far the camera swings with the pointer, in degrees. Defaults to `{ yaw: 7, pitch: 3.5 }`. */
  orbit?: { yaw: number; pitch: number }
  /** How quickly the camera follows the pointer, in seconds (higher is heavier). Defaults to 0.9. */
  follow?: number
  /** Height of the hero as any CSS length. Defaults to "100dvh". Minimum is 640px. */
  height?: string
  /** Forces reduced motion on or off. Defaults to the visitor's `prefers-reduced-motion` setting. */
  reducedMotion?: boolean
  /** Called with the wanted level (0 to 5) as letters are knocked and the level cools off. */
  onWantedChange?: (level: number) => void
}

type Picture = HeatwavePicture
type Placement = HeatwavePlacement
type Palette = HeatwavePalette

const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const DEFAULT_LABELS: HeatwaveLabels = {
  missionKicker: 'New mission',
  wantedLevel: level => `Wanted level ${level} of 5`,
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  primaryNav: 'Primary'
}

const DEFAULT_TITLE_SIZE: HeatwaveLetterSize = { height: 3.6, depth: 1.3, bevel: 0.12 }
const DEFAULT_NUMERAL_SIZE: HeatwaveLetterSize = { height: 15, depth: 3, bevel: 0.36 }
const DEFAULT_TITLE_PALETTE: HeatwavePalette = {
  top: '#ffeab0',
  mid: '#ffa53d',
  bottom: '#ff3a6e',
  side: '#4a1260',
  edge: '#ffe08a'
}
const DEFAULT_NUMERAL_PALETTE: HeatwavePalette = {
  top: '#ffb8e6',
  mid: '#f0389a',
  bottom: '#6a24d8',
  side: '#250845',
  edge: '#ff8fdc'
}
const DEFAULT_ORBIT = { yaw: 7, pitch: 3.5 }
const NO_CAST: HeatwaveCastMember[] = []
const NO_SCENERY: HeatwaveScenery = {}
const NO_LINKS: HeatwaveNavLink[] = []

const DEFAULT_DISPLAY_FONT = '"Arial Black", Impact, sans-serif'
const DEFAULT_SCRIPT_FONT = 'cursive'
const DEFAULT_SANS_FONT = 'var(--font-sans, ui-sans-serif), system-ui, sans-serif'

// Everything the stylesheet needs, scoped under the root's data-slot so nothing leaks into the host page
const HEATWAVE_CSS = `
[data-slot='heatwave'] .hw-rise { animation: heatwave-rise 0.7s cubic-bezier(0.2, 1, 0.3, 1) both; }
[data-slot='heatwave'] .hw-star { animation: heatwave-star 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
[data-slot='heatwave'] .hw-shine { animation: heatwave-shine-idle 5s ease-in-out infinite; }
[data-slot='heatwave'] .hw-cta:hover .hw-shine { animation: heatwave-shine 0.7s ease-out both; }
[data-slot='heatwave'] .hw-scan { animation: heatwave-scan 3.6s ease-in-out infinite; }
[data-slot='heatwave'] .hw-chevron { animation: heatwave-chevron 1.1s ease-in-out infinite; }
[data-slot='heatwave'] [data-active='false'] .hw-shine,
[data-slot='heatwave'] [data-active='false'] .hw-chevron { animation-play-state: paused; }
[data-slot='heatwave'][data-reduced='true'] .hw-rise,
[data-slot='heatwave'][data-reduced='true'] .hw-star,
[data-slot='heatwave'][data-reduced='true'] .hw-chevron { animation: none; }
[data-slot='heatwave'][data-reduced='true'] .hw-shine,
[data-slot='heatwave'][data-reduced='true'] .hw-scan { display: none; }
@keyframes heatwave-star { from { transform: scale(2.2) rotate(-40deg); opacity: 0; } }
@keyframes heatwave-shine { from { transform: translateX(-120%) skewX(-22deg); } to { transform: translateX(420%) skewX(-22deg); } }
@keyframes heatwave-shine-idle { 0% { transform: translateX(-120%) skewX(-22deg); } 18%, 100% { transform: translateX(420%) skewX(-22deg); } }
@keyframes heatwave-scan { from { transform: translateX(-100%); } to { transform: translateX(500%); } }
@keyframes heatwave-chevron { 0%, 100% { opacity: 0.25; } 40% { opacity: 1; } }
@keyframes heatwave-rise { from { transform: translateY(12px); opacity: 0; } }
`

/* ===== SHADERS ===== */
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

// The helicopter's searchlight: how much of its cone reaches a point (soft edge, nothing past its reach)
const SPOT = /* glsl */ `
  uniform vec3 uSpotPos;
  uniform vec3 uSpotDir;
  uniform float uSpotCos;
  uniform float uSpotReach;
  uniform float uSpotPower;

  float spot(vec3 p) {
    vec3 to = p - uSpotPos;
    float cone = smoothstep(uSpotCos, mix(uSpotCos, 1.0, 0.45), dot(normalize(to), uSpotDir));
    return cone * smoothstep(uSpotReach + 4.0, uSpotReach - 2.0, length(to)) * uSpotPower;
  }
`

const LETTER_VERTEX = /* glsl */ `
  varying vec3 vLocal;

  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/**
 * One letter of the title as a solid: its glyph's distance field extruded through the box and rounded at the edges,
 * found by marching the view ray through the box. The face carries a sunset chrome (cream to coral to hot pink, the
 * sky reflected in it), the sides go deep violet, the bevel catches a hot edge, the sun behind glints off the top,
 * and a shine sweeps across now and then. It writes its real depth, so the cast and the water cover it correctly
 */
const LETTER_FRAGMENT = /* glsl */ `
  // three only declares these for the vertex stage; naming them here shares the same values
  uniform mat4 modelMatrix;
  uniform mat4 projectionMatrix;
  uniform sampler2D tField;
  uniform vec3 uBox;
  uniform float uSpread;
  uniform float uHalfDepth;
  uniform float uBevel;
  uniform float uTexel;
  uniform mat4 uInverseModel;
  uniform vec3 uFaceTop;
  uniform vec3 uFaceMid;
  uniform vec3 uFaceBottom;
  uniform vec3 uSide;
  uniform vec3 uEdge;
  uniform float uShine;
  uniform float uGlow;
  uniform float uOpacity;
  varying vec3 vLocal;
  ${SPOT}

  float field(vec2 p) {
    vec2 uv = p / (uBox.xy * 2.0) + 0.5;
    return (texture2D(tField, uv).r - 0.5) * 2.0 * uSpread;
  }

  float solid(vec3 p) {
    vec2 w = vec2(field(p.xy) + uBevel, abs(p.z) - (uHalfDepth - uBevel));
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - uBevel;
  }

  // Sampled across a texel and a half, so the field's bilinear facets don't show as steps on the walls
  vec3 normalAt(vec3 p) {
    vec2 e = vec2(1.0, -1.0) * uTexel * 1.6;
    vec3 g = e.xyy * solid(p + e.xyy) + e.yyx * solid(p + e.yyx) + e.yxy * solid(p + e.yxy) + e.xxx * solid(p + e.xxx);
    return g / max(length(g), 1e-6);
  }

  vec3 sky(vec3 dir) {
    float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(1.0, 0.42, 0.32), vec3(0.32, 0.12, 0.55), smoothstep(0.45, 0.95, up));
    return mix(vec3(0.9, 0.25, 0.5), col, smoothstep(0.2, 0.5, up));
  }

  void main() {
    vec3 origin = (uInverseModel * vec4(cameraPosition, 1.0)).xyz;
    vec3 ray = normalize(vLocal - origin);
    vec3 p = vLocal;
    bool hit = false;

    for (int i = 0; i < 80; i++) {
      float d = solid(p);
      if (d < 0.003) { hit = true; break; }
      p += ray * max(d * 0.9, 0.006);
      if (any(greaterThan(abs(p), uBox + 0.02))) break;
    }

    if (!hit) discard;

    vec3 n = normalAt(p);
    vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 nw = normalize(mat3(modelMatrix) * n);
    vec3 view = normalize(cameraPosition - world);
    float facing = smoothstep(0.55, 0.92, n.z);
    float height = clamp(p.y / uBox.y * 0.5 + 0.5, 0.0, 1.0);

    vec3 face = mix(uFaceBottom, uFaceMid, smoothstep(0.0, 0.55, height));
    face = mix(face, uFaceTop, smoothstep(0.5, 0.95, height));
    vec3 side = uSide * (0.45 + 0.55 * height);
    vec3 base = mix(side, face, facing);

    vec3 key = normalize(vec3(-0.45, 0.55, 0.7));
    float diffuse = max(dot(nw, key), 0.0);
    vec3 reflected = reflect(-view, nw);
    float fresnel = pow(clamp(1.0 - dot(nw, view), 0.0, 1.0), 3.0);
    float glint = pow(clamp(dot(reflected, normalize(vec3(0.15, 0.25, -1.0))), 0.0, 1.0), 28.0);
    float bevel = smoothstep(0.15, 0.55, abs(n.z)) * (1.0 - smoothstep(0.7, 0.96, abs(n.z)));

    // Faces stay under white so only the bevels, glints and the shine bloom
    vec3 col = base * (0.5 + 0.48 * diffuse);
    col += sky(reflected) * (0.06 + fresnel * 0.42) * mix(0.5, 1.0, facing);
    col += vec3(1.0, 0.86, 0.66) * glint * 1.2;
    col += uEdge * bevel * (0.75 + uGlow);
    float sweep = (world.x * 0.07 + world.y * 0.09 - uShine) * 7.0;
    col += vec3(1.0, 0.95, 0.9) * exp(-sweep * sweep) * facing * 0.75;
    col += uEdge * uGlow * 0.3 * (fresnel + facing * 0.3);
    col += vec3(1.0, 0.96, 0.88) * spot(world) * (0.3 + 0.55 * max(dot(nw, -uSpotDir), 0.0));

    gl_FragColor = vec4(clamp(col, 0.0, 2.5), uOpacity);

    vec4 clip = projectionMatrix * viewMatrix * vec4(world, 1.0);
    gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  }
`

const WATER_VERTEX = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vMirror;
  varying vec3 vWorld;

  void main() {
    vMirror = textureMatrix * vec4(position, 1.0);
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/**
 * The bay: a real mirror of everything above it, broken up by moving ripples that grow toward the viewer, tinted
 * by the sunset, fading to the sky's colour toward the horizon, with glints in the sun's path
 */
const WATER_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform sampler2D tDiffuse;
  uniform float uTime;
  varying vec4 vMirror;
  varying vec3 vWorld;
  ${NOISE}
  ${SPOT}

  void main() {
    vec2 flow = vWorld.xz * vec2(0.35, 1.1);
    float ripple = noise(flow + vec2(0.0, uTime * 0.7)) * 0.6 + noise(flow * 2.3 - vec2(uTime * 0.4, uTime * 1.1)) * 0.4;
    float near = smoothstep(-160.0, 8.0, vWorld.z);
    vec4 uv = vMirror;
    uv.x += (ripple - 0.5) * uv.w * (0.012 + near * 0.05);
    uv.y += (noise(flow * 1.7 + uTime) - 0.5) * uv.w * (0.006 + near * 0.025);
    vec3 mirror = texture2DProj(tDiffuse, uv).rgb;

    vec3 view = normalize(cameraPosition - vWorld);
    float fresnel = mix(0.35, 1.0, pow(clamp(1.0 - view.y, 0.0, 1.0), 4.0));
    vec3 deep = mix(vec3(0.16, 0.05, 0.22), vec3(0.55, 0.16, 0.42), 1.0 - near);
    vec3 col = mix(deep, mirror * color, fresnel);

    float across = vWorld.x * 0.06;
    float path = exp(-across * across) * (1.0 - near * 0.6);
    col += vec3(1.0, 0.7, 0.4) * step(0.86, ripple) * path * 0.5;
    col += vec3(1.0, 0.95, 0.85) * spot(vWorld) * (0.35 + ripple * 0.3);
    gl_FragColor = vec4(col, 1.0);
  }
`

const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorld;

  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// The sky dome: violet overhead, through magenta, into a burning orange horizon, warmer toward the sun. Kept under
// white so it never blooms (the sun itself is the sunset picture)
const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vWorld;

  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    float up = dir.y;
    vec3 col = mix(vec3(1.0, 0.55, 0.28), vec3(0.98, 0.3, 0.45), smoothstep(0.0, 0.12, up));
    col = mix(col, vec3(0.55, 0.16, 0.6), smoothstep(0.1, 0.32, up));
    col = mix(col, vec3(0.16, 0.06, 0.32), smoothstep(0.3, 0.75, up));
    float sun = clamp(dot(dir, normalize(uSun)), 0.0, 1.0);
    col = min(col + vec3(0.22, 0.1, 0.04) * pow(sun, 8.0), vec3(0.98));
    gl_FragColor = vec4(col, 1.0);
  }
`

const CUTOUT_VERTEX = /* glsl */ `
  uniform float uSway;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorld;

  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += uSway * sin(uTime * 0.9 + modelMatrix[3][0]) * uv.y * uv.y;
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

/**
 * A cut-out in the world (a character, a palm, a vehicle): its picture, a rim of light along its edge, a glow for
 * neon, and the searchlight on it as it passes (characters only)
 */
const CUTOUT_FRAGMENT = /* glsl */ `
  uniform sampler2D tMap;
  uniform float uDim;
  uniform float uRim;
  uniform vec3 uRimColor;
  uniform float uGlow;
  uniform float uOpacity;
  uniform vec2 uTexel;
  uniform float uLit;
  varying vec2 vUv;
  varying vec3 vWorld;
  ${SPOT}

  void main() {
    vec4 c = texture2D(tMap, vUv);
    if (c.a < 0.02) discard;
    float beside = texture2D(tMap, vUv + vec2(-uTexel.x * 6.0, uTexel.y * 3.0)).a;
    c.rgb += uRimColor * clamp(c.a - beside, 0.0, 1.0) * uRim * 1.6;
    c.rgb *= (1.0 - uDim) * (1.0 + uGlow);
    c.rgb += (c.rgb * 0.8 + 0.08) * spot(vWorld) * uLit;
    gl_FragColor = vec4(c.rgb, c.a * uOpacity);
  }
`

const RING_FRAGMENT = /* glsl */ `
  uniform float uLife;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float ring = smoothstep(0.08, 0.0, abs(d - 0.8)) + smoothstep(0.05, 0.0, abs(d - 0.55)) * 0.5;
    float a = ring * (1.0 - uLife) * step(d, 1.0);
    gl_FragColor = vec4(uColor, a);
  }
`

/**
 * The grade, last: a touch of colour fringing toward the corners, a warm lift, vignette and film grain, and red and
 * blue police lights at the edges while the wanted level is high
 */
const GRADE_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uSiren;
  uniform vec2 uResolution;
  varying vec2 vUv;
  ${NOISE}

  void main() {
    vec2 off = (vUv - 0.5) * 0.0018;
    vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
    col = pow(max(col, 0.0), vec3(0.96)) * 1.04;
    float v = smoothstep(1.3, 0.35, length((vUv - 0.5) * vec2(1.2, 1.0)) * 1.25);
    col *= mix(0.7, 1.0, v);
    vec3 siren = mix(vec3(1.0, 0.12, 0.25), vec3(0.15, 0.35, 1.0), step(0.5, fract(uTime * 1.8)));
    col += siren * uSiren * (1.0 - v) * 0.55;
    col += (hash(vUv * uResolution + fract(uTime * 7.0) * 91.0) - 0.5) * 0.035;
    gl_FragColor = vec4(col, 1.0);
  }
`

const SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const DROP_VERTEX = /* glsl */ `
  attribute vec3 aVelocity;
  attribute float aStart;
  uniform float uTime;
  uniform float uPixel;
  varying float vLife;

  void main() {
    float age = uTime - aStart;
    vec3 p = position + aVelocity * age + vec3(0.0, -11.0, 0.0) * age * age * 0.5;
    vLife = (age < 0.0 || age > 1.4 || p.y < -0.1) ? 1.0 : age / 1.4;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uPixel * (0.35 - vLife * 0.25) * 0.22 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

// A drop of spray, round and soft, fading as it falls back
const DROP_FRAGMENT = /* glsl */ `
  varying float vLife;

  void main() {
    if (vLife >= 1.0) discard;
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.15, d) * (1.0 - vLife);
    gl_FragColor = vec4(vec3(1.0, 0.9, 0.95) * a, a);
  }
`

const DECK_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vTone;

  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vTone = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/**
 * The pier the cast stands on: weathered boards, each a slightly different tone with grain along it, the far end
 * catching the sunset, a wash of pink from the neon along its edge, and the searchlight's pool
 */
const DECK_FRAGMENT = /* glsl */ `
  uniform vec3 uWood;
  uniform vec3 uNeon;
  uniform float uEdgeZ;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vTone;
  ${NOISE}
  ${SPOT}

  void main() {
    float grain = noise(vec2(vWorld.x * 7.0, vWorld.z * 0.6)) * 0.6 + noise(vec2(vWorld.x * 23.0, vWorld.z * 2.4)) * 0.4;
    vec3 wood = uWood * (0.72 + 0.42 * vTone) * (0.78 + 0.4 * grain);
    float top = smoothstep(0.4, 0.9, vNormal.y);
    float far = smoothstep(9.0, 0.0, vWorld.z - uEdgeZ);
    vec3 col = wood * mix(0.66, 1.0, top) * (0.5 + 0.55 * far);
    col += vec3(1.0, 0.5, 0.35) * 0.16 * top * far;
    col += uNeon * exp(-max(vWorld.z - uEdgeZ, 0.0) * 2.2) * 0.3 * top;
    col += vec3(1.0, 0.95, 0.85) * spot(vWorld) * 0.75;
    gl_FragColor = vec4(col, 1.0);
  }
`

const BEAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vFacing;

  void main() {
    vUv = uv;
    vec3 n = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFacing = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`

// The searchlight's beam through the evening haze: brightest at the lamp, soft at its sides, gone by the far end
const BEAM_FRAGMENT = /* glsl */ `
  uniform float uPower;
  varying vec2 vUv;
  varying float vFacing;

  void main() {
    float along = smoothstep(0.0, 0.85, vUv.y);
    float a = along * pow(vFacing, 1.4) * 0.5 * uPower;
    gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, 1.0);
  }
`

// A point of light seen face on (a lamp, a beacon): a hot core and a soft halo
const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uPower;
  varying vec2 vUv;

  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = (smoothstep(1.0, 0.0, d) * 0.35 + smoothstep(0.22, 0.0, d)) * uPower;
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`

// A line of neon: a hot core with its glow fading above and below
const BAND_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uPower;
  varying vec2 vUv;

  void main() {
    float y = (vUv.y - 0.5) * 2.0;
    float a = (exp(-y * y * 9.0) * 0.55 + exp(-y * y * 900.0)) * uPower;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), exp(-y * y * 900.0) * 0.6) * a, 1.0);
  }
`

const BULB_VERTEX = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixel;
  varying float vLight;

  void main() {
    vLight = 0.7 + 0.3 * sin(uTime * 2.2 + aPhase * 6.2831);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uPixel * 0.3 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

// String lights between the pier posts, twinkling out of step
const BULB_FRAGMENT = /* glsl */ `
  varying float vLight;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (smoothstep(1.0, 0.0, d) * 0.4 + smoothstep(0.3, 0.0, d)) * vLight;
    gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a, 1.0);
  }
`

/**
 * A spinning rotor seen as the eye sees one: blades smeared into a trail behind each, over a faint disc. Two blades,
 * dark, so it reads against the sunset; the time runs it
 */
const ROTOR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSpin;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float sector = 3.14159265;
    float behind = mod(atan(p.y, p.x) - uTime * uSpin, sector);
    float blade = exp(-behind * 4.5) + exp(-(sector - behind) * 50.0) * 0.7;
    float a = (blade * 0.85 + 0.12) * smoothstep(1.0, 0.97, r) * smoothstep(0.05, 0.12, r) * uOpacity;
    gl_FragColor = vec4(vec3(0.07, 0.05, 0.09), a);
  }
`

/* ===== SDF TEXT ===== */

type GlyphField = {
  texture: DataTexture

  // The glyph's box in world units (its padding included), and how far the field's 0..1 reaches either side of the edge
  width: number
  height: number
  spread: number

  // One pixel of the field, in world units
  texel: number
}

const FONT_PX = 220
const SPREAD_PX = 22
const INF = 1e20

// Felzenszwalb's exact distance transform along one line: squared distance to the nearest zero
const transform1d = (f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) => {
  let k = 0

  v[0] = 0
  z[0] = -INF
  z[1] = INF

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])

    while (s <= z[k]) {
      k--
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }

    k++
    v[k] = q
    z[k] = s
    z[k + 1] = INF
  }

  k = 0

  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]
  }
}

// Squared distance from every pixel to the nearest pixel where `isTarget` holds
const distanceTo = (mask: Uint8Array, width: number, height: number, isTarget: (value: number) => boolean) => {
  const grid = new Float64Array(width * height)
  const size = Math.max(width, height)
  const f = new Float64Array(size)
  const d = new Float64Array(size)
  const v = new Int32Array(size)
  const z = new Float64Array(size + 1)

  for (let i = 0; i < grid.length; i++) grid[i] = isTarget(mask[i]) ? 0 : INF

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x]
    transform1d(f, height, d, v, z)
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y]
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x]
    transform1d(f, width, d, v, z)
    for (let x = 0; x < width; x++) grid[y * width + x] = d[x]
  }

  return grid
}

/**
 * One letter of a Google Font as a signed distance field, for the shader that carves it into a bevelled 3D solid: the
 * glyph is drawn on a canvas, then every pixel learns how far it is from the edge, inside or out. Scaled so the
 * glyph's ink stands `letterHeight` world units tall
 */
const glyphField = (char: string, font: string, letterHeight: number): GlyphField => {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })

  if (!context) throw new Error('No 2D canvas')

  context.font = `400 ${FONT_PX}px ${font}`

  const metrics = context.measureText(char)
  const inkWidth = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight)
  const inkHeight = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent)
  const width = inkWidth + SPREAD_PX * 2
  const height = inkHeight + SPREAD_PX * 2

  canvas.width = width
  canvas.height = height
  context.font = `400 ${FONT_PX}px ${font}`
  context.fillStyle = '#fff'
  context.fillText(char, SPREAD_PX + metrics.actualBoundingBoxLeft, SPREAD_PX + metrics.actualBoundingBoxAscent)

  const pixels = context.getImageData(0, 0, width, height).data
  const mask = new Uint8Array(width * height)

  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] > 127 ? 1 : 0

  const toInside = distanceTo(mask, width, height, value => value === 1)
  const toOutside = distanceTo(mask, width, height, value => value === 0)
  const data = new Uint8Array(width * height)

  // Rows are flipped so the texture's v runs bottom to top, as the shader expects
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const signed = Math.sqrt(toInside[i]) - Math.sqrt(toOutside[i])
      const value = Math.min(1, Math.max(0, 0.5 + signed / (SPREAD_PX * 2)))

      data[(height - 1 - y) * width + x] = Math.round(value * 255)
    }
  }

  const texture = new DataTexture(data, width, height, RedFormat, UnsignedByteType)

  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true

  const scale = letterHeight / inkHeight

  return { texture, width: width * scale, height: height * scale, spread: SPREAD_PX * scale, texel: scale }
}

/* ===== WORLD ===== */





type WorldEvents = {
  // The first frame is on screen
  onReady: () => void

  // Every letter knocked raises the wanted level; it falls a star at a time when left alone
  onWanted: (level: number) => void
}

type World = {
  setActive: (isActive: boolean) => void
  dispose: () => void
}

type Letter = {
  mesh: Mesh< BoxGeometry, ShaderMaterial>
  rest: Vector3
  tilt: number
  delay: number
  glow: number
  hover: number
  jump: number
  splashed: boolean
  previousY: number
}

type Actor = {
  mesh: Mesh< PlaneGeometry, ShaderMaterial>
  height: number
  delay: number
}

type Mover = { mesh: Object3D; update: (t: number) => void }

// Settings the camera reads every frame, so changing them never rebuilds the scene
type Tuning = { orbit: { yaw: number; pitch: number }; follow: number }

type WorldSetup = {
  title: string
  numeral: string
  script: string
  displayFont: string
  scriptFont: string
  cast: HeatwaveCastMember[]
  scenery: HeatwaveScenery
  titleSize: HeatwaveLetterSize
  numeralSize: HeatwaveLetterSize
  titlePalette: Palette
  numeralPalette: Palette
}

const INTRO_END = 4.2
const TITLE_Z = -12
const NUMERAL_Z = -19
const WANTED_COOL = 5
const FLICKER = [1, 0, 1, 0.2, 1, 0, 1]

// The pier: its boards' top, and where its far edge meets the water
const DECK_TOP = 0.55
const DECK_EDGE = 0.3

// The searchlight's half-angle, in degrees
const BEAM_ANGLE = 6

// Colours as written, without three's sRGB decode: the whole scene works in display values, the grade writes them as is
const tone = (hex: string) => new Color().setStyle(hex, LinearSRGBColorSpace)

// Hands the main thread back between heavy setup steps, so a tap during loading is answered at once
const nextTask = () => new Promise< void>(resolve => setTimeout(resolve, 0))

const easeOutBack = (p: number) => 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2)
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
const clamp01 = (p: number) => Math.min(1, Math.max(0, p))

// The neon script under the title, drawn on a canvas: three passes of pink glow and a hot white core
const neonScript = (text: string, font: string) => {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  canvas.width = 1024
  canvas.height = 300

  if (context) {
    context.font = `400 168px ${font}`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineJoin = 'round'

    for (const [blur, color] of [
      [42, '#ff2f8f'],
      [20, '#ff5fae'],
      [8, '#ffc2e4']
    ] as const) {
      context.shadowBlur = blur
      context.shadowColor = color
      context.fillStyle = color
      context.fillText(text, 512, 150)
    }

    context.shadowBlur = 0
    context.fillStyle = '#fff4fb'
    context.fillText(text, 512, 150)
  }

  return new CanvasTexture(canvas)
}

/**
 * The bay at sunset in three.js: the title carved in 3D (each letter of a Google Font raymarched as a bevelled
 * chrome solid), the numeral behind it, the cast standing ankle-deep in a real mirror of water, the city and its
 * traffic beyond. Pointer to look around, click a letter to knock it (and raise the wanted level). Runs only while
 * `setActive(true)`
 */
const createWorld = async (
  canvas: HTMLCanvasElement,
  events: WorldEvents,
  isReduced: boolean,
  setup: WorldSetup,
  tuningRef: { current: Tuning }
): Promise< World> => {
  const { cast, scenery, titleSize, numeralSize } = setup

  // The letters are carved from the real glyphs, so wait for the two faces (the page's own text never waits: it swaps)
  await Promise.race([
    Promise.all([
      document.fonts.load(`400 220px ${setup.displayFont}`),
      document.fonts.load(`400 168px ${setup.scriptFont}`)
    ]),
    new Promise(resolve => setTimeout(resolve, 3000))
  ]).catch(() => undefined)

  const loader = new TextureLoader()
  const load = (picture: Picture) => loader.loadAsync(picture.src)

  const sceneryKeys = (Object.keys(scenery) as HeatwaveSceneryKey[]).filter(key => scenery[key])

  const [castTextures, setTextures] = await Promise.all([
    Promise.all(cast.map(member => load(member.picture))),
    Promise.all(sceneryKeys.map(key => load(scenery[key] as Picture)))
  ])

  const art: Partial< Record< HeatwaveSceneryKey, Texture > > = Object.fromEntries(
    sceneryKeys.map((key, index) => [key, setTextures[index]])
  )

  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const pixelRatio = Math.min(window.devicePixelRatio, 1.5)

  renderer.setPixelRatio(pixelRatio)
  renderer.outputColorSpace = LinearSRGBColorSpace

  // Each picture goes to the GPU in its own task instead of all of them in the first frame
  for (const texture of [...castTextures, ...setTextures]) {
    texture.anisotropy = 4
    renderer.initTexture(texture)
    await nextTask()
  }

  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 0.1, 900)
  const time = { value: isReduced ? INTRO_END : 0 }
  const shine = { value: -9 }

  // The helicopter's searchlight, shared by everything it can light
  const spotUniforms = {
    uSpotPos: { value: new Vector3() },
    uSpotDir: { value: new Vector3(0, -1, 0) },
    uSpotCos: { value: Math.cos(MathUtils.degToRad(BEAM_ANGLE)) },
    uSpotReach: { value: 30 },
    uSpotPower: { value: 0 }
  }

  const disposables: { dispose: () => void }[] = []

  // Sky dome
  const sky = new Mesh(
    new SphereGeometry(600, 32, 16),
    new ShaderMaterial({
      uniforms: { uSun: { value: new Vector3(0.18, 0.1, -1) } },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false
    })
  )

  sky.renderOrder = -10
  scene.add(sky)

  // Cut-outs: pictures standing in the world, their base at the origin
  const cutout = (
    texture: Texture,
    picture: Picture,
    height: number,
    options: { sway?: number; glow?: number } = {}
  ) => {
    const width = (height * picture.width) / picture.height
    const geometry = new PlaneGeometry(width, height)

    geometry.translate(0, height / 2, 0)

    const material = new ShaderMaterial({
      uniforms: {
        tMap: { value: texture },
        uDim: { value: 0 },
        uRim: { value: 0 },
        uRimColor: { value: tone('#ffffff') },
        uGlow: { value: options.glow ?? 0 },
        uOpacity: { value: 1 },
        uTexel: { value: new Vector2(1 / picture.width, 1 / picture.height) },
        uSway: { value: options.sway ?? 0 },
        uTime: time,
        uLit: { value: 0 },
        ...spotUniforms
      },
      vertexShader: CUTOUT_VERTEX,
      fragmentShader: CUTOUT_FRAGMENT,
      transparent: true,
      depthWrite: false
    })

    return new Mesh(geometry, material)
  }

  // A set piece by name: nothing when the caller left that picture out
  const piece = (key: HeatwaveSceneryKey, height: number, options: { sway?: number; glow?: number } = {}) => {
    const picture = scenery[key]
    const texture = art[key]

    return picture && texture ? cutout(texture, picture, height, options) : null
  }

  const place = (mesh: Object3D | null, x: number, y: number, z: number) => {
    if (!mesh) return null

    mesh.position.set(x, y, z)
    scene.add(mesh)

    return mesh
  }

  // The far shore: the sun going down behind the city, hotels and palms either side
  place(piece('sunset', 46), 26, 7, -300)
  place(piece('skyline', 30), 0, -1.6, -210)
  place(piece('hotel', 21), -58, -0.6, -118)
  place(piece('palmTall', 26, { sway: 0.5 }), -82, -0.6, -112)
  place(piece('palmSmall', 13, { sway: 0.35 }), -33, -0.4, -96)
  place(piece('motel', 15), 52, -0.6, -104)
  place(piece('palms', 19, { sway: 0.45 }), 74, -0.6, -100)
  place(piece('lifeguard', 8), 31, -0.5, -70)
  place(piece('billboard', 10), -31, -0.4, -52)
  place(piece('neonSign', 9, { glow: 0.35 }), 21, -0.4, -40)

  // Traffic: the sky and the water keep moving
  const movers: Mover[] = []

  const mover = (mesh: Object3D | null, update: (t: number, mesh: Object3D) => void) => {
    if (!mesh) return

    scene.add(mesh)
    movers.push({ mesh, update: t => update(t, mesh) })
  }

  const loopX = (t: number, period: number, from: number, to: number, offset = 0) =>
    from + (to - from) * (((t + offset) % period) / period)

  mover(piece('blimp', 9), (t, mesh) => mesh.position.set(loopX(t, 120, -95, 95, 70), 37 + Math.sin(t * 0.4), -140))
  mover(piece('plane', 3.4), (t, mesh) => mesh.position.set(loopX(t, 46, 150, -150, 20), 62, -190))
  mover(piece('parachute', 7, { sway: 0.4 }), (t, mesh) =>
    mesh.position.set(-18 + Math.sin(t * 0.3) * 4, 46 - ((t * 1.1) % 46), -80)
  )
  mover(piece('boat', 5.4), (t, mesh) =>
    mesh.position.set(loopX(t, 26, -90, 90, 4), -0.9 + Math.sin(t * 2.2) * 0.12, -36)
  )

  // The title, letter by letter: a box per letter, the solid carved inside it by the shader
  const letters: Letter[] = []
  const titleGroup = new Group()
  const numeralGroup = new Group()
  const inverse = new Matrix4()

  const carve = (char: string, height: number, depth: number, bevel: number, palette: Palette) => {
    const field = glyphField(char, setup.displayFont, height)
    const geometry = new BoxGeometry(field.width, field.height, depth)

    const material = new ShaderMaterial({
      uniforms: {
        tField: { value: field.texture },
        uBox: { value: new Vector3(field.width / 2, field.height / 2, depth / 2) },
        uSpread: { value: field.spread },
        uHalfDepth: { value: depth / 2 },
        uBevel: { value: bevel },
        uTexel: { value: field.texel },
        uInverseModel: { value: new Matrix4() },
        uFaceTop: { value: tone(palette.top) },
        uFaceMid: { value: tone(palette.mid) },
        uFaceBottom: { value: tone(palette.bottom) },
        uSide: { value: tone(palette.side) },
        uEdge: { value: tone(palette.edge) },
        uShine: shine,
        uGlow: { value: 0 },
        uOpacity: { value: 1 },
        ...spotUniforms
      },
      vertexShader: LETTER_VERTEX,
      fragmentShader: LETTER_FRAGMENT
    })

    const mesh = new Mesh(geometry, material)

    mesh.onBeforeRender = () => {
      inverse.copy(mesh.matrixWorld).invert()
      material.uniforms.uInverseModel.value.copy(inverse)
    }

    renderer.initTexture(field.texture)
    disposables.push(field.texture)

    return { mesh, ink: field.width - field.spread * 2 }
  }

  // One letter per task: carving a letter's distance field is the heaviest part of the setup
  const word = async (text: string, height: number, depth: number, bevel: number, palette: Palette, group: Group) => {
    const carved: { mesh: Mesh< BoxGeometry, ShaderMaterial>; ink: number }[] = []

    for (const char of text.toUpperCase()) {
      const letter = carve(char, height, depth, bevel, palette)

      group.add(letter.mesh)
      carved.push(letter)
      await nextTask()
    }

    return carved
  }

  const titleLetters = await word(
    setup.title,
    titleSize.height,
    titleSize.depth,
    titleSize.bevel,
    setup.titlePalette,
    titleGroup
  )

  const numeralLetters = await word(
    setup.numeral,
    numeralSize.height,
    numeralSize.depth,
    numeralSize.bevel,
    setup.numeralPalette,
    numeralGroup
  )

  scene.add(numeralGroup, titleGroup)

  for (const [index, { mesh }] of titleLetters.entries()) {
    letters.push({
      mesh,
      rest: new Vector3(),
      tilt: ((index * 37) % 7) / 7 - 0.5,
      delay: 0.5 + index * 0.11,
      glow: 0,
      hover: 0,
      jump: -9,
      splashed: false,
      previousY: -1
    })
  }

  for (const { mesh } of numeralLetters) {
    letters.push({
      mesh,
      rest: new Vector3(),
      tilt: 0,
      delay: 1.75,
      glow: 0,
      hover: 0,
      jump: -9,
      splashed: false,
      previousY: -1
    })
  }

  // The neon script that crosses the bottom of the numeral, flickering on after the title lands
  const scriptTexture = neonScript(setup.script, setup.scriptFont)

  renderer.initTexture(scriptTexture)

  const script = new Mesh(
    new PlaneGeometry(11, 11 * (300 / 1024)),
    new ShaderMaterial({
      uniforms: {
        tMap: { value: scriptTexture },
        uDim: { value: 0 },
        uRim: { value: 0 },
        uRimColor: { value: tone('#000000') },
        uGlow: { value: 0.25 },
        uOpacity: { value: 0 },
        uTexel: { value: new Vector2() },
        uSway: { value: 0 },
        uTime: time,
        uLit: { value: 0 },
        ...spotUniforms
      },
      vertexShader: CUTOUT_VERTEX,
      fragmentShader: CUTOUT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    })
  )

  titleGroup.add(script)
  disposables.push(scriptTexture)

  // A neon flamingo perched on the title's last letter
  const flamingo = piece('flamingo', 1.9, { glow: 0.4 })

  if (flamingo && titleLetters.length > 0) titleLetters[titleLetters.length - 1].mesh.add(flamingo)

  // The pier the cast stands on: boards running out to the water, posts with string lights, neon along the edge
  const glowMaterial = (color: string, power: number, blending = AdditiveBlending) =>
    new ShaderMaterial({
      uniforms: { uColor: { value: tone(color) }, uPower: { value: power } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending
    })

  const BOARDS = 70
  const boardLength = 14

  const boards = new InstancedMesh(
    new BoxGeometry(0.44, 0.14, boardLength),
    new ShaderMaterial({
      uniforms: {
        uWood: { value: tone('#8a5a48') },
        uNeon: { value: tone('#ff4fa0') },
        uEdgeZ: { value: DECK_EDGE },
        ...spotUniforms
      },
      vertexShader: DECK_VERTEX,
      fragmentShader: DECK_FRAGMENT
    }),
    BOARDS
  )

  const dummy = new Object3D()

  for (let i = 0; i < BOARDS; i++) {
    dummy.position.set((i - BOARDS / 2) * 0.48, DECK_TOP - 0.07 - ((i * 7) % 3) * 0.008, DECK_EDGE + boardLength / 2)
    dummy.updateMatrix()
    boards.setMatrixAt(i, dummy.matrix)
  }

  scene.add(boards)

  const POSTS = 10
  const postHeight = 2.4

  const posts = new InstancedMesh(
    new CylinderGeometry(0.12, 0.14, postHeight, 12),
    new ShaderMaterial({
      uniforms: {
        uWood: { value: tone('#b07c62') },
        uNeon: { value: tone('#ff4fa0') },
        uEdgeZ: { value: DECK_EDGE + 3 },
        ...spotUniforms
      },
      vertexShader: DECK_VERTEX,
      fragmentShader: DECK_FRAGMENT
    }),
    POSTS
  )

  const postX = (i: number) => (i - (POSTS - 1) / 2) * 3.6
  const postTop = DECK_TOP + 0.75

  for (let i = 0; i < POSTS; i++) {
    dummy.position.set(postX(i), postTop - postHeight / 2, DECK_EDGE + 0.15)
    dummy.updateMatrix()
    posts.setMatrixAt(i, dummy.matrix)
  }

  scene.add(posts)

  // String lights sagging between the posts
  const BULBS_PER_SPAN = 9
  const bulbCount = (POSTS - 1) * BULBS_PER_SPAN
  const bulbPosition = new Float32Array(bulbCount * 3)
  const bulbPhase = new Float32Array(bulbCount)

  for (let span = 0; span < POSTS - 1; span++) {
    for (let k = 0; k < BULBS_PER_SPAN; k++) {
      const u = (k + 0.5) / BULBS_PER_SPAN
      const index = span * BULBS_PER_SPAN + k

      bulbPosition.set(
        [postX(span) + u * 3.6, postTop - 0.05 - Math.sin(u * Math.PI) * 0.32, DECK_EDGE + 0.15],
        index * 3
      )
      bulbPhase[index] = (index * 0.618) % 1
    }
  }

  const bulbGeometry = new BufferGeometry()

  bulbGeometry.setAttribute('position', new BufferAttribute(bulbPosition, 3))
  bulbGeometry.setAttribute('aPhase', new BufferAttribute(bulbPhase, 1))

  const bulbs = new Points(
    bulbGeometry,
    new ShaderMaterial({
      uniforms: { uTime: time, uPixel: { value: 0 } },
      vertexShader: BULB_VERTEX,
      fragmentShader: BULB_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    })
  )

  scene.add(bulbs)

  // A tube of pink neon along the pier's edge
  const neonEdge = new Mesh(
    new PlaneGeometry(POSTS * 3.6 + 4, 0.7),
    new ShaderMaterial({
      uniforms: { uColor: { value: tone('#ff3f9a') }, uPower: { value: 0.55 } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: BAND_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    })
  )

  neonEdge.position.set(0, DECK_TOP + 0.02, DECK_EDGE - 0.02)
  scene.add(neonEdge)

  // The police helicopter hovering above the title, its searchlight sweeping the bay
  const helicopterHeight = 1.9
  const helicopterArt = scenery.helicopter
  const helicopterWidth = helicopterArt ? (helicopterHeight * helicopterArt.width) / helicopterArt.height : 0
  const helicopter = new Group()

  const rotorMaterial = (spin: number) =>
    new ShaderMaterial({
      uniforms: { uTime: time, uSpin: { value: spin }, uOpacity: { value: 1 } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: ROTOR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide
    })

  // The main rotor lies flat over the hub, tipped a little toward the nose; the tail rotor faces out from the fin
  const mainRotor = new Mesh(new CircleGeometry(helicopterWidth * 0.66, 64), rotorMaterial(17))
  const tailRotor = new Mesh(new CircleGeometry(helicopterWidth * 0.1, 32), rotorMaterial(-34))

  mainRotor.rotation.set(-Math.PI / 2, 0.07, 0)
  mainRotor.position.set(helicopterWidth * 0.083, helicopterHeight * 0.95, 0)
  tailRotor.position.set(-helicopterWidth * 0.43, helicopterHeight * 0.37, 0.08)
  const helicopterBody = piece('helicopter', helicopterHeight)

  if (helicopterBody) helicopter.add(helicopterBody, mainRotor, tailRotor)

  const beam = new Mesh(
    new ConeGeometry(1, 1, 40, 1, true),
    new ShaderMaterial({
      uniforms: { uPower: { value: 0 } },
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending
    })
  )

  // Apex at the lamp, opening down its own -y
  beam.geometry.translate(0, -0.5, 0)

  const lamp = new Mesh(new PlaneGeometry(2.2, 2.2), glowMaterial('#fff4dc', 0))
  const beaconRed = new Mesh(new PlaneGeometry(1.1, 1.1), glowMaterial('#ff3048', 0))
  const beaconBlue = new Mesh(new PlaneGeometry(1.1, 1.1), glowMaterial('#3c7bff', 0))

  scene.add(helicopter, beam, lamp, beaconRed, beaconBlue)

  // No helicopter picture, no helicopter: its lamp, beacons and searchlight stay dark
  const hasHelicopter = helicopterBody !== null

  for (const part of [helicopter, beam, lamp, beaconRed, beaconBlue]) part.visible = hasHelicopter

  // The cast, standing on the pier
  const castGroup = new Group()

  const actors: Actor[] = cast.map((member, index) => {
    const mesh = cutout(castTextures[index], member.picture, 1)

    mesh.material.depthWrite = true
    mesh.material.uniforms.uLit.value = 1
    castGroup.add(mesh)

    return { mesh, height: 1, delay: 2.25 + index * 0.1 }
  })

  scene.add(castGroup)

  // The water: a real reflection, rippled
  const water = new Reflector(new PlaneGeometry(900, 900), {
    textureWidth: Math.round(Math.min(window.innerWidth, 1600) * pixelRatio * 0.5),
    textureHeight: Math.round(Math.min(window.innerHeight, 1000) * pixelRatio * 0.5),
    clipBias: 0.003,
    color: 0xffffff,
    shader: {
      name: 'Bay',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 }
      },
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT
    }
  })

  const waterMaterial = water.material as ShaderMaterial

  waterMaterial.uniforms.uTime = time
  Object.assign(waterMaterial.uniforms, spotUniforms)
  waterMaterial.uniforms.color.value = tone('#ffd9ec')
  water.rotation.x = -Math.PI / 2
  scene.add(water)

  // Splash rings on the water
  const rings = Array.from({ length: 10 }, () => {
    const material = new ShaderMaterial({
      uniforms: { uLife: { value: 1 }, uColor: { value: tone('#ffebf3') } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    })

    const mesh = new Mesh(new PlaneGeometry(1, 1), material)

    mesh.rotation.x = -Math.PI / 2
    mesh.visible = false
    scene.add(mesh)

    return { mesh, start: -9, size: 1 }
  })

  // Spray: one buffer of drops, each launched on the GPU from where and when it was thrown
  const DROPS = 720
  const dropGeometry = new BufferGeometry()
  const dropPosition = new Float32Array(DROPS * 3)
  const dropVelocity = new Float32Array(DROPS * 3)
  const dropStart = new Float32Array(DROPS).fill(-99)

  dropGeometry.setAttribute('position', new BufferAttribute(dropPosition, 3))
  dropGeometry.setAttribute('aVelocity', new BufferAttribute(dropVelocity, 3))
  dropGeometry.setAttribute('aStart', new BufferAttribute(dropStart, 1))

  const drops = new Points(
    dropGeometry,
    new ShaderMaterial({
      uniforms: { uTime: time, uPixel: { value: 0 } },
      vertexShader: DROP_VERTEX,
      fragmentShader: DROP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending
    })
  )

  drops.frustumCulled = false
  scene.add(drops)

  let ringCursor = 0
  let dropCursor = 0

  const splash = (at: Vector3, width: number, power: number) => {
    const ring = rings[ringCursor++ % rings.length]

    ring.start = time.value
    ring.size = width * 2.4
    ring.mesh.position.set(at.x, 0.03, at.z)
    ring.mesh.visible = true

    const count = Math.round(40 + 70 * power)

    for (let i = 0; i < count; i++) {
      const index = dropCursor++ % DROPS
      const spread = (Math.random() - 0.5) * width

      dropPosition[index * 3] = at.x + spread
      dropPosition[index * 3 + 1] = 0.05
      dropPosition[index * 3 + 2] = at.z + (Math.random() - 0.5) * 0.8
      dropVelocity[index * 3] = spread * 1.6 + (Math.random() - 0.5) * 2
      dropVelocity[index * 3 + 1] = (3 + Math.random() * 6) * power
      dropVelocity[index * 3 + 2] = (Math.random() - 0.3) * 2.4
      dropStart[index] = time.value - Math.random() * 0.06
    }

    dropGeometry.attributes.position.needsUpdate = true
    dropGeometry.attributes.aVelocity.needsUpdate = true
    dropGeometry.attributes.aStart.needsUpdate = true
  }

  // Post: the grade (fringing, vignette, grain and the police lights)
  const composer = new EffectComposer(renderer)

  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: time,
      uSiren: { value: 0 },
      uResolution: { value: new Vector2() }
    },
    vertexShader: SCREEN_VERTEX,
    fragmentShader: GRADE_FRAGMENT
  })

  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(grade)

  // Framing: wide screens see the title on one line, tall ones on two, and every size fits it to the width
  const rest = { eye: new Vector3(), target: new Vector3() }
  let viewWidth = 1
  let viewHeight = 1

  // In reduced motion nothing moves on its own, so frames are drawn only for a while after something changes
  let dirty = 60
  const hover = new Vector3()
  let titleScale = 1
  let riseDepth = 16

  const layout = () => {
    const width = canvas.clientWidth || 1
    const height = canvas.clientHeight || 1
    const aspect = width / height

    viewWidth = width
    viewHeight = height
    dirty = 60
    const isTall = aspect < 0.9

    renderer.setSize(width, height, false)
    composer.setSize(width, height)
    grade.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio)
    drops.material.uniforms.uPixel.value = height * pixelRatio
    bulbs.material.uniforms.uPixel.value = height * pixelRatio
    camera.aspect = aspect
    camera.fov = isTall ? 52 : 36
    camera.updateProjectionMatrix()

    rest.eye.set(0, isTall ? 2.2 : 2.1, 16)
    rest.target.set(0, isTall ? 8.4 : 6, -14)

    const halfWidthAt = (z: number) => Math.tan(MathUtils.degToRad(camera.fov / 2)) * (rest.eye.z - z) * aspect

    // The helicopter: in the top-right corner beside the title on wide screens, left of centre above it on tall ones
    hover.set(halfWidthAt(-17) * (isTall ? -0.4 : 0.72), isTall ? 21.6 : 13.2, -17)

    // Letters in rows, with the tracking Bungee wants
    const gap = titleSize.height * 0.06
    const rows = isTall ? [titleLetters.slice(0, 4), titleLetters.slice(4)] : [titleLetters]
    const rowWidths = rows.map(row => row.reduce((sum, item) => sum + item.ink, 0) + gap * (row.length - 1))
    const widest = Math.max(...rowWidths)

    titleScale = Math.min(1.25, ((isTall ? 0.9 : 0.62) * 2 * halfWidthAt(TITLE_Z)) / widest)
    titleGroup.scale.setScalar(titleScale)
    titleGroup.position.set(0, isTall ? 15.4 : 10.4, TITLE_Z)

    // How far below its spot a letter starts, so every one starts under the water
    riseDepth = (titleGroup.position.y + titleSize.height * 2.6) / titleScale

    let letterIndex = 0

    for (const [rowIndex, row] of rows.entries()) {
      let x = -rowWidths[rowIndex] / 2
      const y = -rowIndex * titleSize.height * 1.08

      for (const item of row) {
        const letter = letters[letterIndex++]

        letter.rest.set(x + item.ink / 2, y, -Math.pow((x + item.ink / 2) / 10, 2) * 2)
        x += item.ink + gap
      }
    }

    const lowest = -(rows.length - 1) * titleSize.height * 1.08

    script.position.set(isTall ? 0 : rowWidths[0] * 0.16, lowest - titleSize.height * 1.05, 1.6)
    script.rotation.z = 0.08

    // The numeral behind, overlapping the title's middle
    const numeralGap = numeralSize.height * 0.05
    const numeralWidth = numeralLetters.reduce((sum, item) => sum + item.ink, 0) + numeralGap
    const numeralScale = Math.min(1, ((isTall ? 0.95 : 0.5) * 2 * halfWidthAt(NUMERAL_Z)) / numeralWidth)
    let nx = -numeralWidth / 2

    // It stands in the water like a monument, its foot under the surface
    numeralGroup.scale.setScalar(numeralScale)
    numeralGroup.position.set(0, (numeralSize.height / 2) * numeralScale - 0.9, NUMERAL_Z)
    numeralGroup.rotation.set(0, -0.16, 0.04)

    for (const [index, item] of numeralLetters.entries()) {
      letters[titleLetters.length + index].rest.set(nx + item.ink / 2, 0, 0)
      nx += item.ink + numeralGap
    }

    // The cast
    for (const [index, actor] of actors.entries()) {
      const spot: Placement = isTall ? cast[index].place.tall : cast[index].place.wide
      const scale = spot.height

      actor.height = scale
      actor.mesh.scale.setScalar(scale)
      actor.mesh.position.set(spot.x, DECK_TOP - 0.02, spot.z)
    }
  }

  const resizeObserver = new ResizeObserver(layout)

  resizeObserver.observe(canvas)
  layout()

  // Compile every shader before the first frame, in parallel where the GPU driver allows, without blocking the page;
  // the splash rings are shown for the compile so their shader is ready before the first splash
  for (let i = 0; i < rings.length; i++) rings[i].mesh.visible = true
  await renderer.compileAsync(scene, camera).catch(() => undefined)
  for (let i = 0; i < rings.length; i++) rings[i].mesh.visible = false

  // Input
  const pointer = new Vector2()
  const look = new Vector2()
  const raycaster = new Raycaster()
  const pickables = letters.map(letter => letter.mesh)
  const hits: Intersection[] = []
  let hovered: Object3D | null = null
  let wanted = 0
  let lockUntil = -9
  const lockAt = new Vector3()
  let lastCrime = 0
  let shake = 0

  const pick = () => {
    raycaster.setFromCamera(pointer, camera)
    hits.length = 0
    raycaster.intersectObjects(pickables, false, hits)

    return hits.length ? hits[0].object : null
  }

  const handlePointerMove = (event: PointerEvent) => {
    // The canvas's size comes from the last layout, so moving the pointer never reads layout
    pointer.set((event.offsetX / viewWidth) * 2 - 1, -(event.offsetY / viewHeight) * 2 + 1)
    hovered = time.value > 1.2 ? pick() : null
    canvas.style.cursor = hovered ? 'pointer' : ''
    dirty = 60
  }

  const handlePointerLeave = () => {
    pointer.set(0, 0)
    hovered = null
    dirty = 60
  }

  const handleClick = () => {
    const target = pick()
    const letter = letters.find(item => item.mesh === target)

    if (!letter) return

    dirty = 60
    letter.jump = time.value
    letter.mesh.getWorldPosition(lockAt)
    lockUntil = time.value + 2.6
    wanted = Math.min(5, wanted + 1)
    lastCrime = time.value
    events.onWanted(wanted)
  }

  canvas.addEventListener('pointermove', handlePointerMove)
  canvas.addEventListener('pointerleave', handlePointerLeave)
  canvas.addEventListener('click', handleClick)

  // The frame
  const eye = new Vector3()
  const target = new Vector3()
  const offset = new Vector3()
  const world = new Vector3()
  const spherical = new Spherical()
  const spotPosition = new Vector3()
  const beamAim = new Vector3()
  const beamTarget = new Vector3(0, 6, -6)
  const beamDirection = new Vector3()
  const DOWN = new Vector3(0, -1, 0)
  let frame = 0
  let last = 0
  let isReadySent = false

  const update = (dt: number) => {
    const t = time.value

    // Camera: a dive from above the clouds to the bay, then the pointer's look and any shake
    const intro = isReduced ? 1 : easeInOut(clamp01(t / 2.6))

    look.x = MathUtils.damp(look.x, pointer.x, 1 / tuningRef.current.follow, dt)
    look.y = MathUtils.damp(look.y, pointer.y, 1 / tuningRef.current.follow, dt)

    eye.set(0, 34, 46).lerp(rest.eye, intro)
    target.set(0, 4, -40).lerp(rest.target, intro)

    offset.copy(eye).sub(target)
    spherical.setFromVector3(offset)
    spherical.theta += MathUtils.degToRad(tuningRef.current.orbit.yaw) * look.x
    spherical.phi += MathUtils.degToRad(tuningRef.current.orbit.pitch) * look.y
    offset.setFromSpherical(spherical)
    camera.position.copy(target).add(offset)

    shake = Math.max(0, shake - dt * 2.4)
    camera.position.x += Math.sin(t * 71) * shake * 0.35
    camera.position.y += Math.cos(t * 59) * shake * 0.3
    camera.lookAt(target)

    // The helicopter flies in once the title is up, then hovers with a lazy sway; its searchlight sweeps from the
    // title down to the cast and back, or holds on a letter just knocked
    const arrive = isReduced ? 1 : easeInOut(clamp01((t - 2.6) / 1.6))
    const away = (1 - arrive) * 34
    const hx = hover.x + away + (isReduced ? 0 : Math.sin(t * 0.45) * 0.7)
    const hy = hover.y + (isReduced ? 0 : Math.sin(t * 1.3) * 0.16) + (1 - arrive) * 4

    helicopter.position.set(hx, hy, hover.z)
    helicopter.rotation.z = isReduced ? 0 : Math.sin(t * 0.6) * 0.05 - (1 - arrive) * 0.2
    spotPosition.set(hx + helicopterWidth * 0.36, hy + helicopterHeight * 0.17, hover.z + 0.3)

    const sweep = 0.5 + 0.5 * Math.sin(t * 0.21)

    if (t < lockUntil) beamAim.copy(lockAt)
    else
      beamAim.set(
        Math.sin(t * 0.33) * 7,
        MathUtils.lerp(titleGroup.position.y, DECK_TOP + 1.4, sweep),
        MathUtils.lerp(TITLE_Z, 2.6, sweep)
      )

    beamTarget.lerp(beamAim, 1 - Math.exp(-3 * dt))
    beamDirection.copy(beamTarget).sub(spotPosition)

    const reach = beamDirection.length()

    beamDirection.divideScalar(reach)
    spotUniforms.uSpotPos.value.copy(spotPosition)
    spotUniforms.uSpotDir.value.copy(beamDirection)
    spotUniforms.uSpotReach.value = reach
    spotUniforms.uSpotPower.value = hasHelicopter ? arrive : 0
    beam.position.copy(spotPosition)
    beam.quaternion.setFromUnitVectors(DOWN, beamDirection)
    beam.scale.set(
      Math.tan(MathUtils.degToRad(BEAM_ANGLE)) * (reach + 3),
      reach + 3,
      Math.tan(MathUtils.degToRad(BEAM_ANGLE)) * (reach + 3)
    )
    beam.material.uniforms.uPower.value = arrive

    // The lamp and the beacons always face the camera; red and blue blink out of step
    const blink = t % 1.1

    lamp.position.copy(spotPosition)
    beaconRed.position.set(hx - helicopterWidth * 0.45, hy + helicopterHeight * 0.52, hover.z + 0.2)
    beaconBlue.position.set(hx + helicopterWidth * 0.03, hy + helicopterHeight * 0.1, hover.z + 0.2)

    lamp.quaternion.copy(camera.quaternion)
    beaconRed.quaternion.copy(camera.quaternion)
    beaconBlue.quaternion.copy(camera.quaternion)

    lamp.material.uniforms.uPower.value = arrive
    beaconRed.material.uniforms.uPower.value = blink < 0.14 ? arrive : 0.1 * arrive
    beaconBlue.material.uniforms.uPower.value = blink > 0.55 && blink < 0.69 ? arrive : 0.1 * arrive

    // Letters: out of the water one by one, the numeral slamming down last; bob, hover lift, knock and spin
    for (let index = 0; index < letters.length; index++) {
      const letter = letters[index]
      const isNumeral = index >= titleLetters.length
      const p = clamp01((t - letter.delay) / (isNumeral ? 0.5 : 0.95))
      const mesh = letter.mesh
      const hover = hovered === mesh ? 1 : 0
      const jumpAge = t - letter.jump
      const jump = jumpAge < 1.1 ? Math.sin((jumpAge / 1.1) * Math.PI) : 0

      letter.hover = MathUtils.damp(letter.hover, hover, 8, dt)
      letter.glow = MathUtils.damp(letter.glow, hover + jump, 6, dt)

      const fall = isNumeral ? 1 - p * p : 0
      const rise = isNumeral ? 0 : 1 - easeOutBack(p)
      const bob = isReduced || isNumeral ? 0 : Math.sin(t * 1.15 + index * 0.7) * 0.14

      mesh.position.set(
        letter.rest.x,
        letter.rest.y - rise * riseDepth + fall * 30 + bob + letter.hover * 0.35 + jump * 2.2,
        letter.rest.z
      )
      mesh.rotation.set(
        0,
        jumpAge < 1.1 ? (jumpAge / 1.1) * Math.PI * 2 : -letter.rest.x * 0.012,
        letter.tilt * 0.06 + (isNumeral ? 0 : Math.sin(t * 0.8 + index) * 0.015)
      )
      mesh.material.uniforms.uGlow.value = letter.glow

      // A splash where it breaks the surface (the title on its way up, the numeral as it lands)
      mesh.getWorldPosition(world)

      const isThrough = isNumeral ? p >= 1 : letter.previousY < 0 && world.y >= 0

      letter.previousY = world.y

      if (!letter.splashed && isThrough && p > 0) {
        letter.splashed = true

        if (!isReduced) {
          splash(world.setY(0), isNumeral ? 7 : 2.4, isNumeral ? 2.2 : 1.1)
          if (isNumeral) shake = 1
        }
      }
    }

    shine.value = isReduced ? -9 : ((t % 6.5) / 1.6) * 6 - 4

    // The script flickers on like a sign warming up
    const neon = t - 2.5
    const flicker = neon < 0 ? 0 : neon > 0.9 ? 1 : FLICKER[Math.min(FLICKER.length - 1, Math.floor(neon * 7.7))]

    script.material.uniforms.uOpacity.value = flicker * (isReduced ? 1 : 0.94 + Math.sin(t * 13) * 0.06)

    // Cast: up out of the water one after another
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i]
      const p = clamp01((t - actor.delay) / 0.8)
      const uniforms = actor.mesh.material.uniforms

      // Dropping onto the boards with a little give
      actor.mesh.position.y = DECK_TOP - 0.02 + (1 - easeOutBack(p)) * actor.height * 0.35
      uniforms.uOpacity.value = clamp01(p * 3)
    }

    for (let i = 0; i < movers.length; i++) movers[i].update(t)

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]
      const life = (t - ring.start) / 1.4

      ring.mesh.visible = life >= 0 && life < 1
      ring.mesh.material.uniforms.uLife.value = life
      ring.mesh.scale.setScalar(ring.size * (0.25 + 0.75 * Math.sqrt(clamp01(life))))
    }

    // Wanted level: one star cools off every few seconds; three or more and the police lights show
    if (wanted > 0 && t - lastCrime > WANTED_COOL) {
      wanted -= 1
      lastCrime = t
      events.onWanted(wanted)
    }

    grade.uniforms.uSiren.value = MathUtils.damp(grade.uniforms.uSiren.value, wanted >= 3 ? wanted / 5 : 0, 3, dt)
  }

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05)

    last = now

    // Reduced motion holds the finished scene still; the camera and clicks still answer, and a settled frame is not
    // drawn again
    if (!isReduced) time.value += dt
    else if (isReadySent && dirty-- <= 0) {
      frame = requestAnimationFrame(tick)

      return
    }

    update(dt)
    composer.render(dt)

    if (!isReadySent) {
      isReadySent = true
      events.onReady()
    }

    frame = requestAnimationFrame(tick)
  }

  const setActive = (isActive: boolean) => {
    if (isActive && !frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    } else if (!isActive && frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }

  const dispose = () => {
    setActive(false)
    resizeObserver.disconnect()
    canvas.removeEventListener('pointermove', handlePointerMove)
    canvas.removeEventListener('pointerleave', handlePointerLeave)
    canvas.removeEventListener('click', handleClick)

    scene.traverse(object => {
      if (object instanceof Mesh || object instanceof Points) {
        object.geometry.dispose()
        ;(object.material as ShaderMaterial).dispose()
      }
    })

    water.dispose()
    composer.dispose()

    for (const texture of [...castTextures, ...setTextures]) texture.dispose()
    for (const item of disposables) item.dispose()

    renderer.dispose()
  }

  return { setActive, dispose }
}

/* ===== REACT ===== */

const subscribeToVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange)

  return () => document.removeEventListener('visibilitychange', onChange)
}

/**
 * Whether the element in `ref` is on screen (within `margin`) and its tab is visible: the one condition every loop in
 * the hero runs under.
 */
const useActive = (ref: RefObject< Element | null >, margin = '0px'): boolean => {
  const [isOnScreen, setIsOnScreen] = useState(false)

  const isTabVisible = useSyncExternalStore(
    subscribeToVisibility,
    () => !document.hidden,
    () => true
  )

  useEffect(() => {
    const element = ref.current

    if (!element) return

    const observer = new IntersectionObserver(([entry]) => setIsOnScreen(entry.isIntersecting), { rootMargin: margin })

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref, margin])

  return isOnScreen && isTabVisible
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'

const subscribeToReducedMotion = (onChange: () => void) => {
  const list = window.matchMedia(REDUCED_QUERY)

  list.addEventListener('change', onChange)

  return () => list.removeEventListener('change', onChange)
}

// False on the server and while hydrating, then the real setting, so the server markup and the first client render agree
const useSystemReducedMotion = () =>
  useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false
  )

const subscribeNever = () => () => {}

type WorldConfig = {
  title: string
  numeral: string
  script: string
  displayFont: string
  scriptFont: string
  cast: HeatwaveCastMember[]
  scenery: HeatwaveScenery
  titleSize: HeatwaveLetterSize
  numeralSize: HeatwaveLetterSize
  titlePalette: HeatwavePalette
  numeralPalette: HeatwavePalette
}

type BayCanvasProps = WorldEvents & {
  isActive: boolean
  isReduced: boolean
  config: WorldConfig
  tuning: Tuning
}

/**
 * The WebGL bay on a full-bleed canvas, made once on mount (and again if its scene settings change) and thrown away
 * on unmount, running only while the hero is on screen and its tab is visible
 */
const BayCanvas = ({ isActive, isReduced, config, tuning, onReady, onWanted }: BayCanvasProps) => {
  const canvasRef = useRef< HTMLCanvasElement >(null)
  const worldRef = useRef< World | null >(null)
  const isActiveRef = useRef(isActive)
  const eventsRef = useRef< WorldEvents >({ onReady, onWanted })
  const tuningRef = useRef< Tuning >(tuning)

  useEffect(() => {
    eventsRef.current = { onReady, onWanted }
    tuningRef.current = tuning
  }, [onReady, onWanted, tuning])

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) return

    let isGone = false

    createWorld(
      canvas,
      {
        onReady: () => eventsRef.current.onReady(),
        onWanted: level => eventsRef.current.onWanted(level)
      },
      isReduced,
      config,
      tuningRef
    )
      .then(created => {
        if (isGone) return created.dispose()

        worldRef.current = created
        created.setActive(isActiveRef.current)
      })
      .catch(() => undefined)

    return () => {
      isGone = true
      worldRef.current?.dispose()
      worldRef.current = null
    }
  }, [isReduced, config])

  useEffect(() => {
    isActiveRef.current = isActive
    worldRef.current?.setActive(isActive)
  }, [isActive])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden='true'
      className='absolute inset-0 size-full touch-pan-y opacity-0 transition-opacity duration-700 group-data-[ready=true]/hero:opacity-100'
    />
  )
}

// Chamfered corners, the way game menus cut their panels
const CUT_LG = '[clip-path:polygon(14px_0,100%_0,100%_calc(100%-14px),calc(100%-14px)_100%,0_100%,0_14px)]'
const CUT_SM = '[clip-path:polygon(9px_0,100%_0,100%_calc(100%-9px),calc(100%-9px)_100%,0_100%,0_9px)]'
const CUT_BAR = '[clip-path:polygon(16px_0,100%_0,100%_calc(100%-16px),calc(100%-16px)_100%,0_100%,0_16px)]'

const RING =
  'outline-hidden focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#14051f]'

type PlayButtonProps = {
  size?: 'lg' | 'sm'
  label: string
  keyCap?: string
  href: string
  className?: string
  onClick?: () => void
}

/**
 * Play as a 3D arcade key built like the title's letters: a sunset-chrome face standing on a deep violet side, so it
 * has real thickness. It lifts toward you on hover and presses down into its side when clicked; a shine crosses it now
 * and then, and chevrons run toward the edge. The caller supplies the `display` utility (`flex`, `inline-flex`, `hidden`)
 */
const PlayButton = ({ size = 'lg', label, keyCap, href, className, onClick }: PlayButtonProps) => {
  const isLarge = size === 'lg'
  const cut = isLarge ? CUT_LG : CUT_SM

  return (
    <a
      data-slot='heatwave-play'
      href={href}
      onClick={onClick}
      className={cn(
        'hw-cta group/cta relative rounded-sm drop-shadow-[0_8px_18px_rgb(255_63_154/0.45)]',
        RING,
        isLarge ? 'h-[70px] pb-2' : 'h-12 pb-1.5',
        className
      )}
    >
      {/* The key's side: the face sits on it and sinks into it */}
      <span
        aria-hidden='true'
        className={cn(
          'absolute inset-x-0 bottom-0 bg-linear-to-b from-[#9b2a78] to-[#3d0a45]',
          isLarge ? 'top-2' : 'top-1.5',
          cut
        )}
      />

      <span
        className={cn(
          'relative flex h-full w-full items-center overflow-hidden bg-linear-to-b from-[#fff3cf] via-[#ffa04f] to-[#ff3f7e] shadow-[inset_0_2px_0_rgb(255_255_255/0.8),inset_0_-3px_0_rgb(120_20_80/0.35)] transition-transform duration-150 ease-out group-hover/cta:-translate-y-0.5 group-active/cta:translate-y-1.5',
          isLarge ? 'gap-3.5 pr-5 pl-2.5' : 'gap-2 pr-3.5 pl-4',
          cut
        )}
      >
        <span
          aria-hidden='true'
          className='hw-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/60 to-transparent'
        />
        {isLarge && keyCap ? (
          <kbd
            className={cn(
              'relative flex h-10 items-center bg-[#3a0638] px-3 font-sans text-[11px] font-bold tracking-[0.16em] text-[#ffc1e0] uppercase shadow-[inset_0_-3px_0_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.12)]',
              CUT_SM
            )}
          >
            {keyCap}
          </kbd>
        ) : null}
        <span
          style={{ fontFamily: 'var(--hw-display)' }}
          className={cn(
            'relative leading-none text-[#3a0638] uppercase [text-shadow:0_1px_0_rgb(255_255_255/0.6)]',
            isLarge ? 'text-[22px]' : 'text-[14px]'
          )}
        >
          {label}
        </span>
        <span aria-hidden='true' className={cn('relative flex text-[#3a0638]', isLarge ? 'ml-1 text-[18px]' : 'text-[12px]')}>
          {[0, 1, 2].map(index => (
            <span
              key={index}
              style={{ animationDelay: `${index * 0.18}s`, fontFamily: 'var(--hw-display)' }}
              className='hw-chevron leading-none'
            >
              ›
            </span>
          ))}
        </span>
      </span>
    </a>
  )
}

type NavbarProps = {
  brand: string
  numeral: string
  logo: ReactNode
  homeHref: string
  navLinks: HeatwaveNavLink[]
  platforms: string
  labels: HeatwaveLabels
  playLabel: string
  playHref: string
  onPlay?: () => void
}

/**
 * A game-menu bar floating over the scene: a chamfered plum panel inside a pink-to-orange chrome hairline, the logo in
 * the title's sunset chrome with a violet extrusion and its neon numeral chip, numbered links that light a chip and a neon
 * underline, the platforms and the play key on the right, and a light running along its bottom edge. Its height goes
 * to --hw-nav-space on the root
 */
const Navbar = ({
  brand,
  numeral,
  logo,
  homeHref,
  navLinks,
  platforms,
  labels,
  playLabel,
  playHref,
  onPlay
}: NavbarProps) => {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const headerRef = useRef< HTMLElement >(null)
  const toggleRef = useRef< HTMLButtonElement >(null)
  const menuId = useId()

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 12)

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const header = headerRef.current
    const root = header?.parentElement

    if (!header || !root) return

    const observer = new ResizeObserver(() => root.style.setProperty('--hw-nav-space', `${header.offsetHeight}px`))

    observer.observe(header)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isMenuOpen) return

    const query = window.matchMedia('(min-width: 1024px)')
    const handleWide = () => query.matches && setIsMenuOpen(false)
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return

      setIsMenuOpen(false)
      toggleRef.current?.focus()
    }

    query.addEventListener('change', handleWide)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      query.removeEventListener('change', handleWide)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  const handleMenuClose = () => setIsMenuOpen(false)

  const handlePlay = () => {
    handleMenuClose()
    onPlay?.()
  }

  return (
    <header ref={headerRef} className='sticky top-0 z-50 px-3 pt-3 sm:px-6 lg:px-10' style={{ fontFamily: 'var(--hw-sans)' }}>
      <nav aria-label={labels.primaryNav} className='relative mx-auto max-w-[1440px]'>
        <div
          className={cn(
            'bg-linear-to-r from-[#ff3f9a] via-[#ffd7ea]/40 to-[#ffa04f] p-px shadow-[0_24px_48px_-24px_rgb(20_5_31/0.95)] transition-opacity duration-300',
            isScrolled || isMenuOpen ? 'opacity-100' : 'opacity-95',
            CUT_BAR
          )}
        >
          <div
            className={cn(
              'relative flex h-16 items-center justify-between gap-4 bg-linear-to-b from-[#2c0d40] to-[#150620] pr-2 pl-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] sm:pl-4',
              CUT_BAR
            )}
          >
            {/* A light running along the bottom edge */}
            <span
              aria-hidden='true'
              className='pointer-events-none absolute inset-x-10 bottom-0 h-px overflow-hidden bg-linear-to-r from-transparent via-[#ff3f9a]/70 to-transparent'
            >
              <span className='hw-scan absolute inset-y-0 left-0 w-1/5 bg-linear-to-r from-transparent via-white to-transparent' />
            </span>

            <a href={homeHref} className={cn('flex min-h-11 items-center gap-2.5 rounded-xl py-1 pr-2', RING)}>
              {logo}
              <span className='flex items-center gap-2'>
                <span
                  style={{ fontFamily: 'var(--hw-display)' }}
                  className='bg-linear-to-b from-[#fff1c4] via-[#ffa24d] to-[#ff3f7e] bg-clip-text text-[19px] leading-none text-transparent drop-shadow-[0_2px_0_#7a1f6a] sm:text-[21px]'
                >
                  {brand}
                </span>
                {numeral ? (
                  <span
                    style={{ fontFamily: 'var(--hw-display)' }}
                    className='bg-[#ff3f9a] px-1.5 py-1 text-[13px] leading-none text-white shadow-[0_0_14px_rgb(255_63_154/0.7)] [clip-path:polygon(5px_0,100%_0,100%_calc(100%-5px),calc(100%-5px)_100%,0_100%,0_5px)]'
                  >
                    {numeral}
                  </span>
                ) : null}
              </span>
            </a>

            <ul className='absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 lg:flex'>
              {navLinks.map((link, index) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    aria-current={link.current ? 'page' : undefined}
                    className={cn(
                      'group/link relative flex min-h-11 items-baseline gap-1.5 px-4 py-2.5 text-white/80 transition-colors [clip-path:polygon(6px_0,100%_0,100%_calc(100%-6px),calc(100%-6px)_100%,0_100%,0_6px)] hover:bg-white/7 hover:text-white aria-[current=page]:text-white',
                      RING
                    )}
                  >
                    <span className='text-[10px] font-semibold text-[#ff6fb4] tabular-nums'>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className='text-[14px] font-semibold tracking-[0.14em] uppercase'>{link.label}</span>
                    <span
                      aria-hidden='true'
                      className='absolute inset-x-4 bottom-1 h-0.5 origin-left scale-x-0 bg-[#ff3f9a] shadow-[0_0_10px_#ff3f9a] transition-transform duration-300 group-hover/link:scale-x-100 group-aria-[current=page]/link:scale-x-100'
                    />
                  </a>
                </li>
              ))}
            </ul>

            <div className='flex items-center gap-3'>
              {platforms ? (
                <span className='hidden text-[11px] font-semibold tracking-[0.2em] text-white/70 uppercase xl:inline'>
                  {platforms}
                </span>
              ) : null}
              <PlayButton
                size='sm'
                label={playLabel}
                href={playHref}
                onClick={handlePlay}
                className='hidden sm:inline-flex'
              />
              {navLinks.length > 0 ? (
                <button
                  ref={toggleRef}
                  type='button'
                  onClick={() => setIsMenuOpen(open => !open)}
                  aria-expanded={isMenuOpen}
                  aria-controls={menuId}
                  aria-label={isMenuOpen ? labels.closeMenu : labels.openMenu}
                  className={cn('grid size-11 place-items-center rounded-xl bg-white/8 text-white lg:hidden', RING)}
                >
                  {isMenuOpen ? <X className='size-5' aria-hidden='true' /> : <Menu className='size-5' aria-hidden='true' />}
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div
          id={menuId}
          data-open={isMenuOpen}
          className='invisible absolute inset-x-0 top-[calc(100%+8px)] -translate-y-2 rounded-[18px] bg-[#1a0828] p-2 opacity-0 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.09),0_30px_60px_-24px_rgb(0_0_0/0.9)] transition-[opacity,translate,visibility] duration-250 data-[open=true]:visible data-[open=true]:translate-y-0 data-[open=true]:opacity-100 lg:hidden'
        >
          <ul className='flex flex-col'>
            {navLinks.map((link, index) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  onClick={handleMenuClose}
                  aria-current={link.current ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-baseline gap-3 rounded-[12px] px-4 py-3.5 text-white/90 hover:bg-white/6 aria-[current=page]:bg-white/8',
                    RING
                  )}
                >
                  <span className='text-[11px] font-semibold text-[#ff6fb4] tabular-nums'>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className='text-[17px] font-semibold tracking-[0.12em] uppercase'>{link.label}</span>
                </a>
              </li>
            ))}
          </ul>
          <PlayButton
            size='sm'
            label={playLabel}
            href={playHref}
            onClick={handlePlay}
            className='mt-2 flex w-full sm:hidden [&>span:nth-child(2)]:w-full [&>span:nth-child(2)]:justify-center'
          />
        </div>
      </nav>
    </header>
  )
}

// The game's outlined HUD lettering: a dark stroke all round and a hard drop
const OUTLINE =
  '[text-shadow:2px_0_0_#14051f,-2px_0_0_#14051f,0_2px_0_#14051f,0_-2px_0_#14051f,2px_2px_0_#14051f,-2px_-2px_0_#14051f,2px_-2px_0_#14051f,-2px_2px_0_#14051f,0_5px_0_#14051f]'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

type StatusProps = { isReady: boolean; isReduced: boolean; wanted: number; cash: number; hint: string; labels: HeatwaveLabels }

// Cash and the wanted level: top right on small screens, bottom right on wide ones (the helicopter has the corner)
const Status = ({ isReady, isReduced, wanted, cash, hint, labels }: StatusProps) => {
  const cashRef = useRef< HTMLSpanElement >(null)

  useEffect(() => {
    const element = cashRef.current

    if (!element || !isReady) return

    if (isReduced) {
      element.textContent = money.format(cash)

      return
    }

    let frame = 0
    const start = performance.now() + 900

    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 1800))

      element.textContent = money.format(Math.round(cash * (1 - Math.pow(1 - p, 4))))
      if (p < 1) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(frame)
  }, [isReady, isReduced, cash])

  return (
    <div
      style={{ animationDelay: '250ms' }}
      className='hw-rise pointer-events-none absolute top-[calc(var(--hw-nav-space)+10px)] right-4 flex flex-col items-end gap-1.5 sm:right-8 lg:top-auto lg:right-12 lg:bottom-7'
    >
      <span
        ref={cashRef}
        style={{ fontFamily: 'var(--hw-display)', color: 'var(--hw-cash)' }}
        className={cn('text-[26px] leading-none tabular-nums sm:text-[34px]', OUTLINE)}
      >
        {money.format(0)}
      </span>
      <span className='sr-only' aria-live='polite'>
        {labels.wantedLevel(wanted)}
      </span>
      <span aria-hidden='true' className='flex gap-1'>
        {[0, 1, 2, 3, 4].map(index => (
          <Star
            key={`${index}-${index < wanted ? wanted : 0}`}
            strokeWidth={2.5}
            className={cn(
              'size-5 drop-shadow-[0_2px_0_#14051f] sm:size-6',
              index < wanted ? 'hw-star fill-white text-white' : 'fill-black/25 text-white/60'
            )}
          />
        ))}
      </span>
      {hint ? (
        <span className='mt-1 hidden text-[12px] font-semibold text-white/90 [text-shadow:0_1px_6px_rgb(20_5_31/0.8)] lg:block'>
          {hint}
        </span>
      ) : null}
    </div>
  )
}

type HudProps = {
  isReady: boolean
  isReduced: boolean
  wanted: number
  cash: number
  mission: string
  release: string
  hint: string
  labels: HeatwaveLabels
  playLabel: string
  playKey: string
  playHref: string
  onPlay?: () => void
}

/**
 * The game HUD laid over the bay: the mission line, cash and wanted stars (a star for every letter knocked), and the
 * play key
 */
const Hud = ({
  isReady,
  isReduced,
  wanted,
  cash,
  mission,
  release,
  hint,
  labels,
  playLabel,
  playKey,
  playHref,
  onPlay
}: HudProps) => {
  return (
    <div data-ready={isReady} className='pointer-events-none absolute inset-0 z-10'>
      {mission ? (
        <div
          style={{ animationDelay: '100ms' }}
          className='hw-rise absolute top-[calc(var(--hw-nav-space)+14px)] left-4 hidden flex-col gap-1 sm:left-8 lg:left-12 lg:flex'
        >
          <span className='text-[11px] font-semibold tracking-[0.3em] text-white/90 uppercase [text-shadow:0_1px_6px_rgb(20_5_31/0.7)]'>
            {labels.missionKicker}
          </span>
          <span
            style={{ fontFamily: 'var(--hw-script)' }}
            className={cn('text-[30px] leading-none text-white sm:text-[40px]', OUTLINE)}
          >
            {mission}
          </span>
        </div>
      ) : null}

      <Status isReady={isReady} isReduced={isReduced} wanted={wanted} cash={cash} hint={hint} labels={labels} />

      <div
        style={{ animationDelay: '200ms' }}
        className='hw-rise absolute inset-x-4 bottom-4 flex items-end sm:inset-x-8 sm:bottom-7 lg:inset-x-12'
      >
        <div className='mx-auto flex flex-col items-center gap-2'>
          <PlayButton
            label={playLabel}
            keyCap={playKey}
            href={playHref}
            onClick={onPlay}
            className='pointer-events-auto inline-flex'
          />
          {release ? (
            <p className='text-center text-[11px] font-semibold tracking-[0.18em] text-white uppercase [text-shadow:0_1px_6px_rgb(20_5_31/0.8)] sm:text-[12px]'>
              {release}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/**
 * Heatwave hero: the navbar, the WebGL bay and the HUD in one root. Content comes from props; the demo supplies the
 * sample copy, cast and scenery.
 */
const Heatwave = ({
  title = '',
  numeral = '',
  script = '',
  brand = '',
  logo = null,
  homeHref = '#',
  navLinks = NO_LINKS,
  platforms = '',
  mission = '',
  release = '',
  hint = '',
  cash = 0,
  playLabel = 'Play',
  playKey = '',
  playHref = '#',
  onPlay,
  cast = NO_CAST,
  scenery = NO_SCENERY,
  labels: labelOverrides,
  displayFont = DEFAULT_DISPLAY_FONT,
  scriptFont = DEFAULT_SCRIPT_FONT,
  sansFont = DEFAULT_SANS_FONT,
  titleSize = DEFAULT_TITLE_SIZE,
  numeralSize = DEFAULT_NUMERAL_SIZE,
  titlePalette = DEFAULT_TITLE_PALETTE,
  numeralPalette = DEFAULT_NUMERAL_PALETTE,
  orbit = DEFAULT_ORBIT,
  follow = 0.9,
  height = '100dvh',
  reducedMotion,
  onWantedChange,
  className,
  style,
  ...rest
}: HeatwaveProps) => {
  const [isReady, setIsReady] = useState(false)
  const [wanted, setWanted] = useState(0)

  const sectionRef = useRef< HTMLElement >(null)
  const titleId = useId()
  const onWantedChangeRef = useRef(onWantedChange)

  const isActive = useActive(sectionRef, '120px')
  const systemReduced = useSystemReducedMotion()
  const isReduced = reducedMotion ?? systemReduced

  const isClient = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  )

  const labels = useMemo(() => ({ ...DEFAULT_LABELS, ...labelOverrides }), [labelOverrides])

  const config = useMemo< WorldConfig >(
    () => ({
      title,
      numeral,
      script,
      displayFont,
      scriptFont,
      cast,
      scenery,
      titleSize,
      numeralSize,
      titlePalette,
      numeralPalette
    }),
    [title, numeral, script, displayFont, scriptFont, cast, scenery, titleSize, numeralSize, titlePalette, numeralPalette]
  )

  const tuning = useMemo< Tuning >(() => ({ orbit, follow }), [orbit, follow])

  const handleReady = useMemo(() => () => setIsReady(true), [])

  const handleWanted = useMemo(
    () => (level: number) => {
      setWanted(level)
      onWantedChangeRef.current?.(level)
    },
    []
  )

  useEffect(() => {
    onWantedChangeRef.current = onWantedChange
  }, [onWantedChange])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null

      if (!isActive || target?.closest('input, textarea, select, [contenteditable="true"]')) return

      if (event.key === 'Enter' && target === document.body) {
        sectionRef.current?.querySelector< HTMLElement >('[data-slot="heatwave-play"]')?.click()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isActive])

  const rootStyle = {
    width: '100%',
    backgroundColor: 'var(--hw-deep)',
    color: 'var(--hw-ink)',
    fontFamily: 'var(--hw-sans)',
    '--hw-ink': '#fffaf4',
    '--hw-deep': '#14051f',
    '--hw-cash': '#7dff9e',
    '--hw-display': displayFont,
    '--hw-script': scriptFont,
    '--hw-sans': sansFont,
    '--hw-nav-space': '76px',
    '--hw-height': height,
    ...style
  } as CSSProperties

  return (
    <div
      data-slot='heatwave'
      data-reduced={isReduced}
      {...rest}
      className={cn('relative antialiased', className)}
      style={rootStyle}
    >
      <style>{HEATWAVE_CSS}</style>
      <Navbar
        brand={brand}
        numeral={numeral}
        logo={logo}
        homeHref={homeHref}
        navLinks={navLinks}
        platforms={platforms}
        labels={labels}
        playLabel={playLabel}
        playHref={playHref}
        onPlay={onPlay}
      />
      <section
        ref={sectionRef}
        data-active={isActive}
        data-ready={isReady}
        aria-labelledby={titleId}
        className='group/hero relative -mt-(--hw-nav-space) h-(--hw-height) min-h-[640px] w-full overflow-hidden bg-[linear-gradient(180deg,#2b0f4f_0%,#8a2a7a_38%,#ff6a6a_56%,#ffb36b_62%,#4a1a5c_63%,#1d0b33_100%)]'
      >
        <h1 id={titleId} className='sr-only'>
          {[`${title} ${numeral}`.trim(), mission, release].filter(Boolean).join('. ')}
        </h1>

        {isClient ? (
          <BayCanvas
            isActive={isActive}
            isReduced={isReduced}
            config={config}
            tuning={tuning}
            onReady={handleReady}
            onWanted={handleWanted}
          />
        ) : null}

        <Hud
          isReady={isReady}
          isReduced={isReduced}
          wanted={wanted}
          cash={cash}
          mission={mission}
          release={release}
          hint={hint}
          labels={labels}
          playLabel={playLabel}
          playKey={playKey}
          playHref={playHref}
          onPlay={onPlay}
        />
      </section>
    </div>
  )
}

export { Heatwave }
export default Heatwave
