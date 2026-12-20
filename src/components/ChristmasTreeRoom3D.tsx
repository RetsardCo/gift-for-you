import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  clampRoomGiftPosition,
  ROOM_FLOOR_BOUNDS,
  type GiftCardDesignId,
  type RoomTheme,
} from '../../shared/giftCatalog';
import type { RoomGiftItem } from '../../shared/types';
import {
  createChristmasTreeMesh,
  createRadialFloorAlphaTexture,
  createSoftShadowTexture,
  createWrappedRoomGiftBox,
  detectSoftwareGl,
} from '../three/giftModels3D';

export interface PlacementPreview {
  boxColor: string;
  ribbonColor: string;
  toName: string;
  fromName: string;
  cardDesign: GiftCardDesignId;
  posX: number;
  posZ: number;
  rotationY: number;
}

export interface ChristmasTreeRoom3DProps {
  theme: RoomTheme;
  gifts: RoomGiftItem[];
  selectedGiftId: string | null;
  onSelectGift: (gift: RoomGiftItem) => void;
  onHoverGift?: (gift: RoomGiftItem | null) => void;
  placementMode: boolean;
  placementPreview: PlacementPreview | null;
  onPlacementMove?: (posX: number, posZ: number) => void;
  className?: string;
}

const THEME_PALETTE: Record<
  RoomTheme,
  { bg: number; floor: number; rug: number; rugRing: number; hemiSky: number; hemiGround: number }
> = {
  'bright-studio': {
    bg: 0xf3ece6,
    floor: 0xf3ece6,
    rug: 0xe8dcd1,
    rugRing: 0xd8c4b4,
    hemiSky: 0xfff5ec,
    hemiGround: 0xe6d4ca,
  },
  'cozy-cabin': {
    bg: 0xeee3d8,
    floor: 0xe3d3c3,
    rug: 0xc26774,
    rugRing: 0xdfba68,
    hemiSky: 0xfff4e6,
    hemiGround: 0x8e6b54,
  },
  'twilight-pine': {
    bg: 0x131d19,
    floor: 0x192520,
    rug: 0x22332c,
    rugRing: 0xc9a04c,
    hemiSky: 0xc8daf0,
    hemiGround: 0x241c16,
  },
};

const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();

/**
 * Full-viewport Collaborative 3D Christmas Tree Room:
 * - Lush multi-tiered 3D Christmas Tree in the center with ornaments, glowing star & fairy lights
 * - All visitors' wrapped gift boxes placed at their persisted (posX, posZ, rotationY) coordinates
 * - Click any gift box to inspect its Christmas Gift Card & 3D gift
 * - Placement Mode: raycasted floor target + translucent 3D ghost gift box so users can place
 *   their gift box literally anywhere around the tree!
 */
export function ChristmasTreeRoom3D({
  theme,
  gifts,
  selectedGiftId,
  onSelectGift,
  onHoverGift,
  placementMode,
  placementPreview,
  onPlacementMove,
  className = '',
}: ChristmasTreeRoom3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    theme,
    gifts,
    selectedGiftId,
    onSelectGift,
    onHoverGift,
    placementMode,
    placementPreview,
    onPlacementMove,
  });
  propsRef.current = {
    theme,
    gifts,
    selectedGiftId,
    onSelectGift,
    onHoverGift,
    placementMode,
    placementPreview,
    onPlacementMove,
  };

  const syncBoxesRef = useRef<(() => void) | null>(null);
  const syncGhostRef = useRef<(() => void) | null>(null);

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
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pal = THEME_PALETTE[propsRef.current.theme] ?? THEME_PALETTE['bright-studio'];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.bg);
    scene.fog = new THREE.FogExp2(pal.bg, 0.018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = propsRef.current.theme === 'twilight-pine' ? 0.34 : 0.38;
    pmrem.dispose();

    // Sweeping camera angle framed to celebrate the GIANT Christmas Tree + gift rug below
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 110);
    camera.position.set(0, 9.0, 16.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 7.2;
    controls.maxDistance = 24.5;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 2.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.update();

    const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffeedb, 1.15);
    keyLight.position.set(6.5, 14.0, 7.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 38;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e9ff, 0.45);
    rimLight.position.set(-7.0, 7.5, -6.5);
    scene.add(rimLight);

    const shadowTex = createSoftShadowTexture();

    // Seamless radial-fade Studio Room Floor (zero visible horizon edge!) + Circular Gift Placement Rug
    const floorAlphaTex = createRadialFloorAlphaTexture(512);
    const floorMat = new THREE.MeshStandardMaterial({
      color: pal.floor,
      roughness: 0.94,
      metalness: 0.0,
      alphaMap: floorAlphaTex,
      transparent: true,
      depthWrite: false,
    });
    const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(30, 64), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const rugMat = new THREE.MeshStandardMaterial({ color: pal.rug, roughness: 0.92, metalness: 0.0 });
    const rugMesh = new THREE.Mesh(new THREE.CylinderGeometry(ROOM_FLOOR_BOUNDS.MAX_RADIUS + 0.45, ROOM_FLOOR_BOUNDS.MAX_RADIUS + 0.5, 0.03, 48), rugMat);
    rugMesh.position.y = 0.015;
    rugMesh.receiveShadow = true;
    scene.add(rugMesh);

    const rugRingMat = new THREE.MeshStandardMaterial({ color: pal.rugRing, roughness: 0.85 });
    const rugBorder = new THREE.Mesh(
      new THREE.RingGeometry(ROOM_FLOOR_BOUNDS.MAX_RADIUS + 0.2, ROOM_FLOOR_BOUNDS.MAX_RADIUS + 0.36, 48),
      rugRingMat
    );
    rugBorder.rotation.x = -Math.PI / 2;
    rugBorder.position.y = 0.034;
    scene.add(rugBorder);

    // GIANT Centerpiece 3D Christmas Tree (~8.1 units tall!)
    const tree = createChristmasTreeMesh({ scale: 1.38, isSoftwareGl });
    tree.position.y = 0.03;
    scene.add(tree);

    const treeShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 6.4),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.78 })
    );
    treeShadow.rotation.x = -Math.PI / 2;
    treeShadow.position.y = 0.032;
    scene.add(treeShadow);

    // Placement Zone Ring (visible only when user is choosing where to place their gift box!)
    const placementZoneGroup = new THREE.Group();
    const outerGuide = new THREE.Mesh(
      new THREE.RingGeometry(ROOM_FLOOR_BOUNDS.MAX_RADIUS - 0.08, ROOM_FLOOR_BOUNDS.MAX_RADIUS, 64),
      new THREE.MeshBasicMaterial({ color: 0x1e5b40, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    outerGuide.rotation.x = -Math.PI / 2;
    outerGuide.position.y = 0.04;
    const innerGuide = new THREE.Mesh(
      new THREE.RingGeometry(ROOM_FLOOR_BOUNDS.MIN_RADIUS - 0.06, ROOM_FLOOR_BOUNDS.MIN_RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: 0xc8232c, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    innerGuide.rotation.x = -Math.PI / 2;
    innerGuide.position.y = 0.04;
    placementZoneGroup.add(outerGuide, innerGuide);
    placementZoneGroup.visible = false;
    scene.add(placementZoneGroup);

    // Placed Gift Boxes Container
    const boxesGroup = new THREE.Group();
    scene.add(boxesGroup);
    let boxDisposers: Array<() => void> = [];
    let boxHitProxies: THREE.Object3D[] = [];

    // Selection highlight ring under selected/hovered box
    const highlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.68, 32),
      new THREE.MeshBasicMaterial({ color: 0xc8232c, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    highlightRing.rotation.x = -Math.PI / 2;
    highlightRing.position.y = 0.042;
    highlightRing.visible = false;
    scene.add(highlightRing);

    // Ghost Gift Box Container (for floor placement mode)
    const ghostRoot = new THREE.Group();
    scene.add(ghostRoot);
    let ghostDispose: (() => void) | null = null;
    let ghostStyleKey = '';

    const ghostTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.72, 32),
      new THREE.MeshBasicMaterial({ color: 0x1e5b40, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    ghostTargetRing.rotation.x = -Math.PI / 2;
    ghostTargetRing.position.y = 0.045;
    ghostRoot.add(ghostTargetRing);
    ghostRoot.visible = false;

    // On-demand render + Software WebGL fence
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;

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
          frameId = window.setTimeout(cb, 32);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function rebuildPlacedBoxes() {
      // Clear previous boxes
      while (boxesGroup.children.length > 0) boxesGroup.remove(boxesGroup.children[0]);
      boxDisposers.forEach((d) => d());
      boxDisposers = [];
      boxHitProxies = [];

      // Update theme colors too
      const nextPal = THEME_PALETTE[propsRef.current.theme] ?? THEME_PALETTE['bright-studio'];
      scene.background = new THREE.Color(nextPal.bg);
      scene.fog = new THREE.FogExp2(nextPal.bg, 0.025);
      floorMat.color.setHex(nextPal.floor);
      rugMat.color.setHex(nextPal.rug);
      rugRingMat.color.setHex(nextPal.rugRing);

      for (const item of propsRef.current.gifts) {
        const { group, dispose } = createWrappedRoomGiftBox({
          boxColor: item.boxColor,
          ribbonColor: item.ribbonColor,
          toName: item.recipientName,
          fromName: item.senderName,
          cardDesign: item.giftCardDesign,
          scale: 1.05,
          isSoftwareGl,
        });
        group.position.set(item.posX, 0.03, item.posZ);
        group.rotation.y = item.rotationY;
        boxesGroup.add(group);
        boxDisposers.push(dispose);

        const bShadow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.45, 1.45),
          new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 })
        );
        bShadow.rotation.x = -Math.PI / 2;
        bShadow.position.set(item.posX, 0.034, item.posZ);
        boxesGroup.add(bShadow);
        boxDisposers.push(() => {
          bShadow.geometry.dispose();
          (bShadow.material as THREE.Material).dispose();
        });

        const proxy = new THREE.Mesh(
          new THREE.BoxGeometry(0.96, 0.96, 0.96),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.position.set(item.posX, 0.48, item.posZ);
        proxy.userData.roomGift = item;
        boxesGroup.add(proxy);
        boxHitProxies.push(proxy);
        boxDisposers.push(() => {
          proxy.geometry.dispose();
          (proxy.material as THREE.Material).dispose();
        });
      }

      const sel = propsRef.current.gifts.find((g) => g.id === propsRef.current.selectedGiftId);
      if (sel) {
        highlightRing.position.set(sel.posX, 0.042, sel.posZ);
        highlightRing.visible = true;
      } else {
        highlightRing.visible = false;
      }

      requestRender();
    }

    function syncGhostBox() {
      const { placementMode: active, placementPreview: preview } = propsRef.current;
      placementZoneGroup.visible = active;

      if (!active || !preview) {
        ghostRoot.visible = false;
        requestRender();
        return;
      }

      ghostRoot.visible = true;
      const styleKey = `${preview.boxColor}|${preview.ribbonColor}|${preview.cardDesign}|${preview.toName}|${preview.fromName}`;
      if (styleKey !== ghostStyleKey) {
        ghostStyleKey = styleKey;
        if (ghostDispose) {
          ghostDispose();
          ghostDispose = null;
        }
        // Remove previous ghost mesh (keep ghostTargetRing at index 0)
        while (ghostRoot.children.length > 1) {
          ghostRoot.remove(ghostRoot.children[1]);
        }
        const built = createWrappedRoomGiftBox({
          boxColor: preview.boxColor,
          ribbonColor: preview.ribbonColor,
          toName: preview.toName || 'Recipient',
          fromName: preview.fromName || 'You',
          cardDesign: preview.cardDesign,
          scale: 1.08,
          isSoftwareGl,
          isGhost: true,
        });
        built.group.position.y = 0.05;
        ghostRoot.add(built.group);
        ghostDispose = built.dispose;
      }

      ghostRoot.position.set(preview.posX, 0, preview.posZ);
      if (ghostRoot.children[1]) {
        ghostRoot.children[1].rotation.y = preview.rotationY;
      }
      requestRender();
    }

    syncBoxesRef.current = rebuildPlacedBoxes;
    syncGhostRef.current = syncGhostBox;

    rebuildPlacedBoxes();
    syncGhostBox();

    // Pointer Interaction: Click boxes to inspect OR tap/move floor in Placement Mode!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let lastMoveCheck = 0;

    const setPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const projectToFloor = (e: PointerEvent): { x: number; z: number } | null => {
      setPointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.ray.intersectPlane(_floorPlane, _hitPoint);
      if (!hit) return null;
      return clampRoomGiftPosition(_hitPoint.x, _hitPoint.z);
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 40) return;
      lastMoveCheck = now;

      if (propsRef.current.placementMode) {
        renderer.domElement.style.cursor = 'crosshair';
        return;
      }

      setPointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(boxHitProxies, false);
      if (hits.length > 0) {
        const item = hits[0].object.userData.roomGift as RoomGiftItem;
        renderer.domElement.style.cursor = 'pointer';
        propsRef.current.onHoverGift?.(item);
      } else {
        renderer.domElement.style.cursor = 'grab';
        propsRef.current.onHoverGift?.(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 8) return; // Was an orbit drag

      if (propsRef.current.placementMode) {
        const floorPos = projectToFloor(e);
        if (floorPos) {
          propsRef.current.onPlacementMove?.(floorPos.x, floorPos.z);
        }
        return;
      }

      setPointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(boxHitProxies, false);
      if (hits.length > 0) {
        const item = hits[0].object.userData.roomGift as RoomGiftItem;
        propsRef.current.onSelectGift(item);
      }
    };

    controls.addEventListener('change', requestRender);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(300, container.clientHeight);
      camera.aspect = nw / nh;
      camera.fov = nw < 640 ? 48 : 38;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    ro.observe(container);

    if (!isSoftwareGl) renderer.compile(scene, camera);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      boxDisposers.forEach((d) => d());
      if (ghostDispose) ghostDispose();
      floorAlphaTex.dispose();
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
  }, []);

  useEffect(() => {
    syncBoxesRef.current?.();
  }, [theme, gifts, selectedGiftId]);

  useEffect(() => {
    syncGhostRef.current?.();
  }, [placementMode, placementPreview]);

  return (
    <div
      ref={mountRef}
      data-testid="christmas-tree-room-canvas"
      className={`h-full w-full touch-none select-none ${className}`}
      aria-label="Interactive 3D Christmas Tree Room with placed gift boxes"
    />
  );
}
