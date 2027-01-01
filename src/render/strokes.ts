/**
 * The pencil lines of the sketch look (design §10.4) [VIEW-08]. Each edge is drawn twice, a little
 * off and past its ends. How it wobbles goes by where the edge is in its piece, so a line stays
 * as it is while one looks around.
 */

import {
  BufferAttribute,
  type BufferGeometry,
  DoubleSide,
  GLSL3,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type IUniform,
  ShaderMaterial,
  Sphere,
  Vector2,
  type Vector4,
} from "three";

/** Pieces that one line is made of, so that it can bend. */
const PARTS = 7;
export const PAPER = "#f5f0e4";

/** One line, drawn twice: how far along, which side of it, and which stroke. */
const line = (() => {
  const out: number[] = [];
  for (const stroke of [0, 1])
    for (let i = 0; i < PARTS; i++) {
      const [s, e] = [i / PARTS, (i + 1) / PARTS];
      for (const [t, side] of [
        [s, -1],
        [e, -1],
        [e, 1],
        [s, -1],
        [e, 1],
        [s, 1],
      ] as const)
        out.push(t, side, stroke);
    }
  return new BufferAttribute(new Float32Array(out), 3);
})();

const known = new WeakMap<BufferGeometry, InstancedBufferGeometry>();

/** The same edges, as strokes. They share their numbers with the plain lines. */
export function strokesOf(edges: BufferGeometry): InstancedBufferGeometry {
  let g = known.get(edges);
  if (g) return g;
  g = new InstancedBufferGeometry();
  const points = edges.getAttribute("position")?.array as Float32Array | undefined;
  const ends = new InstancedInterleavedBuffer(points ?? new Float32Array(), 6);
  g.setAttribute("position", line);
  g.setAttribute("from", new InterleavedBufferAttribute(ends, 3, 0));
  g.setAttribute("to", new InterleavedBufferAttribute(ends, 3, 3));
  g.instanceCount = (points?.length ?? 0) / 6;
  if (points?.length) edges.computeBoundingSphere();
  g.boundingSphere = edges.boundingSphere ?? new Sphere();
  const made = g;
  edges.addEventListener("dispose", () => made.dispose());
  known.set(edges, g);
  return g;
}

export interface StrokeUniforms {
  /** Of the view, in dots. */
  size: IUniform<Vector2>;
  /** Dots to a pixel, so that lines are as thick on a fine screen. */
  fine: IUniform<number>;
  section: IUniform<Vector4>;
  cut: IUniform<boolean>;
}

export const strokeMaterial = (section: IUniform<Vector4>) =>
  new ShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      size: { value: new Vector2(1, 1) },
      fine: { value: 1 },
      cut: { value: false },
      section,
    } satisfies StrokeUniforms as unknown as Record<string, IUniform>,
    vertexShader: /* glsl */ `
      uniform vec2 size;
      uniform float fine;
      in vec3 from;
      in vec3 to;
      out float dark;
      out float across;
      out vec3 world;
      float chance(vec3 p) {
        return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      /** A little nearer than the faces beside it, so that it isn't lost in them. */
      vec4 seen(vec3 p) {
        vec4 v = modelViewMatrix * vec4(p, 1.0);
        v.xyz += isOrthographic ? vec3(0.0, 0.0, 0.9) : normalize(-v.xyz) * 0.9;
        return projectionMatrix * v;
      }
      void main() {
        float stroke = position.z;
        vec4 a = seen(from), b = seen(to);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        // An end behind the eye.
        if (a.w < 0.5 && b.w < 0.5) return;
        if (a.w < 0.5) a = mix(b, a, (b.w - 0.5) / (b.w - a.w));
        if (b.w < 0.5) b = mix(a, b, (a.w - 0.5) / (a.w - b.w));
        vec2 half_ = size * 0.5 / fine;
        vec2 p = a.xy / a.w * half_, q = b.xy / b.w * half_;
        float l = distance(p, q);
        // Small things would only be a gray spot.
        float shown = smoothstep(2.5, 11.0, l);
        if (shown < 0.02) return;
        float seed = chance(floor(from * 8.0) + floor(to * 8.0) * 1.7 + stroke * 11.0);
        vec2 u = (q - p) / l, n = vec2(-u.y, u.x);
        float past = min(l * 0.06, 1.5 + 5.0 * seed) * (stroke < 0.5 ? 1.0 : 0.4);
        float t = position.x;
        float x = mix(-past, l + past, t);
        float off = min(1.3, 0.25 + l * 0.006);
        // One slow bend and one quicker, and the ends not quite in place.
        float bend = sin(t * 3.14159) * (seed - 0.5) * 2.4
          + 0.5 * sin(t * (5.0 + 4.0 * seed) + 40.0 * seed)
          + (stroke - 0.5) * (0.9 + seed);
        vec2 s = p + u * x + n * (bend * off + position.y * (0.55 + 0.3 * fract(seed * 7.0)));
        float k = clamp(x / l, 0.0, 1.0);
        // Depth goes evenly over the screen, and not over the line.
        float z = mix(a.z / a.w, b.z / b.w, k);
        gl_Position = vec4(s / half_, z, 1.0);
        dark = shown * (stroke < 0.5 ? 0.72 : 0.42) * (0.8 + 0.3 * sin(t * 6.0 + 30.0 * seed));
        across = position.y;
        world = (modelMatrix * vec4(mix(from, to, k), 1.0)).xyz;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec4 section;
      uniform bool cut;
      in float dark;
      in float across;
      in vec3 world;
      out vec4 color;
      #define gl_FragColor color
      void main() {
        if (cut && dot(section.xyz, world) + section.w < 0.0) discard;
        color = vec4(0.035, 0.032, 0.03, dark * (1.0 - 0.5 * abs(across)));
        #include <colorspace_fragment>
      }
    `,
  });
