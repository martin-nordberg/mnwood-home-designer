/** A small orbiting 3-D view for the Phase 0 trials. The app's own viewports replace it (0.9). */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { MeshData } from "../geometry/kernel/interface.ts";

export interface Shown {
  mesh: MeshData;
  /** Color per tag, or one for all. */
  color: number | ((tag: number) => number);
  opacity?: number;
}

export function createView(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(devicePixelRatio);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe8ee);
  const camera = new THREE.PerspectiveCamera(35, 1, 10, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-0.6, -1, 1.4);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8678, 1.3));
  const group = new THREE.Group();
  scene.add(group);

  const draw = () => renderer.render(scene, camera);
  controls.addEventListener("change", draw);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(host);

  return {
    show(items: Shown[]) {
      for (const o of [...group.children] as THREE.Mesh[]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
        group.remove(o);
      }
      for (const { mesh, color, opacity = 1 } of items) {
        const indexed = new THREE.BufferGeometry();
        indexed.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
        indexed.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
        const g = indexed.toNonIndexed();
        g.computeVertexNormals();
        const c = new THREE.Color();
        const colors = new Float32Array(mesh.indices.length * 3);
        for (let i = 0; i < mesh.indices.length; i++) {
          const tag = mesh.tags[Math.floor(i / 3)] as number;
          c.set(typeof color === "number" ? color : color(tag)).toArray(colors, i * 3);
        }
        g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        const m = new THREE.MeshLambertMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          transparent: opacity < 1,
          opacity,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        group.add(new THREE.Mesh(g, m));
        const edges = new THREE.EdgesGeometry(g, 1);
        group.add(
          new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x30343a })) as never,
        );
      }
      draw();
    },
    /** Look at the scene from a direction. */
    frame(from: [number, number, number] = [-0.8, -1.3, 0.9]) {
      const box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return;
      const s = box.getBoundingSphere(new THREE.Sphere());
      controls.target.copy(s.center);
      const d = new THREE.Vector3(...from).normalize();
      camera.position.copy(s.center).addScaledVector(d, s.radius * 3.6);
      controls.update();
      draw();
    },
  };
}
