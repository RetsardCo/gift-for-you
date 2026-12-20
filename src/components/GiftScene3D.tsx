import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GiftSceneProps } from './GiftScene2D';

const RIBBON_HEX_3D: Record<string, number> = {
  crimson: 0x8b1e24,
  forest: 0x1e4635,
  'antique-gold': 0xb68b3e,
  ivory: 0xe8e0d0,
  midnight: 0x1a2840,
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates a tileable procedural paper/linen bump map using HTML5 2D Canvas.
 */
function createPaperBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 112 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, 2, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a crisp archival address label + postage stamp canvas texture.
 */
function createAddressLabelTexture(
  recipientName: string,
  senderName: string,
  postmarkCity: string,
  stampId: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle double hairline frame
  ctx.strokeStyle = 'rgba(28,25,23,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 484, 292);

  // Stamp top-right
  const stampColors: Record<string, string> = {
    'evergreen-pine': '#1E4635',
    'winter-star': '#1A2436',
    'snowy-cabin': '#8B1E24',
    'north-post': '#8B5E34',
  };
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(390, 26, 86, 102);
  ctx.strokeStyle = 'rgba(28,25,23,0.4)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(390, 26, 86, 102);
  ctx.setLineDash([]);
  ctx.fillStyle = stampColors[stampId] || '#1E4635';
  ctx.fillRect(397, 33, 72, 88);
  ctx.fillStyle = '#FAF7F2';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DEC 25', 433, 74);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#E5D3A6';
  ctx.fillText('POSTAGE', 433, 98);

  // Postmark ring
  ctx.strokeStyle = 'rgba(28,25,23,0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(342, 76, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(28,25,23,0.52)';
  ctx.font = 'bold 9px monospace';
  ctx.fillText((postmarkCity || 'NORTH POST').slice(0, 11).toUpperCase(), 342, 79);

  // Address typography cleanly positioned in the lower clear zone below the flap seal
  ctx.textAlign = 'left';
  ctx.fillStyle = '#78716C';
  ctx.font = '600 13px monospace';
  ctx.fillText('DELIVER TO', 42, 168);

  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText((recipientName || 'Recipient Name').slice(0, 20), 42, 210);

  ctx.strokeStyle = 'rgba(28,25,23,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(42, 228);
  ctx.lineTo(448, 228);
  ctx.stroke();

  ctx.fillStyle = '#57534E';
  ctx.font = '18px Georgia, serif';
  ctx.fillText(`From ${(senderName || 'Sender').slice(0, 24)}`, 42, 258);

  ctx.fillStyle = '#8B1E24';
  ctx.font = '600 12px monospace';
  ctx.fillText('SEALED FOR CHRISTMAS MORNING', 42, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft radial contact shadow texture for realistic grounding on the oak surface.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 8, 6, 0.55)');
  grad.addColorStop(0.55, 'rgba(10, 8, 6, 0.22)');
  grad.addColorStop(1, 'rgba(10, 8, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface AnimatedRefs {
  envelopeFlapPivot?: THREE.Group;
  boxLidGroup?: THREE.Group;
  ribbonBowGroup?: THREE.Group;
  waxSealGroup?: THREE.Group;
  letterSheetGroup?: THREE.Group;
}

/**
 * Composite multi-part 3D Christmas Delivery Renderer (Envelope, Wrapped Parcel, Gift Box).
 * Follows Three.js & Software-WebGL performance rules:
 * - Mounted once in a dedicated ref container; React prop updates mutate scene without tearing down WebGL.
 * - RoomEnvironment + warm key / cool hemisphere / rim lighting rig + grounded contact shadow.
 * - On-demand coalesced rendering + afterDraw() fence pacing on Software WebGL.
 */
export function GiftScene3D({
  deliveryStyle,
  recipientName,
  senderName,
  decoration,
  openProgress,
  interactive = false,
  onSealClick,
  roomMood = 'desk',
  onWebGlError,
}: GiftSceneProps & { onWebGlError?: () => void }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    deliveryStyle,
    recipientName,
    senderName,
    decoration,
    openProgress,
    interactive,
    onSealClick,
    roomMood,
  });
  propsRef.current = {
    deliveryStyle,
    recipientName,
    senderName,
    decoration,
    openProgress,
    interactive,
    onSealClick,
    roomMood,
  };

  const rebuildSubjectRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const [contextLost, setContextLost] = useState(false);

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
      onWebGlError?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(200, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      onWebGlError?.();
    };
    const onRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored, false);

    const scene = new THREE.Scene();
    const bgHex = propsRef.current.roomMood === 'gift-room' ? 0x131c18 : 0xf2ece1;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, propsRef.current.roomMood === 'gift-room' ? 0.115 : 0.055);

    // Mandatory studio environment reflections (zero external HDRI files)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = propsRef.current.roomMood === 'gift-room' ? 0.4 : 0.45;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.35, 2.35, 5.1);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 3.2;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.target.set(0, 0.45, 0);
    // Disable damping/autoRotate on Software WebGL for crisp on-demand frames
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.update();

    // Balanced 3-point warm/cool studio lighting rig (calibrated for rich crimson & paper tones)
    const hemiLight = new THREE.HemisphereLight(
      propsRef.current.roomMood === 'gift-room' ? 0xbfd0e0 : 0xfff6ea,
      0x2c2017,
      0.52
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe1b8, 1.48);
    keyLight.position.set(3.8, 6.2, 4.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -3.5;
    keyLight.shadow.camera.right = 3.5;
    keyLight.shadow.camera.top = 3.5;
    keyLight.shadow.camera.bottom = -3.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e8ff, 0.55);
    rimLight.position.set(-4.2, 3.2, -3.5);
    scene.add(rimLight);

    // Warm tabletop pedestal + soft radial contact shadow
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const paperBump = createPaperBumpTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    const tableGeo = new THREE.CylinderGeometry(5.6, 5.7, 0.25, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      color: propsRef.current.roomMood === 'gift-room' ? 0x1a1410 : 0xe4d9c8,
      roughness: 0.72,
      metalness: 0.04,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.125;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const contactGeo = new THREE.CircleGeometry(1.95, 36);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: propsRef.current.roomMood === 'gift-room' ? 0.65 : 0.42,
    });
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.y = 0.015;
    scene.add(contactMesh);

    // Subtle decorative brass candlestick / evergreen pine accents grounded in background
    const decorGroup = new THREE.Group();
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1d4734, roughness: 0.82, metalness: 0.02 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29848, roughness: 0.26, metalness: 0.88 });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0x9c1b24, roughness: 0.3, metalness: 0.05 });

    // Grounded evergreen sprig accent near rear-left edge of desk
    const sprigGroup = new THREE.Group();
    sprigGroup.position.set(-1.95, 0.04, -1.05);
    sprigGroup.rotation.y = 0.42;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x4b3421, roughness: 0.9 }));
    stem.rotation.z = Math.PI / 2;
    sprigGroup.add(stem);
    for (let i = 0; i < 6; i++) {
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 6), pineMat);
      needle.position.set(-0.32 + i * 0.13, 0.03, (i % 2 === 0 ? 1 : -1) * 0.12);
      needle.rotation.z = Math.PI / 2 + (i % 2 === 0 ? 0.4 : -0.4);
      needle.rotation.x = (i % 2 === 0 ? 0.3 : -0.3);
      sprigGroup.add(needle);
    }
    for (let b = 0; b < 3; b++) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), berryMat);
      berry.position.set(-0.08 + b * 0.09, 0.05, 0.04 * (b % 2 ? -1 : 1));
      sprigGroup.add(berry);
    }
    decorGroup.add(sprigGroup);

    // Subtle brass wax-seal stamp prop resting on the right rear corner
    const stampTool = new THREE.Group();
    stampTool.position.set(1.9, 0, -0.95);
    const stampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.08, 24), brassMat);
    stampBase.position.y = 0.04;
    const stampNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.18, 20), brassMat);
    stampNeck.position.y = 0.17;
    const stampHandle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.24, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x52311f, roughness: 0.48, metalness: 0.08 })
    );
    stampHandle.position.y = 0.42;
    stampTool.add(stampBase, stampNeck, stampHandle);
    decorGroup.add(stampTool);
    scene.add(decorGroup);

    const subjectRoot = new THREE.Group();
    scene.add(subjectRoot);

    let animRefs: AnimatedRefs = {};
    let currentOpen = propsRef.current.openProgress;
    let labelTexture: THREE.CanvasTexture | null = null;
    const disposableMats: THREE.Material[] = [];
    const disposableGeos: THREE.BufferGeometry[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMats.push(m);
      return m;
    };

    function createWaxSealMesh(): THREE.Group {
      const group = new THREE.Group();
      const waxMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x7a161c,
          roughness: 0.22,
          metalness: 0.04,
          clearcoat: 0.72,
          clearcoatRoughness: 0.18,
        })
      );
      const disc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.055, 28)), waxMat);
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.21, 0.032, 12, 28)), waxMat);
      const crest = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.09, 0)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xd1a854, roughness: 0.28, metalness: 0.85 }))
      );
      crest.scale.set(1, 1, 0.35);
      crest.position.z = 0.032;
      group.add(disc, rim, crest);
      return group;
    }

    function createRibbonBowMesh(ribbonMat: THREE.Material): THREE.Group {
      const bow = new THREE.Group();
      const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 16, 16)), ribbonMat);
      knot.scale.set(1.1, 0.85, 1.1);
      bow.add(knot);

      // Four sculpted bow loops using CatmullRomCurve3 + TubeGeometry
      const angles = [0.35, Math.PI - 0.35, -0.35, Math.PI + 0.35];
      for (const ang of angles) {
        const dirX = Math.cos(ang);
        const dirZ = Math.sin(ang);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(dirX * 0.28, 0.24, dirZ * 0.18),
          new THREE.Vector3(dirX * 0.44, 0.06, dirZ * 0.26),
          new THREE.Vector3(0, 0.01, 0),
        ]);
        const loopMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 20, 0.048, 10, false)), ribbonMat);
        loopMesh.castShadow = true;
        bow.add(loopMesh);
      }

      // Two trailing ribbon tails
      for (const side of [-1, 1]) {
        const tailCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(side * 0.22, 0.04, 0.22),
          new THREE.Vector3(side * 0.38, -0.02, 0.38),
        ]);
        const tail = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(tailCurve, 12, 0.034, 8, false)), ribbonMat);
        bow.add(tail);
      }
      return bow;
    }

    function createOrnamentMesh(ornamentId: string): THREE.Group | null {
      if (ornamentId === 'none') return null;
      const g = new THREE.Group();
      if (ornamentId === 'brass-bell') {
        const bell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 18, 18)), brassMat);
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.06, 0.018, 8, 16)), brassMat);
        ring.position.y = 0.15;
        g.add(bell, ring);
      } else if (ornamentId === 'star-charm') {
        const star = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.16, 0)), brassMat);
        star.scale.set(1, 1.15, 0.35);
        g.add(star);
      } else if (ornamentId === 'dried-orange') {
        const slice = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 20)),
          trackMat(new THREE.MeshStandardMaterial({ color: 0xc96b2c, roughness: 0.72, metalness: 0.02 }))
        );
        g.add(slice);
      } else {
        // pine-sprig
        const sprig = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.42, 7)), pineMat);
        sprig.rotation.z = Math.PI / 2.3;
        const berry = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 12, 12)), berryMat);
        berry.position.set(0.05, 0.06, 0.05);
        g.add(sprig, berry);
      }
      return g;
    }

    function createLetterSheet(): THREE.Group {
      const group = new THREE.Group();
      const sheetMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfbf7ef,
          roughness: 0.88,
          metalness: 0.02,
          bumpMap: paperBump,
          bumpScale: 0.008,
        })
      );
      const sheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 1.18, 0.022)), sheetMat);
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.62, 0.03, 0.028)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x8b1e24, roughness: 0.5 }))
      );
      trim.position.y = 0.44;
      group.add(sheet, trim);
      return group;
    }

    function clearSubject() {
      while (subjectRoot.children.length > 0) {
        subjectRoot.remove(subjectRoot.children[0]);
      }
      for (const m of disposableMats) m.dispose();
      for (const g of disposableGeos) g.dispose();
      disposableMats.length = 0;
      disposableGeos.length = 0;
      if (labelTexture) {
        labelTexture.dispose();
        labelTexture = null;
      }
      animRefs = {};
    }

    function buildSubject() {
      clearSubject();
      const { deliveryStyle: style, recipientName: rName, senderName: sName, decoration: dec, roomMood: mood } =
        propsRef.current;

      const nextBg = mood === 'gift-room' ? 0x131c18 : 0xf2ece1;
      scene.background = new THREE.Color(nextBg);
      scene.fog = new THREE.FogExp2(nextBg, mood === 'gift-room' ? 0.115 : 0.055);
      scene.environmentIntensity = mood === 'gift-room' ? 0.4 : 0.45;
      tableMat.color.setHex(mood === 'gift-room' ? 0x1a1410 : 0xe4d9c8);

      const pkgColor = new THREE.Color(dec.packageColor || '#8B1E24');
      const paperMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: pkgColor,
          roughness: 0.78,
          metalness: 0.04,
          bumpMap: paperBump,
          bumpScale: 0.015,
        })
      );
      const ribbonMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: RIBBON_HEX_3D[dec.ribbonColor] ?? 0xb68b3e,
          roughness: 0.32,
          metalness: 0.14,
          sheen: 0.65,
          sheenRoughness: 0.35,
        })
      );

      labelTexture = createAddressLabelTexture(rName, sName, dec.postmarkCity, dec.stampId, maxAniso);
      const labelMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: labelTexture,
          roughness: 0.84,
          metalness: 0.02,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );

      if (style === 'envelope') {
        // Grounded standing/tilted bespoke envelope assembly (6+ distinct parts)
        const envGroup = new THREE.Group();
        envGroup.position.set(0, 0.88, 0);
        envGroup.rotation.x = -0.22;

        // Back panel & pocket walls
        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.55, 1.66, 0.12)), paperMat);
        body.castShadow = true;
        body.receiveShadow = true;
        envGroup.add(body);

        // Front archival address face
        const labelPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.34, 1.46)), labelMat);
        labelPlane.position.set(0, 0, 0.064);
        envGroup.add(labelPlane);

        // Hinged beveled triangular flap pivoted cleanly along top edge (kept above address lines)
        const flapShape = new THREE.Shape();
        flapShape.moveTo(-1.26, 0);
        flapShape.lineTo(1.26, 0);
        flapShape.lineTo(0, -0.58);
        flapShape.closePath();

        const flapGeo = trackGeo(
          new THREE.ExtrudeGeometry(flapShape, {
            depth: 0.032,
            bevelEnabled: true,
            bevelSize: 0.015,
            bevelThickness: 0.012,
            bevelSegments: 2,
          })
        );
        const flapMesh = new THREE.Mesh(flapGeo, paperMat);
        flapMesh.castShadow = true;

        const flapPivot = new THREE.Group();
        flapPivot.position.set(0, 0.83, 0.062);
        flapPivot.add(flapMesh);
        envGroup.add(flapPivot);
        animRefs.envelopeFlapPivot = flapPivot;

        // Wax seal medallion neatly positioned at flap tip (above recipient address text)
        const seal = createWaxSealMesh();
        seal.scale.setScalar(0.86);
        seal.position.set(0, 0.25, 0.11);
        envGroup.add(seal);
        animRefs.waxSealGroup = seal;

        // Inner letter sheet emerging upward from pocket
        const letter = createLetterSheet();
        letter.position.set(0, 0.04, 0.02);
        letter.scale.setScalar(0.92);
        envGroup.add(letter);
        animRefs.letterSheetGroup = letter;

        // Optional ornament tucked cleanly into upper-left flap corner
        const ornament = createOrnamentMesh(dec.ornamentId);
        if (ornament) {
          ornament.scale.setScalar(0.85);
          ornament.position.set(-0.98, 0.62, 0.09);
          envGroup.add(ornament);
        }

        subjectRoot.add(envGroup);
      } else if (style === 'parcel') {
        // Kraft/linen wrapped postal parcel with cross ribbons, sculpted bow, address tag & ornament
        const parcelGroup = new THREE.Group();
        parcelGroup.position.set(0, 0.62, 0);

        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 1.24, 1.75)), paperMat);
        body.castShadow = true;
        body.receiveShadow = true;
        parcelGroup.add(body);

        // Top address label card
        const topLabel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.18, 0.74)), labelMat);
        topLabel.rotation.x = -Math.PI / 2;
        topLabel.position.set(-0.46, 0.626, 0.22);
        parcelGroup.add(topLabel);

        // Satin cross-ribbon bands + sculpted 4-loop bow
        const ribbonGroup = new THREE.Group();
        const bandX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.35, 1.29, 0.24)), ribbonMat);
        const bandZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 1.29, 1.8)), ribbonMat);
        const bow = createRibbonBowMesh(ribbonMat);
        bow.position.set(0, 0.66, 0);
        ribbonGroup.add(bandX, bandZ, bow);
        parcelGroup.add(ribbonGroup);
        animRefs.ribbonBowGroup = ribbonGroup;

        // Wax seal near front ribbon intersection
        const seal = createWaxSealMesh();
        seal.position.set(0, 0.02, 0.91);
        parcelGroup.add(seal);
        animRefs.waxSealGroup = seal;

        // Emerging letter
        const letter = createLetterSheet();
        letter.position.set(0, 0.15, 0);
        letter.scale.setScalar(0.85);
        letter.visible = false;
        parcelGroup.add(letter);
        animRefs.letterSheetGroup = letter;

        const ornament = createOrnamentMesh(dec.ornamentId);
        if (ornament) {
          ornament.position.set(0.32, 0.68, -0.22);
          parcelGroup.add(ornament);
        }

        subjectRoot.add(parcelGroup);
      } else {
        // Two-piece rigid luxury Gift Box (base + overhanging beveled lid + ribbon + bow + wax seal)
        const boxGroup = new THREE.Group();
        boxGroup.position.set(0, 0.56, 0);

        // Rigid base
        const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 1.12, 2.05)), paperMat);
        base.castShadow = true;
        base.receiveShadow = true;
        boxGroup.add(base);

        // Base satin bands
        const baseBandX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.09, 1.13, 0.22)), ribbonMat);
        const baseBandZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 1.13, 2.09)), ribbonMat);
        boxGroup.add(baseBandX, baseBandZ);

        // Front address plaque
        const frontLabel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.16, 0.72)), labelMat);
        frontLabel.position.set(0, -0.05, 1.055);
        boxGroup.add(frontLabel);

        // Overhanging beveled lid group (lifts cleanly upward on open!)
        const lidGroup = new THREE.Group();
        lidGroup.position.set(0, 0.58, 0);

        const lidMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.34, 2.2)), paperMat);
        lidMesh.castShadow = true;
        lidMesh.receiveShadow = true;
        const lidBandX = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.24, 0.36, 0.24)), ribbonMat);
        const lidBandZ = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.36, 2.24)), ribbonMat);
        const bow = createRibbonBowMesh(ribbonMat);
        bow.position.set(0, 0.2, 0);

        const ornament = createOrnamentMesh(dec.ornamentId);
        if (ornament) {
          ornament.position.set(-0.46, 0.22, 0.38);
          lidGroup.add(ornament);
        }

        lidGroup.add(lidMesh, lidBandX, lidBandZ, bow);
        boxGroup.add(lidGroup);
        animRefs.boxLidGroup = lidGroup;

        // Wax seal on front rim of lid
        const seal = createWaxSealMesh();
        seal.position.set(0, 0.42, 1.12);
        boxGroup.add(seal);
        animRefs.waxSealGroup = seal;

        // Emerging letter sheet inside box
        const letter = createLetterSheet();
        letter.position.set(0, 0.1, 0);
        letter.scale.setScalar(0.84);
        letter.visible = false;
        boxGroup.add(letter);
        animRefs.letterSheetGroup = letter;

        subjectRoot.add(boxGroup);
      }

      applyOpenProgress(currentOpen);
      requestRender();
    }

    function applyOpenProgress(t: number) {
      const p = Math.max(0, Math.min(1, t));

      if (animRefs.waxSealGroup) {
        const sealScale = Math.max(0.01, 1 - p * 2.1);
        animRefs.waxSealGroup.scale.setScalar(sealScale);
        animRefs.waxSealGroup.visible = p < 0.45;
      }

      if (animRefs.envelopeFlapPivot) {
        // Swing flap upward smoothly on its top hinge
        animRefs.envelopeFlapPivot.rotation.x = -p * Math.PI * 0.92;
      }

      if (animRefs.boxLidGroup) {
        animRefs.boxLidGroup.position.y = 0.58 + p * 1.15;
        animRefs.boxLidGroup.position.z = -p * 0.62;
        animRefs.boxLidGroup.rotation.x = -p * 0.38;
      }

      if (animRefs.ribbonBowGroup) {
        animRefs.ribbonBowGroup.position.y = p * 0.95;
        animRefs.ribbonBowGroup.scale.setScalar(Math.max(0.01, 1 - p * 0.9));
        animRefs.ribbonBowGroup.visible = p < 0.85;
      }

      if (animRefs.letterSheetGroup) {
        const emerge = Math.max(0, (p - 0.22) / 0.78);
        animRefs.letterSheetGroup.visible = emerge > 0.02;
        animRefs.letterSheetGroup.position.y = 0.1 + emerge * 1.18;
        animRefs.letterSheetGroup.position.z = 0.04 + emerge * 0.25;
      }
    }

    // Software-WebGL fence pacing helper (prevents main thread starvation on SwiftShader)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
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

        // Smoothly damp open progress toward target prop
        const target = propsRef.current.openProgress;
        const delta = target - currentOpen;
        if (Math.abs(delta) > 0.004) {
          currentOpen += delta * (isSoftwareGl ? 0.35 : 0.14);
          applyOpenProgress(currentOpen);
          renderDirty = true;
        } else if (currentOpen !== target) {
          currentOpen = target;
          applyOpenProgress(currentOpen);
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    // Click handler for interactive opening tap on canvas
    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 6 && propsRef.current.interactive && propsRef.current.onSealClick) {
        propsRef.current.onSealClick();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    rebuildSubjectRef.current = buildSubject;
    requestRenderRef.current = requestRender;

    buildSubject();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      clearSubject();
      tableGeo.dispose();
      tableMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      paperBump.dispose();
      shadowTex.dispose();
      envTexture.dispose();
      renderer.dispose();
    };
  }, [onWebGlError]);

  // Rebuild geometry/textures when style, names, or decoration change without tearing down WebGL
  useEffect(() => {
    rebuildSubjectRef.current?.();
  }, [
    deliveryStyle,
    recipientName,
    senderName,
    decoration.packageColor,
    decoration.ribbonColor,
    decoration.waxSeal,
    decoration.stampId,
    decoration.ornamentId,
    decoration.postmarkCity,
    roomMood,
  ]);

  // Trigger smooth on-demand render whenever openProgress updates
  useEffect(() => {
    requestRenderRef.current?.();
  }, [openProgress]);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-xl"
      data-testid="gift-scene-3d"
      data-delivery-style={deliveryStyle}
      data-open-progress={openProgress.toFixed(2)}
    >
      <div
        ref={mountRef}
        className={`h-full w-full ${interactive ? 'cursor-grab active:cursor-grabbing' : ''}`}
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#1C1917]/80 text-sm text-[#FAF7F2]">
          WebGL context paused — switching to 2D preview.
        </div>
      )}
    </div>
  );
}
