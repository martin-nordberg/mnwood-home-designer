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

const WIDTH = 64;
/** Entries for each piece: as many as any piece has surfaces. */
export const RUN = 5;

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
    const base = this.free.pop() ?? this.next++ * RUN;
    if (base + RUN > WIDTH * this.rows) {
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

  paint(base: number, colors: readonly string[]): void {
    for (let i = 0; i < RUN; i++)
      this.data.set(bytes(colors[i] ?? colors[0] ?? "#888888"), (base + i) * 4);
    this.texture.needsUpdate = true;
  }

  mark(base: number, mark: Mark): void {
    if (this.data[base * 4 + 3] === MARKS[mark]) return;
    for (let i = 0; i < RUN; i++) this.data[(base + i) * 4 + 3] = MARKS[mark];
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
  out vec3 vNormal;
  out vec3 vWorld;
  void main() {
    int i = slotBase + int(slot + 0.5);
    vSurface = texelFetch(table, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0);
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
  in vec3 vNormal;
  out vec4 color;
  in vec3 vWorld;
  #ifdef SECTION
    uniform vec4 section;
  #endif
  #define gl_FragColor color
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
    vec3 base = mix(vSurface.rgb, accent, vSurface.a > 0.75 ? 0.6 : vSurface.a > 0.25 ? 0.25 : 0.0);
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
