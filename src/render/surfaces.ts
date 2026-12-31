/**
 * Surface slots (design §10.3, ADR 0004) [COLOR-08]. Every vertex carries the number of one of its
 * piece's surfaces, and every piece has a run of entries in one small table, kept in a texture.
 * Painting, hovering and selecting only change the table.
 */

import {
  Color,
  DataTexture,
  DoubleSide,
  GLSL3,
  type IUniform,
  type Mesh,
  RGBAFormat,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedByteType,
  type Vector4,
} from "three";
import { PATTERN_IDS, PATTERNS } from "../data/materials.ts";
import type { Skin } from "../derive/finishes.ts";

const WIDTH = 64;
/** Surfaces a piece can have. Each takes two entries: its color and mark, and its pattern's. */
export const RUN = 8;
const ENTRIES = RUN * 2;

export const MARKS = { none: 0, hovered: 128, selected: 255 } as const;
export type Mark = keyof typeof MARKS;

const hex = new Map<string, [number, number, number]>();
function bytes(color: string): [number, number, number] {
  let c = hex.get(color);
  if (!c) {
    const n = new Color(color).getHex(SRGBColorSpace);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    hex.set(color, c);
  }
  return c;
}

export class SlotTable {
  private rows = 32;
  private data = new Uint8Array(WIDTH * this.rows * 4);
  private readonly free: number[] = [];
  private next = 0;
  texture = this.make();

  private make(): DataTexture {
    const t = new DataTexture(this.data, WIDTH, this.rows, RGBAFormat, UnsignedByteType);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  /** A run of entries for one piece. */
  take(): number {
    const base = this.free.pop() ?? this.next++ * ENTRIES;
    if (base + ENTRIES > WIDTH * this.rows) {
      this.rows *= 2;
      const data = new Uint8Array(WIDTH * this.rows * 4);
      data.set(this.data);
      this.data = data;
      this.texture.dispose();
      this.texture = this.make();
    }
    return base;
  }

  give(base: number): void {
    this.free.push(base);
  }

  paint(base: number, skins: readonly Skin[]): void {
    for (let i = 0; i < RUN; i++) {
      const s = skins[i] ?? skins[0] ?? { color: "#888888" };
      const at = (base + 2 * i) * 4;
      this.data.set(bytes(s.color), at);
      this.data.set(bytes(s.second ?? s.color), at + 4);
      this.data[at + 7] = s.pattern ? PATTERN_IDS.indexOf(s.pattern) + 1 : 0;
    }
    this.texture.needsUpdate = true;
  }

  mark(base: number, mark: Mark): void {
    if (this.data[base * 4 + 3] === MARKS[mark]) return;
    for (let i = 0; i < RUN; i++) this.data[(base + 2 * i) * 4 + 3] = MARKS[mark];
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export interface SurfaceUniforms {
  table: IUniform<DataTexture>;
  accent: IUniform<Color>;
  slotBase: IUniform<number>;
  opacity: IUniform<number>;
  /** The plane of the section: what's in front of it stays. */
  section: IUniform<Vector4>;
}

const vertexShader = /* glsl */ `
  uniform sampler2D table;
  uniform int slotBase;
  in float slot;
  flat out vec4 vSurface;
  flat out vec4 vPattern;
  out vec3 vPlace;
  out vec3 vFace;
  out vec3 vNormal;
  out vec3 vWorld;
  void main() {
    int i = slotBase + 2 * int(slot + 0.5);
    vSurface = texelFetch(table, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0);
    vPattern = texelFetch(table, ivec2(i % ${WIDTH} + 1, i / ${WIDTH}), 0);
    vPlace = position;
    vFace = normal;
    vNormal = mat3(modelMatrix) * normal;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The clean look: flat colors, lit by which way a face looks [VIEW-08].
 */
const fragmentShader = /* glsl */ `
  uniform vec3 accent;
  uniform float opacity;
  flat in vec4 vSurface;
  flat in vec4 vPattern;
  in vec3 vPlace;
  in vec3 vFace;
  in vec3 vNormal;
  out vec4 color;
  in vec3 vWorld;
  #ifdef SECTION
    uniform vec4 section;
  #endif
  #define gl_FragColor color
  const vec4 PATTERNS[${PATTERN_IDS.length}] = vec4[](${PATTERN_IDS.map((p) => `vec4(${PATTERNS[p].map((n) => n.toFixed(3)).join()})`).join()});
  float chance(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(chance(i), chance(i + vec2(1, 0)), f.x),
      mix(chance(i + vec2(0, 1)), chance(i + vec2(1, 1)), f.x), f.y);
  }
  /** How much of the other color there is, and how light this board or tile is. */
  vec2 pattern(vec4 p, vec2 uv, float px) {
    float kind = p.x;
    vec2 size = p.yz;
    float line = max(p.w, px);
    // Too small to see, it's an even color.
    float seen = 1.0 - smoothstep(0.25, 0.6, px / min(size.x, size.y));
    if (kind > 6.5) {
      if (kind > 7.5) {
        float wave = uv.x + 0.6 * uv.y + 14.0 * noise(uv / 17.0) + 5.0 * noise(uv / 5.0);
        float d = abs(fract(wave / size.x) - 0.5);
        return vec2(0.75 * (1.0 - smoothstep(0.0, size.y, d)) * noise(uv / 9.0 + 7.0), 1.0);
      }
      float grain = step(1.0 - size.y, noise(uv / size.x));
      seen = 1.0 - smoothstep(0.4, 1.2, px / size.x);
      return vec2(mix(size.y, grain, seen), 1.0);
    }
    vec2 cell, at, whole = size;
    if (kind > 5.5) {
      vec2 q = vec2(uv.x + uv.y, uv.y - uv.x) * 0.70711 / size.x;
      float n = size.y / size.x;
      vec2 i = floor(q), f = fract(q);
      float c = mod(i.x - i.y, 2.0 * n);
      bool flat_ = c < n;
      at = (flat_ ? vec2(c + f.x, f.y) : vec2(2.0 * n - 1.0 - c + f.y, f.x)) * size.x;
      cell = flat_ ? vec2(i.x - c, i.y) : vec2(i.x, i.y - (2.0 * n - 1.0 - c) + 0.5);
      whole = vec2(size.y, size.x);
    } else if (kind > 4.5) {
      vec2 r = vec2(1.0, 1.7320508) * size.x, h = r * 0.5;
      vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
      vec2 g = dot(a, a) < dot(b, b) ? a : b;
      float d = size.x * 0.5 - max(abs(g.x), dot(abs(g), vec2(0.5, 0.8660254)));
      return vec2(mix(0.12, 1.0 - smoothstep(line * 0.5 - px * 0.5, line * 0.5 + px * 0.5, d), seen), 1.0);
    } else {
      vec2 q = uv / size;
      float row = floor(q.y);
      if (kind < 1.5) q.x += chance(vec2(row, 3.0));
      else if (kind > 2.5 && kind < 3.5) q.x += 0.5 * mod(row, 2.0);
      cell = floor(q);
      at = fract(q) * size;
    }
    vec2 edge = min(at, whole - at);
    float d = min(edge.x, edge.y);
    float joint = 1.0 - smoothstep(line * 0.5 - px * 0.5, line * 0.5 + px * 0.5, d);
    if (kind > 3.5 && kind < 4.5) return vec2(mix(0.5, mod(cell.x + cell.y, 2.0), seen), 1.0);
    joint *= min(1.0, p.w / line * 1.6);
    float spread = kind < 1.5 || kind > 5.5 ? 0.16 : 0.05;
    return vec2(joint * seen, 1.0 + (chance(cell) - 0.5) * spread * seen);
  }
  void main() {
    #ifdef SECTION
      if (dot(section.xyz, vWorld) + section.w < 0.0) discard;
    #endif
    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    float sun = max(0.0, dot(n, normalize(vec3(-0.45, -0.75, 0.9))));
    float sky = 0.5 + 0.5 * n.z;
    float side = 0.06 * n.x;
    // Light from the floor and the ground, on ceilings and eaves.
    float back = 0.34 * max(0.0, -n.z);
    float light = 0.42 + 0.22 * sky + 0.42 * sun + side + back;
    vec3 own = vSurface.rgb;
    int which = int(vPattern.a * 255.0 + 0.5);
    if (which > 0) {
      vec3 f = abs(vFace);
      vec2 uv = f.z > 0.6 ? vPlace.xy : f.y > f.x ? vPlace.xz : vPlace.yz;
      float px = max(length(dFdx(uv)), length(dFdy(uv)));
      vec2 p = pattern(PATTERNS[which - 1], uv, px);
      own = mix(own * p.y, vPattern.rgb, p.x);
    }
    vec3 base = mix(own, accent, vSurface.a > 0.75 ? 0.6 : vSurface.a > 0.25 ? 0.25 : 0.0);
    color = vec4(base * min(light, 1.1), vSurface.a > 0.25 ? max(opacity, 0.55) : opacity);
    #include <colorspace_fragment>
  }
`;

/** One for solid things and one for glass. Each mesh says where its run starts as it's drawn. */
export function surfaceMaterial(
  shared: Omit<SurfaceUniforms, "slotBase" | "opacity">,
  { glass = false, section = false } = {},
) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    uniforms: {
      ...shared,
      slotBase: { value: 0 },
      opacity: { value: glass ? 0.35 : 1 },
    } satisfies SurfaceUniforms as unknown as Record<string, IUniform>,
    defines: section ? { SECTION: 1 } : {},
    transparent: glass,
    depthWrite: !glass,
    ...(glass ? { side: DoubleSide } : {}),
    polygonOffset: !glass, // behind its edge lines
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

/** Tells the shared material which piece it's drawing. */
export function useSlots(mesh: Mesh, base: number): void {
  mesh.onBeforeRender = (_r, _s, _c, _g, material) => {
    const m = material as ShaderMaterial;
    (m.uniforms.slotBase as IUniform<number>).value = base;
    m.uniformsNeedUpdate = true;
  };
}
