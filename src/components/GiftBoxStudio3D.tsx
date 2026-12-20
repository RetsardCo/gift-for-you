import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  GIFT_ITEMS_3D,
  PHOTO_FRAME_STYLE_MAP,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
} from '../../shared/giftCatalog';
import type { AttachedSong, RibbonColor } from '../../shared/types';
import {
  createBoxLetterMesh,
  createGiftCardCanvasTexture,
  createGiftItemMesh,
  createHolidayMusicBoxMesh,
  createMusicBoxPlaqueTexture,
  createPolaroidCanvasTexture,
  createPolaroidPhotoMesh,
  createRadialFloorAlphaTexture,
  createSatinBowMesh,
  createSecretMysteryBoxMesh,
  createSoftShadowTexture,
  detectSoftwareGl,
  RIBBON_HEX,
} from '../three/giftModels3D';

export interface GiftBoxStudio3DProps {
  selectedGiftId: GiftItemId | null;
  hasLetter: boolean;
  photoPreviewUrl?: string | null;
  photoFrameStyle?: PhotoFrameStyleId;
  photoCaption?: string;
  attachedSong?: AttachedSong | null;
  isSongPlaying?: boolean;
  secretPromoHovered?: boolean;
  onSelectGift: (itemId: GiftItemId) => void;
  onHoverGift?: (itemId: GiftItemId | null) => void;
  onOpenSecretBoxes?: () => void;
  onInspectPhoto?: () => void;
  onInspectSong?: () => void;
  onEditCard?: () => void;
  onSecretBubbleProject?: (pos: { x: number; y: number; visible: boolean }) => void;
  boxColor: string;
  ribbonColor: RibbonColor;
  cardDesign: GiftCardDesignId;
  toName: string;
  fromName: string;
  isSealed: boolean;
  showSecretPromo?: boolean;
  className?: string;
}

interface ItemAnimState {
  id: GiftItemId;
  mesh: THREE.Group;
  shadow: THREE.Mesh;
  hitProxy: THREE.Mesh;
  homePos: THREE.Vector3;
  homeRotY: number;
  progress: number; // 0 = on floor arc, 1 = nestled inside open gift box
  target: number; // 0 or 1
  hoverLift: number;
}

const _tmpVec = new THREE.Vector3();
const _letterStart = new THREE.Vector3(0.45, 2.5, -1.65);
const _letterEnd = new THREE.Vector3();
const _polaroidStart = new THREE.Vector3(-0.35, 3.0, -1.85);
const _polaroidEnd = new THREE.Vector3();
const _cassetteStart = new THREE.Vector3(0.7, 2.9, -0.1);
const _cassetteEnd = new THREE.Vector3();
const _dropTarget = new THREE.Vector3();
const _secretAnchorWorld = new THREE.Vector3();
const _cardAnchorWorld = new THREE.Vector3();

/**
 * Full-viewport Boxsan-inspired 3D Christmas Gift Box Studio:
 * - Seamless radial-fade cyclorama studio floor (#F3ECE6) with zero horizon seam
 * - Open hollow 3D Christmas Gift Box with hinged ribboned lid & live Christmas Gift Card on front
 * - Semicircular arc of 10 polished 3D gift models resting on the floor (strictly 1 gift inside at a time!)
 * - Optional 3D wax-sealed Letter + 3D Polaroid Photo Keepsake leaning upright inside the open gift box
 * - Right-side floating 3D Indigo Mystery Secret Box with golden "?" ("Get secret boxes")
 */
export function GiftBoxStudio3D({
  selectedGiftId,
  hasLetter,
  photoPreviewUrl = null,
  photoFrameStyle = 'classic',
  photoCaption = '',
  attachedSong = null,
  isSongPlaying = false,
  secretPromoHovered = false,
  onSelectGift,
  onHoverGift,
  onOpenSecretBoxes,
  onInspectPhoto,
  onInspectSong,
  onEditCard,
  onSecretBubbleProject,
  boxColor,
  ribbonColor,
  cardDesign,
  toName,
  fromName,
  isSealed,
  showSecretPromo = true,
  className = '',
}: GiftBoxStudio3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    selectedGiftId,
    hasLetter,
    photoPreviewUrl,
    photoFrameStyle,
    photoCaption,
    attachedSong,
    isSongPlaying,
    secretPromoHovered,
    onSelectGift,
    onHoverGift,
    onOpenSecretBoxes,
    onInspectPhoto,
    onInspectSong,
    onEditCard,
    onSecretBubbleProject,
    boxColor,
    ribbonColor,
    cardDesign,
    toName,
    fromName,
    isSealed,
    showSecretPromo,
  });
  propsRef.current = {
    selectedGiftId,
    hasLetter,
    photoPreviewUrl,
    photoFrameStyle,
    photoCaption,
    attachedSong,
    isSongPlaying,
    secretPromoHovered,
    onSelectGift,
    onHoverGift,
    onOpenSecretBoxes,
    onInspectPhoto,
    onInspectSong,
    onEditCard,
    onSecretBubbleProject,
    boxColor,
    ribbonColor,
    cardDesign,
    toName,
    fromName,
    isSealed,
    showSecretPromo,
  };

  const syncVisualsRef = useRef<(() => void) | null>(null);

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
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0xf3ece6; // Soft warm pastel oat-blush (gentle on the eyes!)
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.36;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 80);
    camera.position.set(0, 8.6, 12.1);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 7.2;
    controls.maxDistance = 18.0;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minAzimuthAngle = -Math.PI * 0.45;
    controls.maxAzimuthAngle = Math.PI * 0.45;
    controls.target.set(0, 0.62, 0.35);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.update();

    // Soft pastel 3-point studio lighting (warm peach-cream key, dusty rose bounce, baby-blue rim)
    const hemi = new THREE.HemisphereLight(0xfff5ec, 0xe6d4ca, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffeedb, 1.15);
    keyLight.position.set(4.5, 9.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdcebff, 0.45);
    rimLight.position.set(-5.5, 5.2, -5.0);
    scene.add(rimLight);

    // Seamless cyclorama radial-fade studio tabletop (dissolves smoothly into #F3ECE6 with zero horizon seam!)
    const floorAlphaTex = createRadialFloorAlphaTexture(512);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf7f1eb,
      roughness: 0.96,
      metalness: 0.0,
      alphaMap: floorAlphaTex,
      transparent: true,
      depthWrite: false,
    });
    const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(22, 64), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const shadowTex = createSoftShadowTexture();

    // =========================================================================
    // 1. HERO OPEN 3D CHRISTMAS GIFT BOX (hollow interior for 1 gift + optional letter!)
    // =========================================================================
    const boxRoot = new THREE.Group();
    boxRoot.position.set(0, 0, -0.65);
    boxRoot.scale.setScalar(0.86);
    scene.add(boxRoot);

    const boxShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.9, 3.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
    );
    boxShadow.rotation.x = -Math.PI / 2;
    boxShadow.position.set(0.18, 0.012, -0.48);
    scene.add(boxShadow);

    const boxWrapMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(propsRef.current.boxColor || '#D86C7A'),
      roughness: 0.66,
      metalness: 0.03,
    });
    const innerLiningMat = new THREE.MeshStandardMaterial({
      color: 0xfdf7ef,
      roughness: 0.88,
      metalness: 0.01,
    });
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: RIBBON_HEX[propsRef.current.ribbonColor] ?? 0xe0ba68,
      roughness: 0.3,
      metalness: 0.14,
      sheen: 0.65,
      sheenRoughness: 0.38,
    });

    const W = 2.65;
    const H = 1.42;
    const D = 2.1;
    const T = 0.09;

    const bottomOuter = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), boxWrapMat);
    bottomOuter.position.y = T / 2;
    const bottomInner = new THREE.Mesh(new THREE.BoxGeometry(W - T * 2, 0.03, D - T * 2), innerLiningMat);
    bottomInner.position.y = T + 0.01;
    boxRoot.add(bottomOuter, bottomInner);

    const makeWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxWrapMat);
      m.position.set(x, y, z);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      boxRoot.add(m);
    };

    makeWall(W, H, T, 0, H / 2, D / 2 - T / 2);
    makeWall(W, H, T, 0, H / 2, -D / 2 + T / 2);
    makeWall(T, H, D - T * 2, -W / 2 + T / 2, H / 2, 0);
    makeWall(T, H, D - T * 2, W / 2 - T / 2, H / 2, 0);

    const makeLiner = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), innerLiningMat);
      m.position.set(x, y, z);
      boxRoot.add(m);
    };
    makeLiner(W - T * 2, H - T, 0.02, 0, H / 2 + 0.02, D / 2 - T - 0.01);
    makeLiner(W - T * 2, H - T, 0.02, 0, H / 2 + 0.02, -D / 2 + T + 0.01);
    makeLiner(0.02, H - T, D - T * 2, -W / 2 + T + 0.01, H / 2 + 0.02, 0);
    makeLiner(0.02, H - T, D - T * 2, W / 2 - T - 0.01, H / 2 + 0.02, 0);

    // Satin ribbon bands wrapping outer walls
    const ribF = new THREE.Mesh(new THREE.BoxGeometry(0.3, H + 0.02, 0.03), ribbonMat);
    ribF.position.set(0, H / 2, D / 2 + 0.015);
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.3, H + 0.02, 0.03), ribbonMat);
    ribB.position.set(0, H / 2, -D / 2 - 0.015);
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.03, H + 0.02, 0.3), ribbonMat);
    ribL.position.set(-W / 2 - 0.015, H / 2, 0);
    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.03, H + 0.02, 0.3), ribbonMat);
    ribR.position.set(W / 2 + 0.015, H / 2, 0);
    boxRoot.add(ribF, ribB, ribL, ribR);

    // Cozy pastel tissue-paper bed inside the box
    const tissueMat = new THREE.MeshStandardMaterial({ color: 0xfef8f1, roughness: 0.94, metalness: 0 });
    for (const [cx, cy, cz] of [
      [-1.02, 0.22, -0.78],
      [1.02, 0.22, -0.78],
      [-1.02, 0.22, 0.78],
      [1.02, 0.22, 0.78],
    ]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), tissueMat);
      tuft.scale.set(1.2, 0.65, 1.0);
      tuft.position.set(cx, cy, cz);
      boxRoot.add(tuft);
    }

    // Hinged rigid lid with satin bow
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, H, -D / 2);
    boxRoot.add(lidPivot);

    const lidTop = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.1, D + 0.16), boxWrapMat);
    lidTop.position.set(0, 0.16, D / 2);
    lidTop.castShadow = !isSoftwareGl;
    const lidRimF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.22, 0.08), boxWrapMat);
    lidRimF.position.set(0, 0.09, D + 0.04);
    const lidRimB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.22, 0.08), boxWrapMat);
    lidRimB.position.set(0, 0.09, -0.04);
    const lidRimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, D + 0.16), boxWrapMat);
    lidRimL.position.set(-(W + 0.16) / 2 + 0.04, 0.09, D / 2);
    const lidRimR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, D + 0.16), boxWrapMat);
    lidRimR.position.set((W + 0.16) / 2 - 0.04, 0.09, D / 2);

    const lidRibbonX = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.14, 0.3), ribbonMat);
    lidRibbonX.position.set(0, 0.17, D / 2);
    const lidRibbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, D + 0.2), ribbonMat);
    lidRibbonZ.position.set(0, 0.17, D / 2);

    const lidBow = createSatinBowMesh(ribbonMat);
    lidBow.scale.setScalar(1.2);
    lidBow.position.set(0, 0.25, D / 2);

    lidPivot.add(lidTop, lidRimF, lidRimB, lidRimL, lidRimR, lidRibbonX, lidRibbonZ, lidBow);

    let currentLidAngle = propsRef.current.isSealed ? 0 : -2.24;
    let targetLidAngle = currentLidAngle;
    lidPivot.rotation.x = currentLidAngle;

    // Live 3D Christmas Gift Card attached to front of box (clean To: / From:)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let cardTex = createGiftCardCanvasTexture({
      designId: propsRef.current.cardDesign,
      toName: propsRef.current.toName,
      fromName: propsRef.current.fromName,
      maxAnisotropy: maxAniso,
    });
    const cardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cardTex,
      roughness: 0.74,
      metalness: 0.02,
      emissive: new THREE.Color(0xfff4df),
      emissiveIntensity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.98, 0.03), cardMat);
    cardMesh.position.set(0, 0.72, D / 2 + 0.045);
    boxRoot.add(cardMesh);

    const cardHitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 1.08, 0.14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    cardHitProxy.position.set(0, 0.72, D / 2 + 0.06);
    cardHitProxy.userData.action = 'edit-gift-card';
    boxRoot.add(cardHitProxy);

    // =========================================================================
    // 2. OPTIONAL 3D FOLDED LETTER INSIDE THE OPEN GIFT BOX (TOGETHER WITH GIFT!)
    // =========================================================================
    const letterMesh = createBoxLetterMesh(isSoftwareGl);
    let letterProgress = propsRef.current.hasLetter ? 1 : 0;
    let letterTarget = letterProgress;
    letterMesh.visible = letterProgress > 0.01;
    scene.add(letterMesh);

    const applyLetterTransform = () => {
      if (letterProgress <= 0.01) {
        letterMesh.visible = false;
        return;
      }
      letterMesh.visible = true;
      const p = letterProgress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const hasGift = !!propsRef.current.selectedGiftId;
      const hasSong = !!propsRef.current.attachedSong;
      const targetX = hasGift && hasSong ? 0.04 : hasGift ? 0.44 : hasSong ? -0.38 : 0;
      const targetZ = hasGift && hasSong ? -1.16 : -0.88;
      _letterEnd.set(targetX, 0.54, targetZ);
      _tmpVec.lerpVectors(_letterStart, _letterEnd, ease);
      const lift = Math.sin(p * Math.PI) * 0.95;
      letterMesh.position.set(_tmpVec.x, _tmpVec.y + lift, _tmpVec.z);
      letterMesh.rotation.set(-0.22, hasGift ? -0.16 : 0.04, hasGift ? -0.08 : -0.04);
      letterMesh.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.02, ease));
    };
    applyLetterTransform();

    // =========================================================================
    // 2B. OPTIONAL 3D POLAROID PHOTO KEEPSAKE LEANING INSIDE THE OPEN GIFT BOX
    // =========================================================================
    const polaroid = createPolaroidPhotoMesh(isSoftwareGl);
    let polaroidTex: THREE.CanvasTexture | null = null;
    let loadedPhotoImg: HTMLImageElement | null = null;
    let loadedPhotoUrl: string | null = null;
    let photoLoadSeq = 0;
    let polaroidProgress = propsRef.current.photoPreviewUrl ? 1 : 0;
    let polaroidTarget = polaroidProgress;
    polaroid.group.visible = polaroidProgress > 0.01;
    scene.add(polaroid.group);

    const refreshPolaroidTexture = () => {
      const p = propsRef.current;
      const style = p.photoFrameStyle ?? 'classic';
      const spec = PHOTO_FRAME_STYLE_MAP[style] ?? PHOTO_FRAME_STYLE_MAP.classic;
      polaroid.backingMat.color.set(spec.frameBgHex);
      const nextTex = createPolaroidCanvasTexture({
        image: loadedPhotoImg,
        frameStyle: style,
        caption: p.photoCaption ?? '',
        maxAnisotropy: maxAniso,
      });
      polaroid.frontMat.map = nextTex;
      polaroid.frontMat.needsUpdate = true;
      if (polaroidTex) polaroidTex.dispose();
      polaroidTex = nextTex;
      requestRender();
    };

    const applyPolaroidTransform = () => {
      if (polaroidProgress <= 0.01) {
        polaroid.group.visible = false;
        return;
      }
      polaroid.group.visible = true;
      const p = polaroidProgress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const hasGift = !!propsRef.current.selectedGiftId;
      const hasLtr = propsRef.current.hasLetter;
      // Stand tall & cleanly visible against the inside back wall of the open box
      const targetX = hasGift && hasLtr ? -0.28 : hasGift ? -0.32 : hasLtr ? -0.34 : 0;
      _polaroidEnd.set(targetX, 0.14, -1.18);
      _tmpVec.lerpVectors(_polaroidStart, _polaroidEnd, ease);
      const lift = Math.sin(p * Math.PI) * 0.55;
      polaroid.group.position.set(_tmpVec.x, _tmpVec.y + lift, _tmpVec.z);
      polaroid.group.rotation.set(-0.16, hasGift ? 0.12 : 0.03, hasGift ? 0.04 : -0.02);
      polaroid.group.scale.setScalar(THREE.MathUtils.lerp(0.72, 0.92, ease));
    };
    applyPolaroidTransform();

    // =========================================================================
    // 2C. OPTIONAL 3D WIND-UP HOLIDAY MUSIC BOX KEEPSAKE INSIDE THE GIFT BOX
    // =========================================================================
    const musicBox = createHolidayMusicBoxMesh(isSoftwareGl);
    let musicPlaqueTex: THREE.CanvasTexture | null = null;
    let lastSongKey = '';
    let musicBoxProgress = propsRef.current.attachedSong ? 1 : 0;
    let musicBoxTarget = musicBoxProgress;
    musicBox.group.visible = musicBoxProgress > 0.01;
    scene.add(musicBox.group);

    const refreshMusicBoxTexture = () => {
      const song = propsRef.current.attachedSong;
      if (!song) return;
      const nextKey = `${song.trackId}|${song.title}|${song.artist}`;
      if (nextKey === lastSongKey && musicPlaqueTex) return;
      lastSongKey = nextKey;
      const nextTex = createMusicBoxPlaqueTexture({
        title: song.title,
        artist: song.artist,
        maxAnisotropy: maxAniso,
      });
      musicBox.plaqueMat.map = nextTex;
      musicBox.plaqueMat.needsUpdate = true;
      if (musicPlaqueTex) musicPlaqueTex.dispose();
      musicPlaqueTex = nextTex;
    };

    if (propsRef.current.attachedSong) {
      refreshMusicBoxTexture();
    }

    const applyMusicBoxTransform = () => {
      if (musicBoxProgress <= 0.01) {
        musicBox.group.visible = false;
        return;
      }
      musicBox.group.visible = true;
      const p = musicBoxProgress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const hasGift = !!propsRef.current.selectedGiftId;
      const hasPhoto = !!propsRef.current.photoPreviewUrl;
      const hasLtr = propsRef.current.hasLetter;
      // Rest elevated & angled slightly toward camera so the crimson lacquer case, open ivory plaque lid,
      // rotating brass pin cylinder, and turning golden wind-up key sit clearly visible above the front rim!
      const targetX = hasGift || hasPhoto || hasLtr ? 0.54 : 0;
      const targetZ = hasGift || hasPhoto || hasLtr ? -0.82 : -0.88;
      _cassetteEnd.set(targetX, 0.56, targetZ);
      _tmpVec.lerpVectors(_cassetteStart, _cassetteEnd, ease);
      const lift = Math.sin(p * Math.PI) * 0.65;
      musicBox.group.position.set(_tmpVec.x, _tmpVec.y + lift, _tmpVec.z);
      musicBox.group.rotation.set(0.06, hasGift || hasPhoto || hasLtr ? -0.26 : -0.1, 0);
      musicBox.group.scale.setScalar(THREE.MathUtils.lerp(0.7, 1.02, ease));
    };
    applyMusicBoxTransform();

    // =========================================================================
    // 3. RIGHT-SIDE ANIMATED 3D "GET SECRET BOXES" INDIGO MYSTERY BOX WIDGET
    //    (Articulated lid peek-a-boo, warm inner glow, bobbing golden "?" & sparkles)
    // =========================================================================
    const secretPromoGroup = new THREE.Group();
    secretPromoGroup.position.set(3.65, 0.06, -0.35);
    secretPromoGroup.rotation.y = -0.26;
    const mysteryRig = createSecretMysteryBoxMesh(isSoftwareGl);
    mysteryRig.group.scale.setScalar(1.02);
    secretPromoGroup.add(mysteryRig.group);

    const secretHitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 1.85, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    secretHitProxy.position.y = 0.9;
    secretHitProxy.userData.action = 'open-secret-boxes';
    secretPromoGroup.add(secretHitProxy);

    // 3D world-space anchor perched directly above the Mystery Box's golden "?" so the speech bubble stays locked on orbit/zoom/resize
    const secretBubbleAnchor = new THREE.Object3D();
    secretBubbleAnchor.position.set(0, 2.08, 0);
    secretPromoGroup.add(secretBubbleAnchor);

    const secretShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.95, 1.95),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 })
    );
    secretShadow.rotation.x = -Math.PI / 2;
    secretShadow.position.set(3.65, 0.012, -0.35);

    secretPromoGroup.visible = propsRef.current.showSecretPromo;
    secretShadow.visible = propsRef.current.showSecretPromo;
    scene.add(secretPromoGroup, secretShadow);

    // =========================================================================
    // 4. SEMICIRCULAR ARC OF 10 POLISHED INTERACTIVE 3D GIFT MODELS
    // =========================================================================
    const itemStates: ItemAnimState[] = [];
    const hitProxies: THREE.Object3D[] = [cardHitProxy, secretHitProxy, polaroid.hitProxy, musicBox.hitProxy];

    const arcCount = GIFT_ITEMS_3D.length;
    const radiusX = 4.65;
    const radiusZ = 2.05;
    const centerZ = 0.42;

    GIFT_ITEMS_3D.forEach((spec, idx) => {
      const t = idx / (arcCount - 1);
      const angle = Math.PI * (0.95 - t * 0.9);
      const hx = Math.cos(angle) * radiusX;
      const hz = centerZ + Math.sin(angle) * radiusZ;
      const homePos = new THREE.Vector3(hx, 0.02, hz);
      const homeRotY = (0.5 - t) * 0.6;

      const mesh = createGiftItemMesh(spec.id, isSoftwareGl);
      mesh.scale.setScalar(1.06);
      mesh.position.copy(homePos);
      mesh.rotation.y = homeRotY;
      scene.add(mesh);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 1.15),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.76 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(hx, 0.011, hz);
      scene.add(shadow);

      const hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitProxy.position.set(hx, 0.42, hz);
      hitProxy.userData.giftItemId = spec.id;
      scene.add(hitProxy);
      hitProxies.push(hitProxy);

      const isSelected = propsRef.current.selectedGiftId === spec.id;
      itemStates.push({
        id: spec.id,
        mesh,
        shadow,
        hitProxy,
        homePos,
        homeRotY,
        progress: isSelected ? 1 : 0,
        target: isSelected ? 1 : 0,
        hoverLift: 0,
      });
    });

    const applyItemTransform = (st: ItemAnimState) => {
      const p = st.progress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      // Harmoniously position the 3D gift so Polaroid, Letter, Cassette & Gift all read clearly above the front rim!
      const hasPhoto = !!propsRef.current.photoPreviewUrl;
      const hasSong = !!propsRef.current.attachedSong;
      const dropX =
        propsRef.current.hasLetter || hasSong ? -0.42 : hasPhoto ? 0.42 : 0;
      const dropZ = hasPhoto ? -0.48 : -0.82;
      _dropTarget.set(dropX, 0.46, dropZ);
      _tmpVec.lerpVectors(st.homePos, _dropTarget, ease);
      const arcHeight = Math.sin(p * Math.PI) * 2.1;
      st.mesh.position.set(_tmpVec.x, _tmpVec.y + arcHeight + st.hoverLift * (1 - p), _tmpVec.z);

      st.mesh.rotation.y = THREE.MathUtils.lerp(st.homeRotY, 0.22, ease) + Math.sin(p * Math.PI) * 1.35;
      const targetScale =
        THREE.MathUtils.lerp(1.06, propsRef.current.hasLetter || hasPhoto || hasSong ? 1.15 : 1.34, ease) +
        st.hoverLift * 0.22 * (1 - p);
      st.mesh.scale.setScalar(targetScale);

      st.shadow.position.set(_tmpVec.x, 0.011, _tmpVec.z);
      (st.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.76);
      st.hitProxy.position.set(st.mesh.position.x, st.mesh.position.y + 0.36, st.mesh.position.z);
    };

    itemStates.forEach(applyItemTransform);

    // =========================================================================
    // 5. ON-DEMAND RENDERING + SOFTWARE-WEBGL FENCE PACING
    // =========================================================================
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let secretAnimTime = 2.6; // Start close to first playful peek-a-boo so arrival feels alive!
    let secret3DHovered = false;
    let secretHoverBoost = 0;
    let card3DHovered = false;
    let cardHoverLift = 0;

    function afterDraw(cb: () => void, restMs: number) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, restMs);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepAnimations(dt: number): { activeTransition: boolean; ambientRunning: boolean } {
      let activeTransition = false;
      let ambientRunning = false;

      const lidDiff = targetLidAngle - currentLidAngle;
      if (Math.abs(lidDiff) > 0.004) {
        currentLidAngle = THREE.MathUtils.damp(currentLidAngle, targetLidAngle, 7.5, dt);
        lidPivot.rotation.x = currentLidAngle;
        activeTransition = true;
      } else if (currentLidAngle !== targetLidAngle) {
        currentLidAngle = targetLidAngle;
        lidPivot.rotation.x = currentLidAngle;
      }

      const dropSpeed = isSoftwareGl ? 5.5 : 2.6;

      const letterDiff = letterTarget - letterProgress;
      if (Math.abs(letterDiff) > 0.004) {
        const step = Math.sign(letterDiff) * Math.min(Math.abs(letterDiff), dt * dropSpeed);
        letterProgress = THREE.MathUtils.clamp(letterProgress + step, 0, 1);
        activeTransition = true;
      } else if (letterProgress !== letterTarget) {
        letterProgress = letterTarget;
      }
      applyLetterTransform();

      const polaroidDiff = polaroidTarget - polaroidProgress;
      if (Math.abs(polaroidDiff) > 0.004) {
        const step = Math.sign(polaroidDiff) * Math.min(Math.abs(polaroidDiff), dt * dropSpeed);
        polaroidProgress = THREE.MathUtils.clamp(polaroidProgress + step, 0, 1);
        activeTransition = true;
      } else if (polaroidProgress !== polaroidTarget) {
        polaroidProgress = polaroidTarget;
      }
      applyPolaroidTransform();

      const musicDiff = musicBoxTarget - musicBoxProgress;
      if (Math.abs(musicDiff) > 0.004) {
        const step = Math.sign(musicDiff) * Math.min(Math.abs(musicDiff), dt * dropSpeed);
        musicBoxProgress = THREE.MathUtils.clamp(musicBoxProgress + step, 0, 1);
        activeTransition = true;
      } else if (musicBoxProgress !== musicBoxTarget) {
        musicBoxProgress = musicBoxTarget;
      }
      applyMusicBoxTransform();

      // Rotate the 3D Wind-Up Music Box brass pin cylinder & side wind-up key smoothly while playing!
      if (propsRef.current.attachedSong && propsRef.current.isSongPlaying && !propsRef.current.isSealed) {
        musicBox.brassCylinder.rotation.x += dt * 1.9;
        musicBox.windKey.rotation.x -= dt * 2.6;
        if (!prefersReducedMotion) {
          ambientRunning = true;
        }
      }

      // Animate the Right-Side 3D "Get secret boxes" Mystery Box (playful peek-a-boo wiggle + bobbing "?")
      if (propsRef.current.showSecretPromo) {
        const wantSecretHover = secret3DHovered || propsRef.current.secretPromoHovered ? 1 : 0;
        if (Math.abs(wantSecretHover - secretHoverBoost) > 0.004) {
          secretHoverBoost = THREE.MathUtils.damp(secretHoverBoost, wantSecretHover, 9, dt);
          activeTransition = true;
        } else {
          secretHoverBoost = wantSecretHover;
        }

        if (!prefersReducedMotion) {
          secretAnimTime += dt;
          ambientRunning = true;
        }

        // 4.6-second playful cycle: calm gentle bobbing followed by a cheeky wiggle & lid peek-a-boo
        const cycle = (secretAnimTime % 4.6) / 4.6;
        let peekPhase = 0;
        let wiggleAngle = 0;
        let hopLift = 0;
        if (!prefersReducedMotion && cycle >= 0.58 && cycle <= 0.9) {
          const p = (cycle - 0.58) / 0.32;
          const env = Math.sin(p * Math.PI);
          peekPhase = env;
          wiggleAngle = Math.sin(p * Math.PI * 4) * env * 0.095;
          hopLift = env * 0.09;
        }

        const openAmt = Math.min(1, peekPhase * 0.85 + secretHoverBoost * 1.0);
        mysteryRig.bodyGroup.position.y = hopLift + secretHoverBoost * 0.08;
        mysteryRig.bodyGroup.rotation.z = wiggleAngle;
        mysteryRig.bodyGroup.rotation.y = Math.sin(secretAnimTime * 1.1) * 0.06;
        mysteryRig.lidPivot.rotation.x = -(openAmt * 0.52);
        mysteryRig.innerGlowMat.opacity = 0.08 + openAmt * 0.92;

        // Independent bobbing & gentle sway for the glossy 3D golden "?"
        const idleBob = prefersReducedMotion ? 0 : Math.sin(secretAnimTime * 2.7) * 0.08;
        mysteryRig.qGroup.position.y = 0.94 + idleBob + openAmt * 0.25;
        mysteryRig.qGroup.rotation.z =
          -0.14 + (prefersReducedMotion ? 0 : Math.sin(secretAnimTime * 1.9) * 0.08) - wiggleAngle * 0.6;
        mysteryRig.qGroup.rotation.y = prefersReducedMotion ? 0 : Math.sin(secretAnimTime * 1.4) * 0.22;

        // Tiny golden sparkle gems rising softly from the peeking lid
        mysteryRig.sparkles.forEach((sp, i) => {
          const mat = sp.material as THREE.MeshBasicMaterial;
          const phaseOffset = ((secretAnimTime * 1.6 + i * 0.33) % 1);
          const show = openAmt > 0.1 ? openAmt : 0;
          mat.opacity = show * Math.sin(phaseOffset * Math.PI) * 0.95;
          sp.position.set(
            (i - 1) * 0.28 + Math.sin(secretAnimTime * 3 + i) * 0.05,
            0.74 + phaseOffset * 0.62 * (0.5 + openAmt * 0.5),
            0.22 + (i === 1 ? 0.14 : 0)
          );
          sp.rotation.y = secretAnimTime * 3.2 + i;
          sp.scale.setScalar(0.82 + openAmt * 0.65);
        });

        mysteryRig.group.scale.setScalar(1.02 + secretHoverBoost * 0.065);
        const shadowScale = 1 - (hopLift + secretHoverBoost * 0.07) * 0.6;
        secretShadow.scale.setScalar(Math.max(0.75, shadowScale));
      }

      for (const st of itemStates) {
        const diff = st.target - st.progress;
        if (Math.abs(diff) > 0.003) {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * dropSpeed);
          st.progress = THREE.MathUtils.clamp(st.progress + step, 0, 1);
          activeTransition = true;
        } else if (st.progress !== st.target) {
          st.progress = st.target;
        }

        const wantHover = hoveredGiftId === st.id ? 0.24 : 0;
        if (Math.abs(wantHover - st.hoverLift) > 0.003) {
          st.hoverLift = THREE.MathUtils.damp(st.hoverLift, wantHover, 12, dt);
          activeTransition = true;
        } else {
          st.hoverLift = wantHover;
        }

        applyItemTransform(st);
      }

      // Smooth tactile hover pop on the front Christmas Gift Card mesh
      const wantCardHover = card3DHovered && Boolean(propsRef.current.onEditCard) ? 1 : 0;
      if (Math.abs(wantCardHover - cardHoverLift) > 0.004) {
        cardHoverLift = THREE.MathUtils.damp(cardHoverLift, wantCardHover, 12, dt);
        activeTransition = true;
      } else {
        cardHoverLift = wantCardHover;
      }
      cardMesh.scale.setScalar(1 + cardHoverLift * 0.045);
      cardMesh.position.z = D / 2 + 0.045 + cardHoverLift * 0.025;
      cardMat.emissiveIntensity = cardHoverLift * 0.14;

      return { activeTransition, ambientRunning };
    }

    function projectScreenAnchors() {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // 1. Project the 3D Secret Box top anchor so the floating speech bubble stays glued during orbit/zoom/resize
      const cb = propsRef.current.onSecretBubbleProject;
      if (cb) {
        if (!propsRef.current.showSecretPromo) {
          cb({ x: -9999, y: -9999, visible: false });
        } else {
          secretPromoGroup.updateWorldMatrix(true, false);
          secretBubbleAnchor.getWorldPosition(_secretAnchorWorld);
          _secretAnchorWorld.project(camera);
          const x = rect.left + ((_secretAnchorWorld.x + 1) * 0.5) * rect.width;
          const y = rect.top + ((-_secretAnchorWorld.y + 1) * 0.5) * rect.height;
          const inFront = _secretAnchorWorld.z >= -1 && _secretAnchorWorld.z <= 1;
          const inBounds =
            x >= rect.left + 44 &&
            x <= rect.right - 44 &&
            y >= rect.top + 96 &&
            y <= rect.bottom - 95;
          cb({ x, y, visible: inFront && inBounds });
        }
      }

      // 2. Expose front gift card center in viewport pixels for accessible inspection/verification
      if (container) {
        cardMesh.updateWorldMatrix(true, false);
        cardMesh.getWorldPosition(_cardAnchorWorld);
        _cardAnchorWorld.project(camera);
        if (_cardAnchorWorld.z >= -1 && _cardAnchorWorld.z <= 1) {
          const cx = rect.left + ((_cardAnchorWorld.x + 1) * 0.5) * rect.width;
          const cy = rect.top + ((-_cardAnchorWorld.y + 1) * 0.5) * rect.height;
          container.dataset.cardScreenX = String(Math.round(cx));
          container.dataset.cardScreenY = String(Math.round(cy));
        }
      }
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
        const now = performance.now();
        const maxDt = isSoftwareGl ? 0.16 : 0.05;
        const dt = Math.min(maxDt, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;

        const { activeTransition, ambientRunning } = stepAnimations(dt);
        controls.update();
        renderer.render(scene, camera);
        projectScreenAnchors();

        const shouldContinue = renderDirty || activeTransition || ambientRunning;
        const finish = () => {
          renderBusy = false;
          if (shouldContinue) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          // Rest 95ms between ambient frames on CPU WebGL so page interactions & screenshots never stall
          afterDraw(finish, activeTransition ? 32 : 95);
        } else {
          finish();
        }
      });
    }

    let lastCardKey = `${propsRef.current.cardDesign}|${propsRef.current.toName}|${propsRef.current.fromName}`;
    let lastPhotoMetaKey = '';

    const syncPolaroidPhoto = () => {
      const p = propsRef.current;
      const url = p.photoPreviewUrl || null;
      polaroidTarget = url ? 1 : 0;

      if (!url) {
        loadedPhotoUrl = null;
        loadedPhotoImg = null;
        lastPhotoMetaKey = '';
        return;
      }

      const metaKey = `${url}|${p.photoFrameStyle ?? 'classic'}|${p.photoCaption ?? ''}`;
      if (url !== loadedPhotoUrl) {
        loadedPhotoUrl = url;
        loadedPhotoImg = null;
        lastPhotoMetaKey = metaKey;
        const seq = ++photoLoadSeq;
        // Draw frame immediately while image decodes
        refreshPolaroidTexture();

        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (disposed || seq !== photoLoadSeq) return;
          loadedPhotoImg = img;
          refreshPolaroidTexture();
        };
        img.src = url;
      } else if (metaKey !== lastPhotoMetaKey) {
        lastPhotoMetaKey = metaKey;
        refreshPolaroidTexture();
      }
    };

    if (propsRef.current.photoPreviewUrl) {
      syncPolaroidPhoto();
    }

    syncVisualsRef.current = () => {
      const p = propsRef.current;
      boxWrapMat.color.set(p.boxColor || '#DC2F40');
      ribbonMat.color.setHex(RIBBON_HEX[p.ribbonColor] ?? 0xf5be38);
      targetLidAngle = p.isSealed ? 0 : -2.24;
      letterTarget = p.hasLetter ? 1 : 0;
      musicBoxTarget = p.attachedSong ? 1 : 0;
      if (p.attachedSong) {
        refreshMusicBoxTexture();
      }
      secretPromoGroup.visible = p.showSecretPromo;
      secretShadow.visible = p.showSecretPromo;

      syncPolaroidPhoto();

      for (const st of itemStates) {
        st.target = p.selectedGiftId === st.id ? 1 : 0;
      }

      const cardKey = `${p.cardDesign}|${p.toName}|${p.fromName}`;
      if (cardKey !== lastCardKey) {
        lastCardKey = cardKey;
        const nextTex = createGiftCardCanvasTexture({
          designId: p.cardDesign,
          toName: p.toName,
          fromName: p.fromName,
          maxAnisotropy: maxAniso,
        });
        cardMat.map = nextTex;
        cardMat.needsUpdate = true;
        cardTex.dispose();
        cardTex = nextTex;
      }

      lastTime = performance.now();
      requestRender();
    };

    // =========================================================================
    // 6. RAYCASTING FOR CLICKING 3D GIFTS & RIGHT-SIDE SECRET MYSTERY BOX
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredGiftId: GiftItemId | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveRaycast = 0;

    const setPointerFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveRaycast < 45) return;
      lastMoveRaycast = now;
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);

      let nextHover: GiftItemId | null = null;
      let nextSecretHover = false;
      let nextCardHover = false;
      let hoveringAction = false;
      for (const hit of hits) {
        if (hit.object.userData.action === 'edit-gift-card' && propsRef.current.onEditCard) {
          hoveringAction = true;
          nextCardHover = true;
          break;
        }
        if (hit.object.userData.action === 'open-secret-boxes' && propsRef.current.showSecretPromo) {
          hoveringAction = true;
          nextSecretHover = true;
          break;
        }
        if (
          hit.object.userData.action === 'inspect-photo' &&
          propsRef.current.photoPreviewUrl &&
          !propsRef.current.isSealed
        ) {
          hoveringAction = true;
          break;
        }
        if (
          hit.object.userData.action === 'inspect-song' &&
          propsRef.current.attachedSong &&
          !propsRef.current.isSealed
        ) {
          hoveringAction = true;
          break;
        }
        if (hit.object.userData.giftItemId) {
          nextHover = hit.object.userData.giftItemId as GiftItemId;
          break;
        }
      }

      renderer.domElement.style.cursor = nextHover || hoveringAction ? 'pointer' : 'grab';
      const hoverChanged =
        nextHover !== hoveredGiftId || nextSecretHover !== secret3DHovered || nextCardHover !== card3DHovered;
      if (hoverChanged) {
        hoveredGiftId = nextHover;
        secret3DHovered = nextSecretHover;
        card3DHovered = nextCardHover;
        propsRef.current.onHoverGift?.(nextHover);
        lastTime = performance.now();
        requestRender();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return;
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      for (const hit of hits) {
        if (hit.object.userData.action === 'edit-gift-card' && propsRef.current.onEditCard) {
          propsRef.current.onEditCard();
          return;
        }
        if (hit.object.userData.action === 'open-secret-boxes' && propsRef.current.showSecretPromo) {
          propsRef.current.onOpenSecretBoxes?.();
          return;
        }
        if (
          hit.object.userData.action === 'inspect-photo' &&
          propsRef.current.photoPreviewUrl &&
          !propsRef.current.isSealed
        ) {
          propsRef.current.onInspectPhoto?.();
          return;
        }
        if (
          hit.object.userData.action === 'inspect-song' &&
          propsRef.current.attachedSong &&
          !propsRef.current.isSealed
        ) {
          propsRef.current.onInspectSong?.();
          return;
        }
        if (hit.object.userData.giftItemId) {
          propsRef.current.onSelectGift(hit.object.userData.giftItemId as GiftItemId);
          return;
        }
      }
    };

    const onControlsChange = () => {
      camera.updateMatrixWorld();
      projectScreenAnchors();
      requestRender();
    };
    controls.addEventListener('change', onControlsChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(300, container.clientHeight);
      camera.aspect = nw / nh;
      camera.fov = nw < 640 ? 44 : 34;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      camera.updateMatrixWorld();
      projectScreenAnchors();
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
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      cardTex.dispose();
      if (polaroidTex) polaroidTex.dispose();
      if (musicPlaqueTex) musicPlaqueTex.dispose();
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
    syncVisualsRef.current?.();
  }, [
    selectedGiftId,
    hasLetter,
    photoPreviewUrl,
    photoFrameStyle,
    photoCaption,
    attachedSong,
    isSongPlaying,
    secretPromoHovered,
    boxColor,
    ribbonColor,
    cardDesign,
    toName,
    fromName,
    isSealed,
    showSecretPromo,
  ]);

  return (
    <div
      ref={mountRef}
      data-testid="gift-box-studio-canvas"
      data-has-song={attachedSong ? 'true' : 'false'}
      data-song-playing={isSongPlaying ? 'true' : 'false'}
      className={`h-full w-full touch-none select-none ${className}`}
      aria-label="Interactive 3D Christmas Gift Box Studio"
    />
  );
}
