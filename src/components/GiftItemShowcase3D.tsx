import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GiftItemId } from '../../shared/giftCatalog';
import { createGiftItemMesh, createSoftShadowTexture, detectSoftwareGl } from '../three/giftModels3D';

/**
 * Compact interactive 3D turntable showcase for a single 3D gift model (e.g., Red Rose,
 * Teddy Bear, Snow Globe) used when inspecting a gift box inside the Tree Room or on /gift/:publicId.
 */
export function GiftItemShowcase3D({
  itemId,
  dark = false,
  className = 'h-56 w-full',
}: {
  itemId: GiftItemId;
  dark?: boolean;
  className?: string;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.97;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const w = Math.max(180, container.clientWidth);
    const h = Math.max(180, container.clientHeight);
    renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dark ? 0x1e2724 : 0xf5eee8);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.38;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    camera.position.set(0.4, 1.35, 2.55);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.target.set(0, 0.55, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xfff5ec, 0xe4d0c5, 0.78));
    const key = new THREE.DirectionalLight(0xffeedb, 1.12);
    key.position.set(3, 5, 4);
    scene.add(key);

    const shadowTex = createSoftShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.7 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    scene.add(shadow);

    const giftGroup = createGiftItemMesh(itemId, isSoftwareGl);
    giftGroup.scale.setScalar(1.45);
    giftGroup.position.y = 0.04;
    scene.add(giftGroup);

    // Auto-fit camera distance & vertical center to model bounds so tall gifts (like Red Rose) stay centered with generous headroom
    const bounds = new THREE.Box3().setFromObject(giftGroup);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.9);
    const fitDist = Math.max(2.6, maxDim * 2.35);
    controls.target.set(center.x, center.y, center.z);
    camera.position.set(center.x + fitDist * 0.22, center.y + fitDist * 0.36, center.z + fitDist * 0.95);
    controls.update();

    let disposed = false;
    let frameId = 0;
    let busy = false;
    let dirty = false;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 40);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        dirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          busy = false;
          if (dirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nw = Math.max(180, container.clientWidth);
      const nh = Math.max(180, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      shadowTex.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
      });
      renderer.dispose();
      if (container) container.innerHTML = '';
    };
  }, [itemId, dark]);

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-xl touch-none select-none ${className}`}
      aria-label={`Interactive 3D view of ${itemId}`}
    />
  );
}
