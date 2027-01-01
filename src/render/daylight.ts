/**
 * The light of the shaded look (design §10.4) [VIEW-08, VIEW-10]: the sun, a map of its shadows,
 * and the sky. The shadows are drawn anew only when something that casts them changes, and not
 * when one only looks around.
 */

import {
  type Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DepthTexture,
  DoubleSide,
  GLSL3,
  type IUniform,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  UnsignedIntType,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Sun } from "../derive/sun.ts";

/** What casts shadows is also on this layer. */
export const CASTS = 1;
const SIZE = 4096;

export interface DaylightUniforms {
  sunDir: IUniform<Vector3>;
  sunColor: IUniform<Color>;
  skyColor: IUniform<Color>;
  groundColor: IUniform<Color>;
  zenith: IUniform<Color>;
  horizon: IUniform<Color>;
  shadowMap: IUniform<Texture | null>;
  shadowMatrix: IUniform<Matrix4>;
  /** How large one dot of the map is in the world. */
  shadowDot: IUniform<number>;
}

/** The sky in a direction. It's brighter around the sun. */
export const skyGlsl = /* glsl */ `
  uniform vec3 sunDir, sunColor, zenith, horizon;
  vec3 skyAt(vec3 d) {
    float up = clamp(d.z, 0.0, 1.0);
    vec3 c = mix(horizon, zenith, pow(up, 0.55));
    float near = max(0.0, dot(normalize(d), sunDir));
    return c + sunColor * (0.10 * pow(near, 8.0) + 0.25 * pow(near, 220.0));
  }
`;

const mix = (a: string, b: string, t: number) =>
  new Color(a).lerp(new Color(b), Math.max(0, Math.min(1, t)));
const ramp = (v: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export class Daylight {
  readonly uniforms: DaylightUniforms = {
    sunDir: { value: new Vector3(0, -0.7, 0.7) },
    sunColor: { value: new Color() },
    skyColor: { value: new Color() },
    groundColor: { value: new Color() },
    zenith: { value: new Color() },
    horizon: { value: new Color() },
    shadowMap: { value: null },
    shadowMatrix: { value: new Matrix4() },
    shadowDot: { value: 1 },
  };
  /** Behind everything, over the whole view. */
  readonly sky: Mesh;
  private target?: WebGLRenderTarget;
  private readonly camera = new OrthographicCamera();
  private readonly scene = new Scene();
  private readonly cast = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false });
  private drawn = "";

  constructor() {
    this.camera.layers.set(CASTS);
    this.scene.overrideMaterial = this.cast;
    const g = new BufferGeometry();
    g.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3),
    );
    const { sunDir, sunColor, zenith, horizon } = this.uniforms;
    this.sky = new Mesh(
      g,
      new ShaderMaterial({
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms: { sunDir, sunColor, zenith, horizon, back: { value: new Matrix4() } },
        vertexShader: /* glsl */ `
          uniform mat4 back;
          out vec3 dir;
          out float high;
          void main() {
            vec4 a = back * vec4(position.xy, -1.0, 1.0), b = back * vec4(position.xy, 1.0, 1.0);
            dir = b.xyz / b.w - a.xyz / a.w;
            high = position.y;
            gl_Position = vec4(position.xy, 1.0, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          ${skyGlsl}
          in vec3 dir;
          in float high;
          out vec4 color;
          #define gl_FragColor color
          void main() {
            // Without perspective one looks the same way everywhere.
            vec3 d = isOrthographic ? vec3(0.0, 1.0, 0.25 + 0.25 * high) : normalize(dir);
            color = vec4(min(skyAt(d), 1.0), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.sky.raycast = () => {};
    this.sky.visible = false;
    this.sky.onBeforeRender = (_r, _s, camera, _g, material) => {
      const m = material as ShaderMaterial;
      (m.uniforms.back as IUniform<Matrix4>).value
        .copy(camera.matrixWorld)
        .multiply(camera.projectionMatrixInverse);
      m.uniformsNeedUpdate = true;
    };
  }

  set({ dir, altitude }: Sun): void {
    const u = this.uniforms;
    u.sunDir.value.set(...dir).normalize();
    const day = ramp(altitude, -8, 12);
    const warm = 1 - ramp(altitude, 2, 28);
    u.sunColor.value
      .copy(mix("#fff6e6", "#ff9a52", warm))
      .multiplyScalar(0.86 * ramp(altitude, -1, 10));
    u.skyColor.value.copy(mix("#2b3550", "#b6c2d1", day));
    u.groundColor.value.copy(mix("#1d2233", "#9d978a", day));
    u.zenith.value.copy(mix("#0c1426", "#4f86c0", day));
    u.horizon.value
      .copy(mix("#1c2740", "#cfe0ec", day))
      .lerp(new Color("#f3b98a"), 0.55 * warm * day);
  }

  /** Draws the shadows, if `key` says that they would differ. */
  shade(renderer: WebGLRenderer, world: Object3D, box: Box3, key: string): void {
    const { sunDir, shadowMap, shadowMatrix, shadowDot } = this.uniforms;
    const all = `${key}/${sunDir.value.toArray().map((v) => v.toFixed(4))}`;
    if (all === this.drawn || box.isEmpty()) return;
    this.drawn = all;
    if (!this.target) {
      const size = Math.min(SIZE, renderer.capabilities.maxTextureSize);
      const depth = new DepthTexture(size, size, UnsignedIntType);
      depth.compareFunction = LessEqualCompare;
      depth.magFilter = depth.minFilter = LinearFilter;
      this.target = new WebGLRenderTarget(size, size, { format: RedFormat, depthTexture: depth });
    }
    // Just large enough for all that casts a shadow. What only catches one can lie outside.
    const cam = this.camera;
    const dir = sunDir.value;
    cam.position.set(0, 0, 0);
    cam.up.set(0, Math.abs(dir.z) > 0.95 ? 1 : 0, Math.abs(dir.z) > 0.95 ? 0 : 1);
    cam.lookAt(dir.clone().negate());
    cam.updateMatrixWorld(true);
    const seen = box.clone().applyMatrix4(cam.matrixWorldInverse);
    cam.left = seen.min.x - 2;
    cam.right = seen.max.x + 2;
    cam.bottom = seen.min.y - 2;
    cam.top = seen.max.y + 2;
    cam.near = -seen.max.z - 2;
    cam.far = -seen.min.z + 2;
    cam.updateProjectionMatrix();
    shadowDot.value = Math.max(cam.right - cam.left, cam.top - cam.bottom) / this.target.width;
    shadowMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);
    // Borrowed: its own parent stays as it is.
    this.scene.children = [world];
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.setRenderTarget(null);
    this.scene.children = [];
    shadowMap.value = this.target.depthTexture;
  }

  dispose(): void {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.cast.dispose();
    this.sky.geometry.dispose();
    (this.sky.material as ShaderMaterial).dispose();
  }
}
