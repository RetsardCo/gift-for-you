import * as THREE from 'three';
import {
  GIFT_CARD_DESIGN_MAP,
  PHOTO_FRAME_STYLE_MAP,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
} from '../../shared/giftCatalog';

export const RIBBON_HEX: Record<string, number> = {
  crimson: 0xdc2638,
  forest: 0x1a8248,
  'antique-gold': 0xf5be38,
  ivory: 0xfffaf0,
  midnight: 0x294ca8,
};

export function detectSoftwareGl(): boolean {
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
 * Generates a soft warm cocoa-taupe contact shadow texture tailored for pastel studio lighting.
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(84, 58, 48, 0.24)');
  grad.addColorStop(0.55, 'rgba(84, 58, 48, 0.09)');
  grad.addColorStop(1, 'rgba(84, 58, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural knitted wool weave CanvasTexture so the 3D winter scarf reads unmistakably as cozy hand-knit yarn.
 */
function createKnitPatternTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Lively festive holiday crimson wool
  ctx.fillStyle = '#DC2638';
  ctx.fillRect(0, 0, 256, 256);

  // Crisp snow-cream & emerald holly Nordic bands
  ctx.fillStyle = '#FFF9F0';
  ctx.fillRect(0, 46, 256, 30);
  ctx.fillRect(0, 178, 256, 30);
  ctx.fillStyle = '#1D8A4E';
  ctx.fillRect(0, 56, 256, 10);
  ctx.fillRect(0, 188, 256, 10);

  // Repeating knitted V-stitch texture ribs across the yarn
  ctx.strokeStyle = 'rgba(255, 248, 240, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 12) {
    for (let x = 0; x < 256; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 2);
      ctx.lineTo(x + 8, y + 10);
      ctx.lineTo(x + 14, y + 2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(72, 26, 32, 0.14)';
  for (let y = 6; y < 256; y += 12) {
    for (let x = 8; x < 256; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6, y + 8);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/**
 * Procedural striped peppermint candy-cane texture.
 */
function createCandyCaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#EC2236';
  for (let i = -128; i < 256; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 14, 0);
    ctx.lineTo(i + 142, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Renders any of the 6 selectable Christmas Gift Card designs onto a crisp SRGB CanvasTexture
 * with live `To:` and `From:` names (clean gift tag — no long holiday note clutter on the card).
 */
export function createGiftCardCanvasTexture(options: {
  designId: GiftCardDesignId;
  toName: string;
  fromName: string;
  subtitle?: string;
  maxAnisotropy?: number;
}): THREE.CanvasTexture {
  const design = GIFT_CARD_DESIGN_MAP[options.designId] ?? GIFT_CARD_DESIGN_MAP['crimson-holly'];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 336;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = design.bgHex;
  ctx.fillRect(0, 0, 512, 336);

  if (design.id === 'candy-stripe') {
    ctx.save();
    ctx.lineWidth = 14;
    for (let i = -360; i < 640; i += 34) {
      ctx.strokeStyle = i % 68 === 0 ? '#D46170' : '#6A9B83';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 340, 336);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(20, 20, 472, 296);
  } else if (design.id === 'midnight-stars') {
    ctx.fillStyle = '#EBC878';
    const stars = [
      [52, 48, 5],
      [458, 52, 6],
      [430, 88, 3],
      [88, 78, 3],
      [446, 276, 5],
      [62, 280, 4],
      [256, 36, 7],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (design.id === 'snowfall-cream') {
    ctx.strokeStyle = 'rgba(92, 138, 168, 0.28)';
    ctx.lineWidth = 2;
    const flakes = [
      [58, 56],
      [454, 56],
      [454, 280],
      [58, 280],
    ];
    for (const [fx, fy] of flakes) {
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(fx - Math.cos(ang) * 14, fy - Math.sin(ang) * 14);
        ctx.lineTo(fx + Math.cos(ang) * 14, fy + Math.sin(ang) * 14);
        ctx.stroke();
      }
    }
  } else if (design.id === 'kraft-post') {
    ctx.fillStyle = '#FAF3E7';
    ctx.fillRect(410, 32, 66, 78);
    ctx.fillStyle = '#C45866';
    ctx.fillRect(416, 38, 54, 66);
    ctx.fillStyle = '#FAF3E7';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEC 25', 443, 74);
  } else if (design.id === 'crimson-holly') {
    const corners = [
      [48, 48],
      [464, 48],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#5B8A72';
      ctx.beginPath();
      ctx.ellipse(cx - 10, cy + 4, 12, 6, -0.5, 0, Math.PI * 2);
      ctx.ellipse(cx + 10, cy + 4, 12, 6, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D45968';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.arc(cx - 6, cy + 6, 4, 0, Math.PI * 2);
      ctx.arc(cx + 6, cy + 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer & inner frame
  ctx.strokeStyle = design.borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, 480, 304);
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.45;
  ctx.strokeRect(26, 26, 460, 284);
  ctx.globalAlpha = 1;

  // Holiday header badge
  ctx.fillStyle = design.accentHex;
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(design.badgeText, 256, 68);

  // Decorative divider
  ctx.strokeStyle = design.accentHex;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(136, 84);
  ctx.lineTo(376, 84);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // To: field
  ctx.textAlign = 'left';
  ctx.fillStyle = design.mutedHex;
  ctx.font = '600 16px sans-serif';
  ctx.fillText('TO:', 54, 152);

  ctx.fillStyle = design.textHex;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText((options.toName || 'Someone Special').slice(0, 19), 116, 154);

  ctx.strokeStyle = design.borderHex;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(54, 174);
  ctx.lineTo(458, 174);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // From: field
  ctx.fillStyle = design.mutedHex;
  ctx.font = '600 16px sans-serif';
  ctx.fillText('FROM:', 54, 232);

  ctx.fillStyle = design.textHex;
  ctx.font = 'italic 28px Georgia, serif';
  ctx.fillText((options.fromName || 'Your Name').slice(0, 20), 126, 234);

  ctx.strokeStyle = design.borderHex;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(54, 254);
  ctx.lineTo(458, 254);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = options.maxAnisotropy ?? 4;
  return tex;
}

/**
 * Helper to create a softly beveled rounded rectangle geometry (much cuter than sharp boxes!).
 */
function createRoundedBoxGeometry(w: number, h: number, d: number, r = 0.05): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, d - r * 1.2),
    bevelEnabled: true,
    bevelThickness: r * 0.6,
    bevelSize: r * 0.55,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Builds a cute, boutique-polished procedural 3D gift model for each of the 10 curated gifts.
 * Every model sits flush on y = 0 (bottom-center pivot) with tactile rounded shapes & pastel-friendly PBR materials.
 */
export function createGiftItemMesh(itemId: GiftItemId, isSoftwareGl = false): THREE.Group {
  const root = new THREE.Group();
  root.userData.giftItemId = itemId;

  const std = (color: number, roughness = 0.68, metalness = 0.04) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const phys = (opts: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(opts);

  switch (itemId) {
    case 'rose': {
      // Lively velvety ruby-red rose with 16 spiral petals, vibrant emerald leaves & golden stem bow
      const stemMat = std(0x1f8746, 0.66, 0.02);
      const leafMat = std(0x28a356, 0.58, 0.02);
      const outerPetalMat = phys({
        color: 0xe62038,
        roughness: 0.38,
        metalness: 0.02,
        sheen: 0.75,
        sheenColor: new THREE.Color(0xff99a8),
        sheenRoughness: 0.32,
      });
      const innerPetalMat = phys({
        color: 0xc2122b,
        roughness: 0.42,
        metalness: 0.02,
        sheen: 0.6,
        sheenColor: new THREE.Color(0xff7085),
      });
      const ribbonMat = std(0xf7c23e, 0.3, 0.2);

      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.07, 0.03, 0.02),
        new THREE.Vector3(0.02, 0.28, 0.01),
        new THREE.Vector3(-0.01, 0.52, 0),
        new THREE.Vector3(0, 0.67, 0),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 18, 0.025, 10, false), stemMat));

      // Tiny thorns along stem
      for (const [ty, tz, ang] of [
        [0.2, 0.02, 0.8],
        [0.44, -0.02, -0.9],
      ] as const) {
        const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), stemMat);
        thorn.position.set(Math.sin(ang) * 0.024, ty, tz);
        thorn.rotation.z = ang;
        root.add(thorn);
      }

      // Sculpted cupped leaves
      const leafGeo = new THREE.SphereGeometry(0.115, 14, 10);
      leafGeo.scale(1.65, 0.2, 0.72);
      const leafL = new THREE.Mesh(leafGeo, leafMat);
      leafL.position.set(-0.15, 0.31, 0.03);
      leafL.rotation.set(0.18, 0.35, 0.48);
      const leafR = new THREE.Mesh(leafGeo, leafMat);
      leafR.position.set(0.16, 0.43, -0.02);
      leafR.rotation.set(-0.14, -0.25, -0.44);
      root.add(leafL, leafR);

      // Tiny gold ribbon bow tied around stem
      const stemBand = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.012, 8, 16), ribbonMat);
      stemBand.rotation.x = Math.PI / 2;
      stemBand.position.set(0.01, 0.22, 0.01);
      root.add(stemBand);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 6, 12), ribbonMat);
        loop.position.set(0.01 + s * 0.04, 0.22, 0.03);
        loop.rotation.y = s * 0.4;
        root.add(loop);
      }

      // Calyx sepals cupping the bloom
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sepal = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), stemMat);
        sepal.position.set(Math.cos(a) * 0.075, 0.67, Math.sin(a) * 0.075);
        sepal.rotation.z = -Math.cos(a) * 0.85;
        sepal.rotation.x = Math.sin(a) * 0.85;
        root.add(sepal);
      }

      // Inner spiral bud + 2 lush concentric rings of cupped rose petals
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 14), innerPetalMat);
      bud.scale.set(0.95, 1.15, 0.95);
      bud.position.y = 0.77;
      root.add(bud);

      const petalGeo = new THREE.SphereGeometry(0.125, 14, 12);
      petalGeo.scale(0.98, 1.08, 0.34);

      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const p = new THREE.Mesh(petalGeo, outerPetalMat);
        p.position.set(Math.cos(a) * 0.135, 0.76, Math.sin(a) * 0.135);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = 0.48;
        root.add(p);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.32;
        const p = new THREE.Mesh(petalGeo, innerPetalMat);
        p.scale.setScalar(0.8);
        p.position.set(Math.cos(a) * 0.082, 0.8, Math.sin(a) * 0.082);
        p.rotation.y = -a + Math.PI / 2;
        p.rotation.x = 0.25;
        root.add(p);
      }
      break;
    }

    case 'teddy-bear': {
      // Warm golden-honey plush Teddy Bear with rosy cheeks, cream tummy & vibrant festive red bow
      const furMat = std(0xc97b38, 0.86, 0.01);
      const creamMat = std(0xfbe8cb, 0.85, 0.01);
      const blushMat = std(0xf77080, 0.75, 0.01);
      const eyeMat = phys({ color: 0x1e1512, roughness: 0.1, metalness: 0.08, clearcoat: 0.95 });
      const catchMat = std(0xffffff, 0.18, 0);
      const bowMat = std(0xe6293b, 0.4, 0.06);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 16), furMat);
      body.scale.set(1.02, 1.1, 0.94);
      body.position.y = 0.28;
      root.add(body);

      const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), creamMat);
      tummy.scale.set(0.92, 1.05, 0.46);
      tummy.position.set(0, 0.27, 0.2);
      root.add(tummy);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 18, 16), furMat);
      head.scale.set(1.05, 0.98, 0.98);
      head.position.y = 0.63;
      root.add(head);

      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 12), creamMat);
      snout.scale.set(1.15, 0.82, 0.82);
      snout.position.set(0, 0.59, 0.19);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), eyeMat);
      nose.scale.set(1.2, 0.85, 0.9);
      nose.position.set(0, 0.62, 0.262);
      root.add(snout, nose);

      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), furMat);
        ear.position.set(side * 0.17, 0.81, 0);
        const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), creamMat);
        innerEar.scale.set(1, 1, 0.5);
        innerEar.position.set(side * 0.17, 0.81, 0.052);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), eyeMat);
        eye.position.set(side * 0.082, 0.665, 0.2);
        const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), catchMat);
        catchlight.position.set(side * 0.082 + 0.008, 0.675, 0.222);

        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), blushMat);
        cheek.scale.set(1.2, 0.72, 0.4);
        cheek.position.set(side * 0.125, 0.605, 0.185);

        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 8, 12), furMat);
        arm.position.set(side * 0.25, 0.36, 0.08);
        arm.rotation.z = side * 0.5;
        arm.rotation.x = 0.34;

        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.125, 8, 12), furMat);
        leg.position.set(side * 0.155, 0.095, 0.19);
        leg.rotation.x = Math.PI / 2 - 0.14;
        leg.rotation.z = side * -0.18;

        const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), creamMat);
        pawPad.scale.set(1, 1.15, 0.4);
        pawPad.position.set(side * 0.185, 0.105, 0.31);

        const bowLoop = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.018, 8, 14), bowMat);
        bowLoop.position.set(side * 0.055, 0.455, 0.22);
        bowLoop.rotation.y = side * 0.28;

        root.add(ear, innerEar, eye, catchlight, cheek, arm, leg, pawPad, bowLoop);
      }
      const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), bowMat);
      bowKnot.position.set(0, 0.455, 0.23);
      root.add(bowKnot);
      break;
    }

    case 'diamond-ring': {
      // Rich ruby-crimson velvet jewelry box with satin cushion, 18k gold band & sparkling diamond
      const velvetMat = phys({
        color: 0xc91a32,
        roughness: 0.76,
        metalness: 0.02,
        sheen: 0.65,
        sheenColor: new THREE.Color(0xff8da0),
      });
      const cushionMat = std(0xfffaf2, 0.84, 0.01);
      const goldMat = std(0xf7c23e, 0.18, 0.9);
      const gemMat = phys({
        color: 0xebfaff,
        roughness: 0.03,
        metalness: 0.15,
        clearcoat: 1.0,
        emissive: 0x7cd8ff,
        emissiveIntensity: 0.42,
      });

      const base = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.23, 0.46, 0.045), velvetMat);
      base.position.y = 0.115;
      const cushion = new THREE.Mesh(createRoundedBoxGeometry(0.36, 0.09, 0.36, 0.03), cushionMat);
      cushion.position.y = 0.22;

      const lid = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.1, 0.46, 0.045), velvetMat);
      lid.position.set(0, 0.44, -0.23);
      lid.rotation.x = -1.24;

      const lidInner = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.36), cushionMat);
      lidInner.position.set(0, 0.43, -0.2);
      lidInner.rotation.x = -1.24;

      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), goldMat);
      clasp.scale.set(1.5, 0.8, 0.8);
      clasp.position.set(0, 0.19, 0.235);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 14, 28), goldMat);
      band.position.set(0, 0.325, 0.02);

      // 4 gold prongs holding diamond
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.075, 6), goldMat);
        prong.position.set(Math.cos(a) * 0.044, 0.455, 0.02 + Math.sin(a) * 0.044);
        root.add(prong);
      }

      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), gemMat);
      diamond.scale.set(1, 0.88, 1);
      diamond.position.set(0, 0.485, 0.02);

      root.add(base, cushion, lid, lidInner, clasp, band, diamond);
      break;
    }

    case 'snow-globe': {
      // Turned mahogany wood base + bright gold plaque + lively emerald pine + festive red-roof cottage + glass dome
      const woodMat = std(0x7c3c1e, 0.46, 0.08);
      const goldMat = std(0xf5be38, 0.2, 0.88);
      const snowMat = std(0xffffff, 0.84, 0.01);
      const pineMat = std(0x1d8a4e, 0.7, 0.02);
      const cottageMat = std(0xfff0dc, 0.78, 0.01);
      const roofMat = std(0xe22c3d, 0.62, 0.02);
      const winMat = std(0xffe066, 0.18, 0.1);
      const glassMat = phys({
        color: 0xe6f4ff,
        roughness: 0.06,
        metalness: 0.04,
        transparent: true,
        opacity: isSoftwareGl ? 0.3 : 0.36,
        clearcoat: 1.0,
        depthWrite: false,
      });

      const basePts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.31, 0.0),
        new THREE.Vector2(0.30, 0.05),
        new THREE.Vector2(0.27, 0.08),
        new THREE.Vector2(0.26, 0.15),
        new THREE.Vector2(0.24, 0.19),
        new THREE.Vector2(0.0, 0.19),
      ];
      const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 28), woodMat);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.018, 10, 28), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.185;
      const plaque = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.055, 0.02, 0.01), goldMat);
      plaque.position.set(0, 0.095, 0.27);

      const snowMound = new THREE.Mesh(new THREE.SphereGeometry(0.23, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
      snowMound.scale.set(1, 0.32, 1);
      snowMound.position.y = 0.18;

      // Mini snow-dusted pine inside
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.08, 8), woodMat);
      trunk.position.set(-0.075, 0.26, -0.02);
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.15, 10), pineMat);
      c1.position.set(-0.075, 0.35, -0.02);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.13, 10), pineMat);
      c2.position.set(-0.075, 0.44, -0.02);
      const miniStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), goldMat);
      miniStar.position.set(-0.075, 0.525, -0.02);

      // Tiny cozy cottage beside the tree
      const house = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.1), cottageMat);
      house.position.set(0.085, 0.265, 0.03);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.075, 4), roofMat);
      roof.position.set(0.085, 0.345, 0.03);
      roof.rotation.y = Math.PI / 4;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.01), winMat);
      win.position.set(0.085, 0.265, 0.082);

      // Floating snow dots
      const flakeGeo = new THREE.SphereGeometry(0.013, 6, 6);
      for (const [fx, fy, fz] of [
        [-0.14, 0.48, 0.08],
        [0.14, 0.53, -0.05],
        [0.05, 0.41, 0.15],
        [-0.08, 0.59, -0.09],
        [0.01, 0.56, 0.09],
      ]) {
        const fl = new THREE.Mesh(flakeGeo, snowMat);
        fl.position.set(fx, fy, fz);
        root.add(fl);
      }

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.285, 24, 20), glassMat);
      dome.position.y = 0.44;
      dome.renderOrder = 3;

      root.add(base, band, plaque, snowMound, trunk, c1, c2, miniStar, house, roof, win, dome);
      break;
    }

    case 'hot-cocoa': {
      // Glossy festive holiday-red ceramic mug + whipped cream swirl + marshmallows + vivid peppermint candy cane!
      const mugMat = phys({ color: 0xe0283b, roughness: 0.2, metalness: 0.04, clearcoat: 0.68 });
      const cozyMat = std(0xfff9f0, 0.82, 0.01);
      const cocoaMat = std(0x542c1a, 0.2, 0.05);
      const creamMat = std(0xfffcf7, 0.68, 0.01);
      const caneTex = createCandyCaneTexture();
      const caneMat = phys({ map: caneTex, roughness: 0.2, clearcoat: 0.7 });

      // Plump rounded ceramic mug via LatheGeometry
      const mugPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.18, 0.0),
        new THREE.Vector2(0.22, 0.06),
        new THREE.Vector2(0.245, 0.22),
        new THREE.Vector2(0.24, 0.39),
        new THREE.Vector2(0.225, 0.43),
        new THREE.Vector2(0.195, 0.42),
        new THREE.Vector2(0.195, 0.37),
        new THREE.Vector2(0.0, 0.37),
      ];
      const cup = new THREE.Mesh(new THREE.LatheGeometry(mugPts, 28), mugMat);

      // Knitted cream cup sleeve band
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.238, 0.11, 24, 1, true), cozyMat);
      sleeve.position.y = 0.21;

      // Soft curved ceramic handle
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.22, 0.34, 0),
        new THREE.Vector3(0.35, 0.31, 0),
        new THREE.Vector3(0.35, 0.16, 0),
        new THREE.Vector3(0.21, 0.12, 0),
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 18, 0.032, 10, false), mugMat);

      const cocoa = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 22), cocoaMat);
      cocoa.position.y = 0.39;

      // Whipped cream peak + mini marshmallows
      const whip = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.055, 10, 20), creamMat);
      whip.rotation.x = Math.PI / 2;
      whip.position.y = 0.42;
      const whipTop = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.11, 14), creamMat);
      whipTop.position.y = 0.49;

      for (const [mx, my, mz] of [
        [-0.08, 0.43, 0.06],
        [0.08, 0.43, -0.05],
        [0.03, 0.44, 0.09],
        [-0.06, 0.42, -0.08],
      ]) {
        const marsh = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.024, 6, 10), creamMat);
        marsh.position.set(mx, my, mz);
        marsh.rotation.set(0.3, mx * 6, -0.2);
        root.add(marsh);
      }

      // Real hooked striped candy cane!
      const caneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.07, 0.36, -0.04),
        new THREE.Vector3(-0.14, 0.56, -0.03),
        new THREE.Vector3(-0.19, 0.65, -0.02),
        new THREE.Vector3(-0.25, 0.63, -0.02),
        new THREE.Vector3(-0.26, 0.56, -0.02),
      ]);
      const candyCane = new THREE.Mesh(new THREE.TubeGeometry(caneCurve, 22, 0.022, 10, false), caneMat);

      root.add(cup, sleeve, handle, cocoa, whip, whipTop, candyCane);
      break;
    }

    case 'music-box': {
      // Rich chestnut holiday music box with bright brass feet, crimson velvet interior, golden star & wind-up key
      const woodMat = std(0x8e4722, 0.44, 0.08);
      const interiorMat = std(0xd62839, 0.78, 0.02);
      const brassMat = std(0xf6c13d, 0.18, 0.9);
      const creamMat = std(0xfff9ee, 0.64, 0.02);

      const box = new THREE.Mesh(createRoundedBoxGeometry(0.48, 0.28, 0.42, 0.04), woodMat);
      box.position.y = 0.18;

      // 4 little golden bun feet
      for (const sx of [-0.18, 0.18]) {
        for (const sz of [-0.15, 0.15]) {
          const foot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), brassMat);
          foot.position.set(sx, 0.038, sz);
          root.add(foot);
        }
      }

      // Open hinged lid behind
      const lid = new THREE.Mesh(createRoundedBoxGeometry(0.48, 0.06, 0.42, 0.025), woodMat);
      lid.position.set(0, 0.49, -0.22);
      lid.rotation.x = -1.25;

      // Interior recessed plate & musical brass cylinder
      const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.34), interiorMat);
      topPlate.position.y = 0.32;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 14), brassMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(-0.07, 0.365, 0.04);

      const frontPlaque = new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.1, 0.02, 0.01), creamMat);
      frontPlaque.position.set(0, 0.18, 0.212);

      // Spinning golden star finial on post
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.16, 12), brassMat);
      post.position.set(0.08, 0.41, -0.02);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), brassMat);
      star.scale.set(1, 1.15, 0.38);
      star.position.set(0.08, 0.56, -0.02);

      // Side brass wind-up key
      const crankShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), brassMat);
      crankShaft.rotation.z = Math.PI / 2;
      crankShaft.position.set(0.28, 0.18, 0);
      const crankBow1 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 16), brassMat);
      crankBow1.position.set(0.35, 0.215, 0);
      crankBow1.rotation.y = Math.PI / 2;
      const crankBow2 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 16), brassMat);
      crankBow2.position.set(0.35, 0.145, 0);
      crankBow2.rotation.y = Math.PI / 2;

      root.add(box, lid, topPlate, drum, frontPlaque, post, star, crankShaft, crankBow1, crankBow2);
      break;
    }

    case 'knit-scarf': {
      // COMPLETELY POLISHED 3D COZY KNIT SCARF!
      // Coiled plump ribbed knit collar loop + two gracefully draped curved ribbon tails + procedural yarn knit weave + 10 dangling soft cream tassels!
      const knitTex = createKnitPatternTexture();
      const yarnMat = phys({
        map: knitTex,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.75,
        sheenColor: new THREE.Color(0xffcfd6),
        sheenRoughness: 0.65,
      });
      const creamYarnMat = phys({
        color: 0xfff9f0,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.6,
      });
      const sageTrimMat = std(0x1d8a4e, 0.84, 0.01);

      // 1. Plush doubled cozy neck coil (stacked soft elliptical torus loops resting warmly on floor)
      const lowerCoil = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.088, 16, 36), yarnMat);
      lowerCoil.rotation.x = Math.PI / 2;
      lowerCoil.scale.set(1.12, 0.94, 0.92);
      lowerCoil.position.set(-0.04, 0.095, -0.02);

      const upperCoil = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.08, 16, 36), yarnMat);
      upperCoil.rotation.x = Math.PI / 2 - 0.12;
      upperCoil.rotation.z = 0.08;
      upperCoil.scale.set(1.06, 0.96, 0.92);
      upperCoil.position.set(-0.03, 0.215, -0.03);

      // Decorative ribbed knit accent rings hugging the coil
      const ribRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.015, 8, 18), creamYarnMat);
      ribRing1.position.set(-0.24, 0.21, 0.04);
      ribRing1.rotation.y = 0.5;
      const ribRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.014, 8, 18), sageTrimMat);
      ribRing2.position.set(-0.2, 0.21, 0.11);
      ribRing2.rotation.y = 0.8;

      // 2. Two gracefully curved draped scarf tails flowing forward & out of the knot
      const tail1Curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.04, 0.23, 0.14),
        new THREE.Vector3(0.14, 0.18, 0.26),
        new THREE.Vector3(0.24, 0.09, 0.31),
        new THREE.Vector3(0.34, 0.045, 0.26),
      ]);
      const tail1Geo = new THREE.TubeGeometry(tail1Curve, 20, 0.068, 12, false);
      tail1Geo.scale(1, 0.52, 1.15);
      const tail1 = new THREE.Mesh(tail1Geo, yarnMat);

      const tail2Curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.18, 0.15),
        new THREE.Vector3(-0.14, 0.12, 0.29),
        new THREE.Vector3(-0.08, 0.055, 0.37),
        new THREE.Vector3(0.02, 0.042, 0.38),
      ]);
      const tail2Geo = new THREE.TubeGeometry(tail2Curve, 20, 0.064, 12, false);
      tail2Geo.scale(1, 0.5, 1.12);
      const tail2 = new THREE.Mesh(tail2Geo, yarnMat);

      // Cream stripe cuff near each draped end
      const cuff1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.068, 0.155), creamYarnMat);
      cuff1.position.set(0.29, 0.05, 0.285);
      cuff1.rotation.y = -0.42;

      const cuff2 = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.064, 0.145), creamYarnMat);
      cuff2.position.set(-0.03, 0.046, 0.375);
      cuff2.rotation.y = 0.2;

      // 10 cute soft cream yarn fringe tassels fanning neatly from both scarf ends
      for (let i = -2; i <= 2; i++) {
        const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.075, 4, 6), creamYarnMat);
        t1.rotation.z = Math.PI / 2;
        t1.rotation.y = -0.42 + i * 0.05;
        t1.position.set(0.39 + Math.abs(i) * 0.004, 0.032, 0.25 + i * 0.03);
        root.add(t1);

        const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.072, 4, 6), creamYarnMat);
        t2.rotation.z = Math.PI / 2;
        t2.rotation.y = 0.22 + i * 0.05;
        t2.position.set(0.075, 0.03, 0.385 + i * 0.028);
        root.add(t2);
      }

      root.add(lowerCoil, upperCoil, ribRing1, ribRing2, tail1, tail2, cuff1, cuff2);
      break;
    }

    case 'cupcake': {
      // Golden buttercream fluted cup + plump sponge + fluffy snow frosting + vivid cherry & bright rainbow sprinkles
      const wrapMat = std(0xf2b738, 0.62, 0.06);
      const spongeMat = std(0xd99958, 0.82, 0.01);
      const frostMat = phys({
        color: 0xfffaf4,
        roughness: 0.36,
        metalness: 0.01,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xffc9d4),
      });
      const cherryMat = phys({ color: 0xe6192e, roughness: 0.12, metalness: 0.04, clearcoat: 0.95 });
      const stemMat = std(0x1f8c4c, 0.62, 0.02);
      const sprinkleColors = [0xe82a3c, 0x1fa358, 0xffc226, 0x2f82f0];

      // Pleated fluted cupcake liner
      const wrapper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.23, 20), wrapMat);
      wrapper.position.y = 0.115;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.013, 0.23, 6), wrapMat);
        pleat.position.set(Math.cos(a) * 0.205, 0.115, Math.sin(a) * 0.205);
        pleat.rotation.z = -Math.cos(a) * 0.26;
        pleat.rotation.x = Math.sin(a) * 0.26;
        root.add(pleat);
      }

      const cakeDome = new THREE.Mesh(new THREE.SphereGeometry(0.235, 18, 12), spongeMat);
      cakeDome.scale.set(1, 0.45, 1);
      cakeDome.position.y = 0.235;

      const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.078, 12, 24), frostMat);
      swirl1.rotation.x = Math.PI / 2;
      swirl1.position.y = 0.29;
      const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.068, 12, 22), frostMat);
      swirl2.rotation.x = Math.PI / 2;
      swirl2.position.y = 0.39;
      const swirl3 = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.052, 10, 18), frostMat);
      swirl3.rotation.x = Math.PI / 2;
      swirl3.position.y = 0.47;

      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), cherryMat);
      cherry.position.set(0, 0.56, 0);
      const cherryStemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.62, 0),
        new THREE.Vector3(0.03, 0.69, 0.01),
        new THREE.Vector3(0.08, 0.72, 0.01),
      ]);
      const cherryStem = new THREE.Mesh(new THREE.TubeGeometry(cherryStemCurve, 10, 0.008, 6, false), stemMat);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sp = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.013, 0.03, 4, 6),
          std(sprinkleColors[i % sprinkleColors.length], 0.35, 0.05)
        );
        sp.position.set(Math.cos(a) * 0.19, 0.34 + (i % 2) * 0.07, Math.sin(a) * 0.19);
        sp.rotation.set(0.5, a, 0.7);
        root.add(sp);
      }

      root.add(wrapper, cakeDome, swirl1, swirl2, swirl3, cherry, cherryStem);
      break;
    }

    case 'camera': {
      // Lively holiday teal-mint & crisp cream Polaroid instant camera with bright rainbow stripe & mini photo!
      const bodyMat = std(0xfffaf2, 0.42, 0.03);
      const mintMat = std(0x28a484, 0.48, 0.04);
      const darkMat = std(0x2a2428, 0.32, 0.24);
      const lensGlass = phys({ color: 0x1c3a66, roughness: 0.04, metalness: 0.28, clearcoat: 1.0 });
      const roseBtn = std(0xe82c3f, 0.28, 0.05);

      const body = new THREE.Mesh(createRoundedBoxGeometry(0.54, 0.38, 0.28, 0.055), bodyMat);
      body.position.y = 0.2;
      const bottomTrim = new THREE.Mesh(createRoundedBoxGeometry(0.548, 0.13, 0.286, 0.04), mintMat);
      bottomTrim.position.y = 0.085;

      // Vivid rainbow Polaroid stripe under the lens
      const stripeHexes = [0xeb2b3e, 0xffbe26, 0x22ab5c, 0x2e82f2];
      stripeHexes.forEach((hex, idx) => {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.012), std(hex, 0.35, 0.02));
        st.position.set(-0.033 + idx * 0.022, 0.08, 0.146);
        root.add(st);
      });

      const lensOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.132, 0.085, 24), darkMat);
      lensOuter.rotation.x = Math.PI / 2;
      lensOuter.position.set(0, 0.22, 0.155);
      const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 8, 24), std(0xe5c47a, 0.25, 0.8));
      lensRing.position.set(0, 0.22, 0.198);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.02, 20), lensGlass);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, 0.22, 0.2);

      const viewfinder = new THREE.Mesh(createRoundedBoxGeometry(0.1, 0.085, 0.035, 0.018), darkMat);
      viewfinder.position.set(-0.175, 0.315, 0.142);
      const flash = new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.075, 0.035, 0.016), std(0xfff5d8, 0.2, 0.08));
      flash.position.set(0.17, 0.315, 0.142);
      const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.045, 16), roseBtn);
      shutter.position.set(-0.175, 0.405, 0.02);

      // Printed instant photo peeking out front slot with mini pine print
      const photo = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.23), std(0xfffefb, 0.5, 0));
      photo.position.set(0, 0.04, 0.225);
      const photoPic = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.014, 0.15), std(0xd8e8e0, 0.7, 0));
      photoPic.position.set(0, 0.042, 0.215);

      root.add(body, bottomTrim, lensOuter, lensRing, glass, viewfinder, flash, shutter, photo, photoPic);
      break;
    }

    case 'star-lantern': {
      // Radiant Filipino Capiz Shell Parol (lively golden star + festive ruby inner rays + vibrant emerald/red tassels!)
      const capizMat = phys({
        color: 0xffd23f,
        emissive: 0xf0a51a,
        emissiveIntensity: 0.36,
        roughness: 0.24,
        metalness: 0.38,
        clearcoat: 0.55,
      });
      const blushRayMat = std(0xeb2e44, 0.38, 0.08);
      const ringMat = std(0xd92538, 0.38, 0.06);
      const sageMat = std(0x1f9954, 0.64, 0.02);
      const pearlMat = std(0xfffdf5, 0.26, 0.1);

      const center = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), pearlMat);
      center.scale.set(1, 1, 0.55);
      center.position.y = 0.5;
      root.add(center);

      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + Math.PI / 2;
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.27, 4), capizMat);
        ray.position.set(Math.cos(angle) * 0.165, 0.5 + Math.sin(angle) * 0.165, 0);
        ray.rotation.z = angle - Math.PI / 2;
        root.add(ray);

        const subAngle = angle + Math.PI / 5;
        const subRay = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 4), blushRayMat);
        subRay.position.set(Math.cos(subAngle) * 0.11, 0.5 + Math.sin(subAngle) * 0.11, 0);
        subRay.rotation.z = subAngle - Math.PI / 2;
        root.add(subRay);
      }

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.024, 10, 36), ringMat);
      ring.position.y = 0.5;
      root.add(ring);

      // Tiny capiz beads around ring
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), pearlMat);
        bead.position.set(Math.cos(a) * 0.305, 0.5 + Math.sin(a) * 0.305, 0);
        root.add(bead);
      }

      // Two-tone Pinoy Parol tails (Buntot ng Parol)
      const tasselL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 8), ringMat);
      tasselL.position.set(-0.11, 0.11, 0);
      const tasselM = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 8), capizMat);
      tasselM.position.set(0, 0.13, 0);
      const tasselR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 8), sageMat);
      tasselR.position.set(0.11, 0.11, 0);
      root.add(tasselL, tasselM, tasselR);
      break;
    }
  }

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });

  return root;
}

/**
 * Cute 3D Folded Parchment Letter tucked inside a soft pastel envelope with a glossy rose wax seal.
 * Flies/nests inside the open Christmas gift box right next to the chosen 3D gift!
 */
export function createBoxLetterMesh(isSoftwareGl = false): THREE.Group {
  const group = new THREE.Group();

  // Crisp lined parchment peeking out of envelope
  const paperCanvas = document.createElement('canvas');
  paperCanvas.width = 256;
  paperCanvas.height = 192;
  const ctx = paperCanvas.getContext('2d')!;
  ctx.fillStyle = '#FFFBF4';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = 'rgba(180, 145, 130, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 34; y < 176; y += 22) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(230, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#C85868';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('Merry Christmas,', 28, 52);

  const paperTex = new THREE.CanvasTexture(paperCanvas);
  paperTex.colorSpace = THREE.SRGBColorSpace;

  const envMat = new THREE.MeshStandardMaterial({ color: 0xf7e7dc, roughness: 0.78, metalness: 0.02 });
  const flapMat = new THREE.MeshStandardMaterial({ color: 0xf2dcd0, roughness: 0.76, metalness: 0.02 });
  const paperMat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.85, metalness: 0.01 });
  const sealMat = new THREE.MeshPhysicalMaterial({
    color: 0xd45264,
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.65,
  });

  const body = new THREE.Mesh(createRoundedBoxGeometry(0.92, 0.62, 0.055, 0.025), envMat);
  body.position.y = 0.31;

  // Stationery card peeking up slightly from top of envelope
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.52, 0.02), paperMat);
  sheet.position.set(0, 0.44, -0.012);

  // Decorative triangular envelope flap on front
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.44, 0);
  flapShape.lineTo(0.44, 0);
  flapShape.lineTo(0, -0.28);
  flapShape.closePath();
  const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  const flap = new THREE.Mesh(flapGeo, flapMat);
  flap.position.set(0, 0.6, 0.022);

  // Glossy berry-rose wax seal medallion at tip of flap
  const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.032, 20), sealMat);
  waxSeal.rotation.x = Math.PI / 2;
  waxSeal.position.set(0, 0.33, 0.046);
  const sealRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.01, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xebb963, roughness: 0.3, metalness: 0.75 })
  );
  sealRim.position.set(0, 0.33, 0.064);

  group.add(body, sheet, flap, waxSeal, sealRim);
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });
  return group;
}

export interface SecretMysteryBoxRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  lidPivot: THREE.Group;
  qGroup: THREE.Group;
  innerGlowMat: THREE.MeshBasicMaterial;
  sparkles: THREE.Mesh[];
}

/**
 * Animated 3D Indigo Mystery Secret Gift Box with lavender satin ribbon, hinged peek-a-boo lid,
 * warm golden interior glow, floating golden "?" question mark, and tiny rising sparkle stars.
 */
export function createSecretMysteryBoxMesh(isSoftwareGl = false): SecretMysteryBoxRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const indigoBaseMat = new THREE.MeshStandardMaterial({ color: 0x3b4099, roughness: 0.56, metalness: 0.06 });
  const indigoLidMat = new THREE.MeshStandardMaterial({ color: 0x4f55b8, roughness: 0.48, metalness: 0.08 });
  const innerWallMat = new THREE.MeshStandardMaterial({ color: 0x262968, roughness: 0.8, metalness: 0.02 });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xd5d8f8,
    roughness: 0.32,
    metalness: 0.08,
    sheen: 0.65,
  });
  const goldQMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7b933,
    roughness: 0.2,
    metalness: 0.35,
    clearcoat: 0.85,
    emissive: 0xd18a10,
    emissiveIntensity: 0.16,
  });
  const innerGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffe082,
    transparent: true,
    opacity: 0.08,
  });
  const sparkleMat = new THREE.MeshBasicMaterial({
    color: 0xffd559,
    transparent: true,
    opacity: 0,
  });

  // Rounded deep indigo base
  const base = new THREE.Mesh(createRoundedBoxGeometry(0.92, 0.66, 0.92, 0.07), indigoBaseMat);
  base.position.y = 0.33;

  // Recessed interior cavity + warm golden glow plate that shines out when lid peeks open
  const innerCavity = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.8), innerWallMat);
  innerCavity.position.y = 0.642;
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), innerGlowMat);
  innerGlow.rotation.x = -Math.PI / 2;
  innerGlow.position.y = 0.668;

  const ribbonBaseX = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.66, 0.18), ribbonMat);
  ribbonBaseX.position.y = 0.33;
  const ribbonBaseZ = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.94), ribbonMat);
  ribbonBaseZ.position.y = 0.33;

  bodyGroup.add(base, innerCavity, innerGlow, ribbonBaseX, ribbonBaseZ);

  // Articulated hinged lid pivoted along back edge so it can playfully peek open!
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.65, -0.46);

  const lid = new THREE.Mesh(createRoundedBoxGeometry(1.02, 0.2, 1.02, 0.06), indigoLidMat);
  lid.position.set(0, 0.07, 0.46);

  const ribbonLidX = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.21, 0.19), ribbonMat);
  ribbonLidX.position.set(0, 0.07, 0.46);
  const ribbonLidZ = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.21, 1.04), ribbonMat);
  ribbonLidZ.position.set(0, 0.07, 0.46);

  lidPivot.add(lid, ribbonLidX, ribbonLidZ);
  bodyGroup.add(lidPivot);

  // Plump glossy 3D Golden Question Mark "?" floating & bobbing independently above the lid
  const qGroup = new THREE.Group();
  qGroup.position.set(0, 0.94, 0.05);
  qGroup.rotation.z = -0.14;
  qGroup.rotation.x = 0.22;

  const qCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.44, 0),
    new THREE.Vector3(-0.16, 0.62, 0),
    new THREE.Vector3(0.02, 0.69, 0),
    new THREE.Vector3(0.19, 0.59, 0),
    new THREE.Vector3(0.17, 0.42, 0),
    new THREE.Vector3(0.02, 0.33, 0),
    new THREE.Vector3(0.0, 0.22, 0),
  ]);
  const qHook = new THREE.Mesh(new THREE.TubeGeometry(qCurve, 28, 0.078, 14, false), goldQMat);
  const qCapStart = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), goldQMat);
  qCapStart.position.set(-0.18, 0.44, 0);
  const qCapEnd = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), goldQMat);
  qCapEnd.position.set(0.0, 0.22, 0);
  const qDot = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), goldQMat);
  qDot.position.set(0.0, 0.03, 0);

  qGroup.add(qHook, qCapStart, qCapEnd, qDot);
  bodyGroup.add(qGroup);

  // 3 tiny golden octahedron sparkle gems that burst out gently whenever the lid peeks open
  const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkles: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(sparkleGeo, sparkleMat.clone());
    sp.position.set((i - 1) * 0.26, 0.78, 0.22);
    bodyGroup.add(sp);
    sparkles.push(sp);
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== innerGlow && !sparkles.includes(obj as THREE.Mesh)) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });

  return { group, bodyGroup, lidPivot, qGroup, innerGlowMat, sparkles };
}

/**
 * Builds a sculptural 4-loop satin ribbon bow with trailing tails.
 */
export function createSatinBowMesh(ribbonMat: THREE.Material): THREE.Group {
  const bow = new THREE.Group();
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), ribbonMat);
  knot.scale.set(1.15, 0.85, 1.15);
  bow.add(knot);

  const angles = [0.38, Math.PI - 0.38, -0.38, Math.PI + 0.38];
  for (const ang of angles) {
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, 0),
      new THREE.Vector3(dx * 0.24, 0.21, dz * 0.15),
      new THREE.Vector3(dx * 0.37, 0.05, dz * 0.22),
      new THREE.Vector3(0, 0.01, 0),
    ]);
    const loop = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.042, 8, false), ribbonMat);
    bow.add(loop);
  }

  for (const side of [-1, 1]) {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, 0),
      new THREE.Vector3(side * 0.18, 0.03, 0.18),
      new THREE.Vector3(side * 0.3, -0.02, 0.31),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.028, 8, false), ribbonMat);
    bow.add(tail);
  }
  return bow;
}

/**
 * Builds a GRAND, towering 6-tier procedural 3D Christmas Tree with quilted pastel tree skirt,
 * snow-frosted sage-pine boughs, draped golden bead garlands, glossy pastel ornaments,
 * 42 warm fairy bulbs, and a radiant large Filipino Capiz Star topper!
 * Base unscaled height is ~5.9 units (scaled 1.38x in Tree Room -> ~8.1 units tall!).
 */
export function createChristmasTreeMesh(options?: { scale?: number; isSoftwareGl?: boolean }): THREE.Group {
  const tree = new THREE.Group();
  const scale = options?.scale ?? 1;
  const isSoftwareGl = options?.isSoftwareGl ?? false;

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x704224, roughness: 0.85, metalness: 0.02 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0xd9283a, roughness: 0.8, metalness: 0.02 });
  const skirtTrimMat = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.86, metalness: 0.02 });
  const snowRimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.01 });
  const garlandMat = new THREE.MeshStandardMaterial({ color: 0xf7c53e, roughness: 0.22, metalness: 0.82 });

  // Lively, rich Christmas spruce evergreen gradient across all 6 tiers!
  const pineColors = [0x14693a, 0x187843, 0x1d874c, 0x229454, 0x28a35e, 0x31b36a];

  // Plush quilted circular tree skirt grounded cleanly at y = 0.02
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.92, 0.06, 36), skirtMat);
  skirt.position.y = 0.03;
  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.048, 10, 36), skirtTrimMat);
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.045;
  tree.add(skirt, skirtTrim);

  // Sturdy wooden trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.1, 14), trunkMat);
  trunk.position.y = 0.55;
  tree.add(trunk);

  // 6 grand sculpted evergreen tiers reaching ~5.45 units tall
  const tiers = [
    { r: 2.02, h: 1.55, y: 1.52 },
    { r: 1.74, h: 1.42, y: 2.34 },
    { r: 1.44, h: 1.28, y: 3.08 },
    { r: 1.14, h: 1.16, y: 3.74 },
    { r: 0.84, h: 1.02, y: 4.32 },
    { r: 0.52, h: 0.88, y: 4.86 },
  ];

  tiers.forEach((t, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: pineColors[idx],
      roughness: 0.84,
      metalness: 0.02,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 14), mat);
    cone.position.y = t.y;
    cone.rotation.y = idx * 0.38;
    tree.add(cone);

    // Subtle soft snow-flocked trim band tucked along every other lower bough rim
    const rimY = t.y - t.h * 0.44;
    const snowBead = new THREE.Mesh(new THREE.TorusGeometry(t.r * 0.95, 0.032, 6, 22), snowRimMat);
    snowBead.rotation.x = Math.PI / 2;
    snowBead.position.y = rimY;
    tree.add(snowBead);
  });

  // Draped golden holiday ribbon garlands spiraling gracefully around the giant tree
  const garlandPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 54; i++) {
    const u = i / 54;
    const angle = u * Math.PI * 10;
    const y = 0.92 + u * 3.76;
    const radius = 1.9 * (1 - u * 0.85) + 0.02;
    const dip = Math.sin(u * Math.PI * 20) * 0.045;
    garlandPts.push(new THREE.Vector3(Math.cos(angle) * radius, y + dip, Math.sin(angle) * radius));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
  const garlandMesh = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 84, 0.024, 6, false), garlandMat);
  tree.add(garlandMesh);

  // Lively glossy Christmas baubles nestled across all 6 tiers!
  const ornPalette = [0xe8253a, 0xffc226, 0x2c82f2, 0x9b4ee8, 0xff7533, 0xfffbf0];
  const ornGeo = new THREE.SphereGeometry(0.115, 12, 10);
  const ornMats = ornPalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, metalness: 0.56 })
  );

  const ornRingDefs = [
    { y: 1.02, r: 1.84, count: 11 },
    { y: 1.84, r: 1.56, count: 10 },
    { y: 2.6, r: 1.28, count: 9 },
    { y: 3.3, r: 1.0, count: 8 },
    { y: 3.94, r: 0.72, count: 6 },
    { y: 4.52, r: 0.44, count: 5 },
  ];
  let ornIdx = 0;
  for (const ring of ornRingDefs) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + ring.y * 0.65;
      const orb = new THREE.Mesh(ornGeo, ornMats[ornIdx % ornMats.length]);
      orb.position.set(Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r);
      tree.add(orb);
      ornIdx++;
    }
  }

  // 42 bright festive fairy lights glowing across the tree
  const bulbGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5bf,
    emissive: 0xffc838,
    emissiveIntensity: 1.4,
    roughness: 0.18,
  });
  for (let i = 0; i < 42; i++) {
    const t = i / 42;
    const angle = t * Math.PI * 13 + 0.5;
    const y = 0.9 + t * 4.15;
    const r = 1.9 * (1 - t * 0.82) + 0.05;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    tree.add(bulb);
  }

  // Grand Radiant Pinoy Capiz Star Topper crowning the giant tree!
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd542,
    emissive: 0xf2a518,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.68,
  });
  const ringTopMat = new THREE.MeshStandardMaterial({ color: 0xe6293d, roughness: 0.3, metalness: 0.22 });

  const starGroup = new THREE.Group();
  starGroup.position.y = 5.56;
  const starCenter = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), starMat);
  starCenter.scale.set(1, 1, 0.5);
  starGroup.add(starCenter);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 4), starMat);
    ray.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
    ray.rotation.z = a - Math.PI / 2;
    starGroup.add(ray);
  }
  const starHalo = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.028, 10, 32), ringTopMat);
  starGroup.add(starHalo);
  tree.add(starGroup);

  tree.scale.setScalar(scale);
  tree.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });

  return tree;
}

/**
 * Builds a wrapped 3D Gift Box for the Christmas Tree Room (beveled rounded pastel box,
 * satin cross-ribbons, sculpted bow, and a front Christmas Gift Card tag displaying To: / From:).
 */
export function createWrappedRoomGiftBox(options: {
  boxColor: string;
  ribbonColor: string;
  toName: string;
  fromName: string;
  cardDesign: GiftCardDesignId;
  scale?: number;
  isSoftwareGl?: boolean;
  isGhost?: boolean;
}): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const isGhost = options.isGhost ?? false;
  const isSoftwareGl = options.isSoftwareGl ?? false;

  const boxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.boxColor || '#D86C7A'),
    roughness: 0.66,
    metalness: 0.03,
    transparent: isGhost,
    opacity: isGhost ? 0.62 : 1,
  });

  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: RIBBON_HEX[options.ribbonColor] ?? 0xe0ba68,
    roughness: 0.3,
    metalness: 0.14,
    sheen: 0.6,
    transparent: isGhost,
    opacity: isGhost ? 0.72 : 1,
  });

  const cardTex = createGiftCardCanvasTexture({
    designId: options.cardDesign,
    toName: options.toName,
    fromName: options.fromName,
  });
  const cardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cardTex,
    roughness: 0.74,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const base = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.56, 0.76, 0.04), boxMat);
  base.position.y = 0.28;
  const bandX = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.55, 0.11), ribbonMat);
  bandX.position.y = 0.28;
  const bandZ = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.55, 0.78), ribbonMat);
  bandZ.position.y = 0.28;

  const lid = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.15, 0.84, 0.035), boxMat);
  lid.position.y = 0.61;
  const lidBandX = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.155, 0.12), ribbonMat);
  lidBandX.position.y = 0.61;
  const lidBandZ = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.155, 0.86), ribbonMat);
  lidBandZ.position.y = 0.61;

  const bow = createSatinBowMesh(ribbonMat);
  bow.scale.setScalar(0.68);
  bow.position.y = 0.71;

  // Front Christmas Gift Card tag
  const cardPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.32), cardMat);
  cardPlane.position.set(0, 0.27, 0.398);

  group.add(base, bandX, bandZ, lid, lidBandX, lidBandZ, bow, cardPlane);
  group.scale.setScalar(options.scale ?? 1);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = !isSoftwareGl && !isGhost;
      obj.receiveShadow = !isSoftwareGl && !isGhost;
    }
  });

  const dispose = () => {
    cardTex.dispose();
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
      else if (m.material) m.material.dispose();
    });
  };

  return { group, dispose };
}

/**
 * Procedural radial alpha map for studio floors:
 * Solid white in the center stage (so shadows and contact grounding remain crisp),
 * smoothly fading along an S-curve to pure black well before the outer edge so the
 * 3D floor dissolves seamlessly into the backdrop with zero visible horizon line.
 */
export function createRadialFloorAlphaTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(half, half, half * 0.16, half, half, half * 0.92);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(248,248,248,1)');
  grad.addColorStop(0.55, 'rgba(182,182,182,1)');
  grad.addColorStop(0.76, 'rgba(72,72,72,1)');
  grad.addColorStop(0.92, 'rgba(14,14,14,1)');
  grad.addColorStop(1.0, 'rgba(0,0,0,1)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a crisp 4-point sparkle star on a 2D canvas.
 */
function drawCanvasSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a crisp 5-point mini Filipino Capiz Parol star for the Pasko Gold frame.
 */
function drawMiniParolStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 1.18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : outerR * 0.42;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws festive evergreen holly leaves + berries in frame corners.
 */
function drawCornerHolly(ctx: CanvasRenderingContext2D, x: number, y: number, flipX = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, 1);

  ctx.fillStyle = '#1E8C4F';
  ctx.beginPath();
  ctx.ellipse(-10, -4, 12, 6, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(9, 4, 11, 5.5, 0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FF4D5E';
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.arc(-5, 4, 3.6, 0, Math.PI * 2);
  ctx.arc(5, -3, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders a high-resolution sRGB Polaroid texture compositing an uploaded photograph
 * (center-cropped cleanly) with one of the 4 festive frame variations and optional caption.
 */
export function createPolaroidCanvasTexture(options: {
  image: HTMLImageElement | null;
  frameStyle: PhotoFrameStyleId;
  caption?: string;
  maxAnisotropy?: number;
}): THREE.CanvasTexture {
  const W = 512;
  const H = 620;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const spec = PHOTO_FRAME_STYLE_MAP[options.frameStyle] ?? PHOTO_FRAME_STYLE_MAP.classic;

  // 1. Base instant-film card stock
  ctx.fillStyle = spec.frameBgHex;
  ctx.fillRect(0, 0, W, H);

  // Subtle paper sheen gradient across card
  const sheen = ctx.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Outer perimeter accent frame
  ctx.strokeStyle = spec.trimHex;
  ctx.lineWidth = options.frameStyle === 'classic' ? 4 : 6;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // 2. Square instant-photo aperture
  const padX = 36;
  const padTop = 36;
  const photoW = W - padX * 2; // 440
  const photoH = 440;

  // Recessed shadow backing behind photo
  ctx.fillStyle = options.frameStyle === 'starry-night' ? '#091020' : '#1E1B1A';
  ctx.fillRect(padX, padTop, photoW, photoH);

  if (options.image && options.image.naturalWidth > 0 && options.image.naturalHeight > 0) {
    // Object-fit: cover center crop so portrait or landscape photos fill the frame cleanly
    const imgW = options.image.naturalWidth;
    const imgH = options.image.naturalHeight;
    const imgRatio = imgW / imgH;
    const boxRatio = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = imgW;
    let sh = imgH;
    if (imgRatio > boxRatio) {
      sw = imgH * boxRatio;
      sx = (imgW - sw) / 2;
    } else {
      sh = imgW / boxRatio;
      sy = (imgH - sh) / 2;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX, padTop, photoW, photoH);
    ctx.clip();
    ctx.drawImage(options.image, sx, sy, sw, sh, padX, padTop, photoW, photoH);
    ctx.restore();
  } else {
    // Graceful dark velvet placeholder while image loads
    const phGrad = ctx.createLinearGradient(padX, padTop, padX + photoW, padTop + photoH);
    phGrad.addColorStop(0, '#272936');
    phGrad.addColorStop(1, '#161822');
    ctx.fillStyle = phGrad;
    ctx.fillRect(padX, padTop, photoW, photoH);
  }

  // Crisp hairline around photo window
  ctx.strokeStyle =
    options.frameStyle === 'classic'
      ? 'rgba(58, 45, 40, 0.14)'
      : options.frameStyle === 'holly'
        ? '#FFF6EB'
        : spec.trimHex;
  ctx.lineWidth = options.frameStyle === 'classic' ? 2 : 3;
  ctx.strokeRect(padX, padTop, photoW, photoH);

  // 3. Frame-specific handcrafted ornament details
  if (options.frameStyle === 'starry-night') {
    // Golden corner sparkle stars & stardust inspired by the midnight reference frame
    drawCanvasSparkle(ctx, 26, 26, 15, 4.5, '#F5D376');
    drawCanvasSparkle(ctx, 56, 20, 7, 2.2, '#FFE8A3');
    drawCanvasSparkle(ctx, W - 26, 26, 11, 3.2, '#E8C15A');
    drawCanvasSparkle(ctx, 28, H - 28, 10, 3, '#E8C15A');
    drawCanvasSparkle(ctx, W - 28, H - 28, 16, 4.8, '#F5D376');
    drawCanvasSparkle(ctx, W - 56, H - 20, 6.5, 2, '#FFE8A3');
    // Tiny scattered gold constellations along side margins
    ctx.fillStyle = 'rgba(245, 211, 118, 0.72)';
    const dots: Array<[number, number, number]> = [
      [19, 130, 2],
      [22, 260, 1.8],
      [18, 390, 2.2],
      [W - 19, 160, 2.1],
      [W - 22, 310, 1.8],
      [W - 18, 430, 2.2],
    ];
    for (const [dx, dy, dr] of dots) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (options.frameStyle === 'pasko-gold') {
    // Double gilded inner filigree + mini Filipino capiz parol stars
    ctx.strokeStyle = 'rgba(212, 158, 50, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    drawMiniParolStar(ctx, 28, 28, 10, '#D49E32');
    drawMiniParolStar(ctx, W - 28, 28, 10, '#D49E32');
    drawMiniParolStar(ctx, 30, H - 30, 11, '#D49E32');
    drawMiniParolStar(ctx, W - 30, H - 30, 11, '#D49E32');
  } else if (options.frameStyle === 'holly') {
    // Festive snow-cream double trim + emerald holly leaves & berries
    ctx.strokeStyle = 'rgba(255, 246, 235, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    drawCornerHolly(ctx, 32, 30, 1);
    drawCornerHolly(ctx, W - 32, H - 32, -1);
  }

  // 4. Handwritten-style bottom chin caption
  const cleanCaption = (options.caption ?? '').trim();
  ctx.fillStyle = spec.textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (cleanCaption) {
    ctx.font = 'italic 500 28px Georgia, "Times New Roman", serif';
    const clipped = cleanCaption.length > 30 ? `${cleanCaption.slice(0, 29)}…` : cleanCaption;
    ctx.fillText(clipped, W / 2, padTop + photoH + 74, W - 108);
  } else {
    ctx.globalAlpha = 0.55;
    ctx.font = 'italic 400 22px Georgia, "Times New Roman", serif';
    const fallbackLabel =
      options.frameStyle === 'pasko-gold'
        ? 'Maligayang Pasko'
        : options.frameStyle === 'starry-night'
          ? 'Starry Holiday Memory'
          : options.frameStyle === 'holly'
            ? 'Merry Christmas'
            : 'Wrapped with love';
    ctx.fillText(fallbackLabel, W / 2, padTop + photoH + 74);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, options.maxAnisotropy ?? 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tactile 3D Polaroid Photo Keepsake that leans upright against the interior back wall
 * of the open Christmas gift box (just like a real instant photo tucked behind the gift!).
 */
export function createPolaroidPhotoMesh(isSoftwareGl = false): {
  group: THREE.Group;
  frontMat: THREE.MeshPhysicalMaterial;
  backingMat: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
} {
  const group = new THREE.Group();

  const cardW = 0.94;
  const cardH = 1.14;
  const cardDepth = 0.032;

  const backingMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2ea,
    roughness: 0.72,
    metalness: 0.02,
  });

  const frontMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.25,
  });

  // Slightly rounded solid instant-film body pivoted at bottom-center (y=0)
  const slab = new THREE.Mesh(createRoundedBoxGeometry(cardW, cardH, cardDepth, 0.014), backingMat);
  slab.position.y = cardH / 2;
  group.add(slab);

  // Crisp glossy photo print plane on the front face (offset slightly to prevent Z-fighting)
  const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW - 0.02, cardH - 0.02), frontMat);
  frontPlane.position.set(0, cardH / 2, cardDepth / 2 + 0.004);
  group.add(frontPlane);

  // Invisible hit proxy so clicking/tapping the 3D Polaroid opens the full-screen zoom modal
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(cardW + 0.14, cardH + 0.14, 0.26),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, cardH / 2, 0.02);
  hitProxy.userData.action = 'inspect-photo';
  group.add(hitProxy);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== hitProxy) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });

  return { group, frontMat, backingMat, hitProxy };
}

/**
 * Renders an archival ivory & brushed-brass inner-lid plaque texture for the 3D Wind-Up Holiday Music Box
 * showing "GIFT FOR YOU · MUSIC BOX", filigree corners, song title, and artist.
 */
export function createMusicBoxPlaqueTexture(options: {
  title: string;
  artist: string;
  maxAnisotropy?: number;
}): THREE.CanvasTexture {
  const W = 512;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm archival ivory silk-lined lid interior
  ctx.fillStyle = '#FCF7EE';
  ctx.fillRect(0, 0, W, H);

  const sheen = ctx.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  sheen.addColorStop(0.5, 'rgba(244, 228, 200, 0.16)');
  sheen.addColorStop(1, 'rgba(184, 132, 36, 0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Outer brass double filigree border
  ctx.strokeStyle = '#C99636';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = 'rgba(200, 35, 51, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Corner festive holly / star accents
  for (const [cx, cy] of [
    [34, 34],
    [W - 34, 34],
    [34, H - 34],
    [W - 34, H - 34],
  ]) {
    drawCanvasSparkle(ctx, cx, cy, 10, 3.5, '#D4A037');
  }

  // Tiny crimson ribbon star crest at top center
  ctx.fillStyle = '#C82333';
  ctx.beginPath();
  ctx.arc(W / 2, 62, 19, 0, Math.PI * 2);
  ctx.fill();
  drawCanvasSparkle(ctx, W / 2, 62, 12, 4.5, '#FFE08A');

  // Kicker
  ctx.fillStyle = '#9C7228';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('GIFT FOR YOU · MUSIC BOX', W / 2, 94);

  // Song title
  const cleanTitle = (options.title || 'Holiday Melody').trim();
  const cleanArtist = (options.artist || 'Gift For You').trim();
  ctx.fillStyle = '#2B1F1B';
  ctx.font = '700 32px Georgia, serif';
  const clippedTitle = cleanTitle.length > 20 ? `${cleanTitle.slice(0, 19)}…` : cleanTitle;
  ctx.fillText(clippedTitle, W / 2, 134, W - 84);

  // Artist name
  ctx.fillStyle = '#7A6458';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  const clippedArtist = cleanArtist.length > 26 ? `${cleanArtist.slice(0, 25)}…` : cleanArtist;
  ctx.fillText(clippedArtist, W / 2, 182, W - 84);

  // Decorative brass staff divider with tiny music note dots
  ctx.strokeStyle = '#D4A037';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(84, 240);
  ctx.lineTo(W - 84, 240);
  ctx.stroke();

  ctx.fillStyle = '#1F7A4C';
  ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('♪  WIND-UP KEEPSAKE  ♪', W / 2, 258);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, options.maxAnisotropy ?? 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Original 3D Miniature Wind-Up Holiday Music Box tucked inside the open gift box when a song is attached.
 * Crafted as a multi-part heirloom keepsake: crimson lacquered wood case with gold trim, plush ivory bed,
 * rotating brushed-brass melody pin cylinder, gleaming comb teeth, hinged open lid with engraved song plaque,
 * and a turning golden butterfly wind-up key on the right flank!
 */
export function createHolidayMusicBoxMesh(isSoftwareGl = false): {
  group: THREE.Group;
  plaqueMat: THREE.MeshStandardMaterial;
  brassCylinder: THREE.Group;
  windKey: THREE.Group;
  hitProxy: THREE.Mesh;
} {
  const group = new THREE.Group();

  const W = 0.72;
  const H = 0.34;
  const D = 0.54;

  const lacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0xb81f30,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    roughness: 0.22,
    metalness: 0.86,
  });
  const steelCombMat = new THREE.MeshStandardMaterial({
    color: 0xded9d0,
    roughness: 0.24,
    metalness: 0.82,
  });
  const velvetBedMat = new THREE.MeshStandardMaterial({
    color: 0xf7f0e3,
    roughness: 0.86,
    metalness: 0.02,
  });
  const plaqueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.04,
  });

  // 1. Main crimson lacquered wooden base (pivoted bottom-center y=0)
  const base = new THREE.Mesh(createRoundedBoxGeometry(W, H, D, 0.036), lacquerMat);
  base.position.y = H / 2;
  group.add(base);

  // 2. Sculpted brushed-brass bottom molding & upper rim band
  const baseTrim = new THREE.Mesh(createRoundedBoxGeometry(W + 0.03, 0.042, D + 0.03, 0.015), brassMat);
  baseTrim.position.y = 0.024;
  const rimTrim = new THREE.Mesh(createRoundedBoxGeometry(W + 0.022, 0.028, D + 0.022, 0.01), brassMat);
  rimTrim.position.y = H - 0.012;
  const frontClasp = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), brassMat);
  frontClasp.position.set(0, H * 0.64, D / 2 + 0.014);
  group.add(baseTrim, rimTrim, frontClasp);

  // 3. Recessed warm ivory velvet interior bed on top of the music box
  const bed = new THREE.Mesh(new THREE.BoxGeometry(W - 0.09, 0.024, D - 0.09), velvetBedMat);
  bed.position.y = H + 0.004;
  group.add(bed);

  // 4. Brass mounting posts + Rotating Brushed-Brass Pin Cylinder (rotates on X axis!)
  const postGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.13, 10);
  const leftPost = new THREE.Mesh(postGeo, brassMat);
  leftPost.position.set(-0.22, H + 0.065, -0.05);
  const rightPost = new THREE.Mesh(postGeo, brassMat);
  rightPost.position.set(0.22, H + 0.065, -0.05);
  group.add(leftPost, rightPost);

  const brassCylinder = new THREE.Group();
  brassCylinder.position.set(0, H + 0.095, -0.05);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.39, 20), brassMat);
  drum.rotation.z = Math.PI / 2;
  brassCylinder.add(drum);

  // Raised golden melody pins spiraled around the drum so rotation reads unmistakably!
  const pinGeo = new THREE.BoxGeometry(0.014, 0.018, 0.018);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfff0b3, roughness: 0.2, metalness: 0.9 });
  for (let i = 0; i < 18; i++) {
    const u = i / 18;
    const angle = u * Math.PI * 6;
    const px = -0.165 + u * 0.33;
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.set(px, Math.cos(angle) * 0.082, Math.sin(angle) * 0.082);
    brassCylinder.add(pin);
  }
  group.add(brassCylinder);

  // 5. Gleaming steel-and-brass tuned music comb teeth right in front of the cylinder
  const combPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.11), steelCombMat);
  combPlate.position.set(0, H + 0.04, 0.11);
  group.add(combPlate);
  const tineGeo = new THREE.BoxGeometry(0.018, 0.01, 0.09);
  for (let i = 0; i < 9; i++) {
    const tine = new THREE.Mesh(tineGeo, steelCombMat);
    tine.position.set(-0.16 + i * 0.04, H + 0.055, 0.065);
    group.add(tine);
  }

  // 6. Hinged Open Lacquer Lid tilted cleanly toward the camera with custom printed song plaque!
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, H + 0.008, -D / 2 + 0.02);
  lidGroup.rotation.x = -1.16; // Open ~66 degrees so plaque faces viewer clearly

  const lidPanel = new THREE.Mesh(createRoundedBoxGeometry(W, 0.048, D, 0.022), lacquerMat);
  lidPanel.position.set(0, 0.024, D / 2);
  const lidTrim = new THREE.Mesh(createRoundedBoxGeometry(W + 0.016, 0.018, D + 0.016, 0.008), brassMat);
  lidTrim.position.set(0, 0.008, D / 2);
  const plaquePlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, D - 0.1), plaqueMat);
  plaquePlane.rotation.x = Math.PI / 2;
  plaquePlane.position.set(0, -0.004, D / 2);
  lidGroup.add(lidPanel, lidTrim, plaquePlane);
  group.add(lidGroup);

  // 7. Turning Golden Butterfly Wind-Up Key projecting from the right side!
  const windKey = new THREE.Group();
  windKey.position.set(W / 2 + 0.01, H * 0.56, 0);

  const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 12), brassMat);
  keyShaft.rotation.z = Math.PI / 2;
  keyShaft.position.x = 0.06;
  const keyWingTop = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.017, 10, 18), brassMat);
  keyWingTop.position.set(0.145, 0.052, 0);
  const keyWingBot = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.017, 10, 18), brassMat);
  keyWingBot.position.set(0.145, -0.052, 0);
  const keyHub = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), brassMat);
  keyHub.position.set(0.13, 0, 0);
  windKey.add(keyShaft, keyWingTop, keyWingBot, keyHub);
  group.add(windKey);

  // Invisible hit proxy so tapping the 3D music box opens the music drawer
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.3, H + 0.52, D + 0.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0.04, H + 0.12, 0);
  hitProxy.userData.action = 'inspect-song';
  group.add(hitProxy);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== hitProxy) {
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;
    }
  });

  return { group, plaqueMat, brassCylinder, windKey, hitProxy };
}


