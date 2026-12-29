import * as THREE from 'three';

export type GraphicsQualityTier = 'high' | 'balanced' | 'performance';

export interface ClassroomBuildOptions {
  qualityTier?: GraphicsQualityTier;
  lowEndMobile?: boolean;
}

export interface InteractiveClassroomTargets {
  whiteboardSurfaceMesh: THREE.Mesh;
  leftWallChartsMesh?: THREE.Mesh;
  rightWallChartsMesh?: THREE.Mesh;
  globeMesh?: THREE.Mesh;
}

export interface ClassroomBuildResult {
  roomGroup: THREE.Group;
  boardGroup: THREE.Group;
  chairGroup: THREE.Group;
  whiteboardSurfaceMesh: THREE.Mesh;
  interactiveTargets: InteractiveClassroomTargets;
  updateSubjectTheme: (subject?: string) => void;
  disposables: Array<{ dispose: () => void }>;
}

// Unified blackboard + integrated GURUGYAN AI top branding strip
// Writing surface aspect 4.72 / 2.88 = 1.6389 matches whiteboardCanvas.ts (2048 x 1250 = 1.6384) 1:1
export const BOARD_SURFACE_WIDTH = 4.72;
export const BOARD_SURFACE_HEIGHT = 2.88;
export const INTEGRATED_BANNER_HEIGHT = 0.58;
export const BANNER_DIVIDER_HEIGHT = 0.036;
export const BOARD_FRAME_BORDER = 0.086;
export const UNIFIED_INNER_HEIGHT =
  INTEGRATED_BANNER_HEIGHT + BANNER_DIVIDER_HEIGHT + BOARD_SURFACE_HEIGHT;
export const UNIFIED_OUTER_WIDTH = BOARD_SURFACE_WIDTH + BOARD_FRAME_BORDER * 2;
export const UNIFIED_OUTER_HEIGHT = UNIFIED_INNER_HEIGHT + BOARD_FRAME_BORDER * 2;

/**
 * Large-format polished light warm grey porcelain tiled classroom floor
 */
function createTiledFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8c6c0';
  ctx.fillRect(0, 0, 1024, 1024);

  const tiles = 4;
  const tileSize = 1024 / tiles;

  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const x = c * tileSize;
      const y = r * tileSize;
      const shift = (((r * 7 + c * 13) % 9) - 4) * 1.4;
      const cr = Math.round(205 + shift);
      const cg = Math.round(203 + shift);
      const cb = Math.round(197 + shift);

      const grad = ctx.createLinearGradient(x, y, x + tileSize, y + tileSize);
      grad.addColorStop(0, `rgb(${cr + 4}, ${cg + 4}, ${cb + 4})`);
      grad.addColorStop(0.5, `rgb(${cr}, ${cg}, ${cb})`);
      grad.addColorStop(1, `rgb(${cr - 5}, ${cg - 5}, ${cb - 5})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);

      // Subtle architectural porcelain stone veining
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 254, 250, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 14, y + tileSize * (0.28 + ((r + c) % 3) * 0.16));
      ctx.bezierCurveTo(
        x + tileSize * 0.35,
        y + tileSize * 0.22,
        x + tileSize * 0.65,
        y + tileSize * 0.62,
        x + tileSize - 14,
        y + tileSize * 0.48
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // Crisp subtle warm-grey tile grout lines
  ctx.strokeStyle = 'rgba(132, 130, 124, 0.48)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const pos = i * tileSize;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(1024, pos);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 7);
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/**
 * Rich matte Deep Teal Green architectural wall texture (muted, refined — no bright turquoise)
 */
function createTealWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0a3d46');
  grad.addColorStop(0.5, '#083138');
  grad.addColorStop(1, '#052227');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 64; i++) {
    const x = (i * 137) % 512;
    const y = (i * 89) % 512;
    const r = 46 + (i % 44);
    const rg = ctx.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(
      0,
      i % 2 === 0 ? 'rgba(20, 96, 108, 0.04)' : 'rgba(210, 170, 86, 0.02)'
    );
    rg.addColorStop(1, 'rgba(5, 34, 39, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

/**
 * Warm Natural Oak Wood vertical ribbed/fluted decorative panel texture
 */
function createFlutedWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const slats = 16;
  const sw = 512 / slats;
  for (let i = 0; i < slats; i++) {
    const x = i * sw;
    const slatGrad = ctx.createLinearGradient(x, 0, x + sw, 0);
    slatGrad.addColorStop(0, '#3a2a1b');
    slatGrad.addColorStop(0.14, '#7a5a3a');
    slatGrad.addColorStop(0.45, '#b89166');
    slatGrad.addColorStop(0.76, '#9c774d');
    slatGrad.addColorStop(0.9, '#62472d');
    slatGrad.addColorStop(1, '#2f2115');
    ctx.fillStyle = slatGrad;
    ctx.fillRect(x, 0, sw, 512);

    // Subtle vertical natural oak wood grain streaks
    ctx.strokeStyle = 'rgba(245, 224, 192, 0.08)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + sw * 0.42, 0);
    ctx.lineTo(x + sw * 0.44, 512);
    ctx.stroke();
  }

  // Subtle warm top-to-bottom illumination falloff
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  vGrad.addColorStop(0, 'rgba(255, 224, 160, 0.18)');
  vGrad.addColorStop(0.35, 'rgba(245, 210, 148, 0.05)');
  vGrad.addColorStop(1, 'rgba(30, 20, 10, 0.22)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(18, 24, 28, 0.56)');
  grad.addColorStop(0.55, 'rgba(18, 24, 28, 0.22)');
  grad.addColorStop(1, 'rgba(18, 24, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Full-width integrated Royal Navy & Metallic Gold branding header strip
 * seated flush inside the top frame of the main blackboard (2048x256 ~= 8:1 aspect).
 *   [Graduation Cap + Open Book Emblem] | GURUGYAN AI / SMART BANO, SEEKHTE RAHO!
 */
function createGuruGyanBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Edge-to-edge Royal Navy Blue metallic background inside the unified gold frame
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#041022');
  bg.addColorStop(0.28, '#081d3a');
  bg.addColorStop(0.68, '#0b264b');
  bg.addColorStop(1, '#041022');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle top navy specular sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, 122);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, 122);

  // Subtle inner metallic gold hairline border hugging the navy strip
  const goldStroke = ctx.createLinearGradient(0, 0, W, 0);
  goldStroke.addColorStop(0, 'rgba(181, 131, 40, 0.35)');
  goldStroke.addColorStop(0.25, 'rgba(247, 216, 124, 0.65)');
  goldStroke.addColorStop(0.5, 'rgba(212, 160, 56, 0.85)');
  goldStroke.addColorStop(0.75, 'rgba(251, 228, 155, 0.65)');
  goldStroke.addColorStop(1, 'rgba(158, 111, 30, 0.35)');
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Left: Metallic Gold Graduation Cap + Open Book emblem (balanced horizontally inside 2048px wide strip)
  ctx.save();
  ctx.translate(458, 128);
  const emblemGold = ctx.createLinearGradient(-90, -70, 90, 70);
  emblemGold.addColorStop(0, '#fff0b3');
  emblemGold.addColorStop(0.42, '#eab949');
  emblemGold.addColorStop(0.85, '#b87e1e');
  emblemGold.addColorStop(1, '#f7d77b');

  ctx.shadowColor = 'rgba(245, 198, 92, 0.45)';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = emblemGold;
  ctx.fillStyle = emblemGold;
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Mortarboard diamond top
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.lineTo(84, -40);
  ctx.lineTo(0, -6);
  ctx.lineTo(-84, -40);
  ctx.closePath();
  ctx.fillStyle = 'rgba(234, 185, 73, 0.24)';
  ctx.fill();
  ctx.stroke();

  // Cap skull band
  ctx.beginPath();
  ctx.moveTo(-44, -22);
  ctx.lineTo(-44, 10);
  ctx.quadraticCurveTo(0, 28, 44, 10);
  ctx.lineTo(44, -22);
  ctx.stroke();

  // Tassel cord
  ctx.beginPath();
  ctx.moveTo(64, -32);
  ctx.lineTo(74, 24);
  ctx.stroke();
  ctx.fillStyle = emblemGold;
  ctx.beginPath();
  ctx.arc(74, 26, 7, 0, Math.PI * 2);
  ctx.fill();

  // Open Book underneath graduation cap
  ctx.lineWidth = 7;
  // Left book wing
  ctx.beginPath();
  ctx.moveTo(-2, 46);
  ctx.quadraticCurveTo(-48, 22, -98, 36);
  ctx.lineTo(-104, 72);
  ctx.quadraticCurveTo(-50, 56, -2, 80);
  ctx.closePath();
  ctx.fillStyle = 'rgba(247, 216, 124, 0.22)';
  ctx.fill();
  ctx.stroke();
  // Right book wing
  ctx.beginPath();
  ctx.moveTo(2, 46);
  ctx.quadraticCurveTo(48, 22, 98, 36);
  ctx.lineTo(104, 72);
  ctx.quadraticCurveTo(50, 56, 2, 80);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Book spine glow
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, 82);
  ctx.stroke();
  ctx.restore();

  // Vertical crisp gold divider between logo and brand wordmark
  const divGrad = ctx.createLinearGradient(0, 42, 0, 214);
  divGrad.addColorStop(0, 'rgba(218, 174, 86, 0.15)');
  divGrad.addColorStop(0.5, 'rgba(247, 216, 124, 0.92)');
  divGrad.addColorStop(1, 'rgba(218, 174, 86, 0.15)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(618, 42, 4, 172);

  // Right: 3D Metallic Gold "GURUGYAN" + Silver-White "AI"
  ctx.save();
  ctx.font = '800 italic 118px "Outfit", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const wordX = 676;
  const wordY = 104;
  const gText = 'GURUGYAN ';
  const gWidth = ctx.measureText(gText).width;

  // Extruded dark bronze shadow for true 3D metallic depth
  ctx.fillStyle = '#3d2405';
  ctx.fillText(gText, wordX + 4, wordY + 5);
  ctx.fillStyle = '#020812';
  ctx.fillText('AI', wordX + gWidth + 4, wordY + 5);

  // Metallic gold gradient fill on GURUGYAN
  const textGold = ctx.createLinearGradient(0, wordY - 54, 0, wordY + 50);
  textGold.addColorStop(0, '#fff7d4');
  textGold.addColorStop(0.32, '#f5cd6b');
  textGold.addColorStop(0.62, '#d49a2a');
  textGold.addColorStop(1, '#fbe092');
  ctx.shadowColor = 'rgba(245, 198, 92, 0.36)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = textGold;
  ctx.fillText(gText, wordX, wordY);

  // Crisp platinum-white metallic gradient fill on AI
  const aiSilver = ctx.createLinearGradient(0, wordY - 54, 0, wordY + 50);
  aiSilver.addColorStop(0, '#ffffff');
  aiSilver.addColorStop(0.55, '#dbeafe');
  aiSilver.addColorStop(1, '#94a3b8');
  ctx.shadowColor = 'rgba(224, 242, 254, 0.32)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = aiSilver;
  ctx.fillText('AI', wordX + gWidth, wordY);
  ctx.restore();

  // Golden tagline + sweeping metallic gold arc underline
  ctx.save();
  ctx.font = '700 italic 44px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5d276';
  ctx.shadowColor = 'rgba(218, 165, 58, 0.42)';
  ctx.shadowBlur = 10;
  ctx.fillText('SMART BANO, SEEKHTE RAHO!', 1132, 186);

  const swooshGrad = ctx.createLinearGradient(690, 214, 1620, 114);
  swooshGrad.addColorStop(0, 'rgba(212, 162, 76, 0.0)');
  swooshGrad.addColorStop(0.35, '#d9a438');
  swooshGrad.addColorStop(0.75, '#fbe295');
  swooshGrad.addColorStop(1, 'rgba(247, 216, 124, 0.95)');
  ctx.strokeStyle = swooshGrad;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(692, 212);
  ctx.quadraticCurveTo(1360, 224, 1626, 98);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/**
 * Helper: Creates a smooth rounded-rectangle outer metallic frame with a hollow center window
 */
function createRoundedBeveledFrameGeometry(
  innerW: number,
  innerH: number,
  borderThick: number,
  outerRadius: number,
  depth: number,
  bevelSize = 0.018
): THREE.ExtrudeGeometry {
  const outerW = innerW + borderThick * 2;
  const outerH = innerH + borderThick * 2;
  const hw = outerW / 2;
  const hh = outerH / 2;
  const r = Math.min(outerRadius, borderThick * 1.4);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const ihw = innerW / 2;
  const ihh = innerH / 2;
  const ir = Math.max(0.04, r * 0.65);
  const hole = new THREE.Path();
  hole.moveTo(-ihw + ir, -ihh);
  hole.lineTo(ihw - ir, -ihh);
  hole.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  hole.lineTo(ihw, ihh - ir);
  hole.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  hole.lineTo(-ihw + ir, ihh);
  hole.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  hole.lineTo(-ihw, -ihh + ir);
  hole.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

export function buildClassroomEnvironment(
  whiteboardTexture: THREE.CanvasTexture,
  maxAnisotropy: number,
  options: ClassroomBuildOptions = {}
): ClassroomBuildResult {
  const lowEndMobile = Boolean(options.lowEndMobile) || options.qualityTier === 'performance';
  const castSecondaryShadow = !lowEndMobile;
  const roomGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const floorTileTex = createTiledFloorTexture(maxAnisotropy);
  const tealWallTex = createTealWallTexture(maxAnisotropy);
  const flutedWoodTex = createFlutedWoodTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();
  const bannerTex = createGuruGyanBannerTexture(maxAnisotropy);

  disposables.push(floorTileTex, tealWallTex, flutedWoodTex, contactShadowTex, bannerTex);

  // === EXACT PALETTE: Deep Teal Green · Matte Midnight Navy · Metallic Gold · Warm Natural Oak · Warm Ivory · Light Warm Grey Tiles ===
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTileTex,
    roughness: 0.22,
    metalness: 0.08,
  });
  const tealWallMat = new THREE.MeshStandardMaterial({
    map: tealWallTex,
    roughness: 0.84,
    metalness: 0.03,
  });
  const flutedWoodMat = new THREE.MeshStandardMaterial({
    map: flutedWoodTex,
    roughness: 0.48,
    metalness: 0.06,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x45311e,
    roughness: 0.48,
    metalness: 0.05,
  });
  const warmWoodTrimMat = new THREE.MeshStandardMaterial({
    color: 0x9b754b,
    roughness: 0.46,
    metalness: 0.06,
  });
  const royalNavyMat = new THREE.MeshStandardMaterial({
    color: 0x06162b,
    roughness: 0.36,
    metalness: 0.42,
  });
  const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xdfb047,
    emissive: 0x5c3e08,
    emissiveIntensity: 0.14,
    roughness: 0.22,
    metalness: 0.9,
  });
  const goldLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xf6bc42,
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.1,
  });
  const ceilingPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    roughness: 0.92,
    metalness: 0.01,
  });
  const chairLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x4c4643,
    roughness: 0.56,
    metalness: 0.08,
  });
  const chairFrameMat = new THREE.MeshStandardMaterial({
    color: 0x26211f,
    roughness: 0.38,
    metalness: 0.65,
  });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  const downlightPuckMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });

  disposables.push(
    floorMat,
    tealWallMat,
    flutedWoodMat,
    darkWoodMat,
    warmWoodTrimMat,
    royalNavyMat,
    brushedGoldMat,
    goldLedMat,
    ceilingPlasterMat,
    chairLeatherMat,
    chairFrameMat,
    contactShadowMat,
    downlightPuckMat
  );

  // === 1. POLISHED LIGHT WARM GREY TILED FLOOR (NO RUG, NO CLUTTER) ===
  const floorGeo = new THREE.PlaneGeometry(24, 28);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 5.2);
  floor.receiveShadow = true;
  roomGroup.add(floor);
  disposables.push(floorGeo);

  // === 2. CLEAN UNCLUTTERED FRONT, SIDE & REAR ARCHITECTURAL WALLS ===
  // Deep Teal Green center wall (y = 0.72 .. 4.22) + Warm Natural Oak vertical fluted bands below & above
  const frontWallGeo = new THREE.BoxGeometry(16.5, 5.2, 0.24);
  const frontWall = new THREE.Mesh(frontWallGeo, tealWallMat);
  frontWall.position.set(0, 2.6, -2.28);
  frontWall.receiveShadow = true;
  roomGroup.add(frontWall);
  disposables.push(frontWallGeo);

  // Lower vertical fluted warm natural oak decorative wall band (y = 0 .. 0.72)
  const lowerWoodGeo = new THREE.BoxGeometry(16.2, 0.72, 0.08);
  const lowerWood = new THREE.Mesh(lowerWoodGeo, flutedWoodMat);
  lowerWood.position.set(0, 0.36, -2.13);
  lowerWood.receiveShadow = true;
  roomGroup.add(lowerWood);
  disposables.push(lowerWoodGeo);

  // Crisp Dark Oak cap rail above lower fluted wall
  const dadoCapGeo = new THREE.BoxGeometry(16.2, 0.055, 0.12);
  const dadoCap = new THREE.Mesh(dadoCapGeo, darkWoodMat);
  dadoCap.position.set(0, 0.735, -2.11);
  roomGroup.add(dadoCap);
  disposables.push(dadoCapGeo);

  // Warm Golden LED Toe-Kick floor strip along base of lower wood wall
  const toeKickGeo = new THREE.BoxGeometry(15.6, 0.042, 0.05);
  const toeKickStrip = new THREE.Mesh(toeKickGeo, goldLedMat);
  toeKickStrip.position.set(0, 0.021, -2.07);
  roomGroup.add(toeKickStrip);
  disposables.push(toeKickGeo);

  // Upper vertical fluted warm natural oak decorative wall band (y = 4.22 .. 4.92)
  const upperWoodGeo = new THREE.BoxGeometry(16.2, 0.7, 0.08);
  const upperWood = new THREE.Mesh(upperWoodGeo, flutedWoodMat);
  upperWood.position.set(0, 4.57, -2.13);
  roomGroup.add(upperWood);
  disposables.push(upperWoodGeo);

  const upperTrimGeo = new THREE.BoxGeometry(16.2, 0.052, 0.11);
  const upperTrim = new THREE.Mesh(upperTrimGeo, warmWoodTrimMat);
  upperTrim.position.set(0, 4.215, -2.11);
  roomGroup.add(upperTrim);
  disposables.push(upperTrimGeo);

  // Soft warm golden recessed grazing LED under the ceiling curve
  const upperLedGeo = new THREE.BoxGeometry(15.6, 0.035, 0.05);
  const upperLed = new THREE.Mesh(upperLedGeo, goldLedMat);
  upperLed.position.set(0, 4.86, -2.07);
  roomGroup.add(upperLed);
  disposables.push(upperLedGeo);

  // True 3D vertical natural oak relief ribs across upper & lower bands using InstancedMesh
  const ribGeoUpper = new THREE.BoxGeometry(0.055, 0.66, 0.045);
  const ribGeoLower = new THREE.BoxGeometry(0.055, 0.68, 0.045);
  const ribCount = 72;
  const upperRibs = new THREE.InstancedMesh(ribGeoUpper, warmWoodTrimMat, ribCount);
  const lowerRibs = new THREE.InstancedMesh(ribGeoLower, warmWoodTrimMat, ribCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const rx = -5.4 + i * 0.152;
    dummy.position.set(rx, 4.57, -2.08);
    dummy.updateMatrix();
    upperRibs.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, 0.37, -2.08);
    dummy.updateMatrix();
    lowerRibs.setMatrixAt(i, dummy.matrix);
  }
  upperRibs.instanceMatrix.needsUpdate = true;
  lowerRibs.instanceMatrix.needsUpdate = true;
  upperRibs.computeBoundingSphere();
  lowerRibs.computeBoundingSphere();
  roomGroup.add(upperRibs, lowerRibs);
  disposables.push(ribGeoUpper, ribGeoLower);

  // Clean architectural rear wall pushed back cleanly for tall portrait mobile camera clearance
  const rearWallGeo = new THREE.BoxGeometry(16.5, 5.2, 0.24);
  const rearWall = new THREE.Mesh(rearWallGeo, tealWallMat);
  rearWall.position.set(0, 2.6, 12.2);
  roomGroup.add(rearWall);
  disposables.push(rearWallGeo);

  // Clean deep teal side walls with matching oak bands — ZERO showcase stands, shelves, or racks!
  const sideWallGeo = new THREE.BoxGeometry(0.24, 5.2, 15.2);
  const sideLowerGeo = new THREE.BoxGeometry(0.08, 0.72, 14.8);
  const sideUpperGeo = new THREE.BoxGeometry(0.08, 0.7, 14.8);
  const sideLedGeo = new THREE.BoxGeometry(0.05, 0.04, 14.6);
  const pilasterGeo = new THREE.BoxGeometry(0.14, 3.48, 0.18);

  ([-1, 1] as const).forEach((side) => {
    const wallX = side * 5.65;
    const sWall = new THREE.Mesh(sideWallGeo, tealWallMat);
    sWall.position.set(wallX, 2.6, 5.0);
    sWall.receiveShadow = true;
    roomGroup.add(sWall);

    const sLower = new THREE.Mesh(sideLowerGeo, flutedWoodMat);
    sLower.position.set(wallX - side * 0.12, 0.36, 5.0);
    roomGroup.add(sLower);

    const sUpper = new THREE.Mesh(sideUpperGeo, flutedWoodMat);
    sUpper.position.set(wallX - side * 0.12, 4.57, 5.0);
    roomGroup.add(sUpper);

    const sLed = new THREE.Mesh(sideLedGeo, goldLedMat);
    sLed.position.set(wallX - side * 0.17, 0.02, 5.0);
    roomGroup.add(sLed);

    // Subtle dark-oak architectural pilasters spacing the deep teal walls cleanly
    [-1.4, 2.4, 6.2, 9.6].forEach((pz) => {
      const pil = new THREE.Mesh(pilasterGeo, darkWoodMat);
      pil.position.set(wallX - side * 0.14, 2.47, pz);
      roomGroup.add(pil);
    });
  });
  disposables.push(sideWallGeo, sideLowerGeo, sideUpperGeo, sideLedGeo, pilasterGeo);

  // === 3. ELEGANT WARM IVORY CIRCULAR CEILING WITH GOLDEN LED RING ===
  const ceilingGeo = new THREE.PlaneGeometry(24, 24);
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingPlasterMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 4.92, 4.8);
  roomGroup.add(ceiling);
  disposables.push(ceilingGeo);

  // Outer warm-gold circular coffer housing directly above the unified blackboard
  const coveOuterGeo = new THREE.TorusGeometry(2.12, 0.095, 18, 72);
  const coveOuter = new THREE.Mesh(coveOuterGeo, brushedGoldMat);
  coveOuter.rotation.x = Math.PI / 2;
  coveOuter.position.set(0, 4.78, -0.55);
  roomGroup.add(coveOuter);

  // Luminous warm golden LED circular ring inside the ceiling coffer
  const coveLedGeo = new THREE.TorusGeometry(1.98, 0.068, 18, 72);
  const coveLed = new THREE.Mesh(coveLedGeo, goldLedMat);
  coveLed.rotation.x = Math.PI / 2;
  coveLed.position.set(0, 4.74, -0.55);
  roomGroup.add(coveLed);
  disposables.push(coveOuterGeo, coveLedGeo);

  // Subtle recessed warm ceiling downlight pucks flanking the golden halo
  const bezelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.024, 20);
  const puckGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20);
  [
    [-2.55, -1.05],
    [2.55, -1.05],
    [-3.45, 0.85],
    [3.45, 0.85],
    [-2.6, 2.85],
    [2.6, 2.85],
  ].forEach(([lx, lz]) => {
    const bezel = new THREE.Mesh(bezelGeo, brushedGoldMat);
    bezel.position.set(lx, 4.88, lz);
    roomGroup.add(bezel);

    const puck = new THREE.Mesh(puckGeo, downlightPuckMat);
    puck.position.set(lx, 4.87, lz);
    roomGroup.add(puck);
  });
  disposables.push(bezelGeo, puckGeo);

  // === 4. UNIFIED GOLDEN-FRAMED BLACKBOARD WITH INTEGRATED "GURUGYAN AI" TOP HEADER STRIP ===
  // Single seamless frame: TOP edge of blackboard === TOP edge of GURUGYAN AI branding strip (zero gap!)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 2.38, -1.96);
  roomGroup.add(boardGroup);

  const boardW = BOARD_SURFACE_WIDTH;
  const boardH = BOARD_SURFACE_HEIGHT;
  const bannerH = INTEGRATED_BANNER_HEIGHT;
  const dividerH = BANNER_DIVIDER_HEIGHT;
  const unifiedInnerH = UNIFIED_INNER_HEIGHT;
  const frameBorder = BOARD_FRAME_BORDER;
  const outerRadius = 0.12;

  // Recessed dark navy backing behind the entire unified golden frame
  const backplateGeo = new THREE.BoxGeometry(boardW + 0.16, unifiedInnerH + 0.16, 0.05);
  const boardBackplate = new THREE.Mesh(backplateGeo, royalNavyMat);
  boardBackplate.position.set(0, 0, -0.01);
  boardBackplate.castShadow = castSecondaryShadow;
  boardBackplate.receiveShadow = true;
  boardGroup.add(boardBackplate);
  disposables.push(backplateGeo);

  // Subtle warm golden perimeter backlight halo hugging the unified frame
  const haloFrameGeo = createRoundedBeveledFrameGeometry(
    boardW + 0.08,
    unifiedInnerH + 0.08,
    0.052,
    outerRadius + 0.025,
    0.02,
    0.008
  );
  const haloFrameMesh = new THREE.Mesh(haloFrameGeo, goldLedMat);
  haloFrameMesh.position.set(0, 0, -0.006);
  boardGroup.add(haloFrameMesh);
  disposables.push(haloFrameGeo);

  // Single Unified Rounded Beveled Metallic Gold Outer Frame wrapping BOTH header strip & writing board
  const goldFrameGeo = createRoundedBeveledFrameGeometry(
    boardW,
    unifiedInnerH,
    frameBorder,
    outerRadius,
    0.075,
    0.02
  );
  const goldFrameMesh = new THREE.Mesh(goldFrameGeo, brushedGoldMat);
  goldFrameMesh.position.set(0, 0, 0.028);
  goldFrameMesh.castShadow = castSecondaryShadow;
  goldFrameMesh.receiveShadow = true;
  boardGroup.add(goldFrameMesh);
  disposables.push(goldFrameGeo);

  // Integrated GURUGYAN AI Branding Strip — flush left, right & top inside the unified frame
  const signFaceGeo = new THREE.PlaneGeometry(boardW + 0.02, bannerH + 0.02);
  const signFaceMat = new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false, fog: false });
  const signFace = new THREE.Mesh(signFaceGeo, signFaceMat);
  signFace.position.set(0, unifiedInnerH * 0.5 - bannerH * 0.5, 0.049);
  boardGroup.add(signFace);
  disposables.push(signFaceGeo, signFaceMat);

  // Crisp Metallic Gold Horizontal Divider Rail directly separating branding strip from writing surface
  const dividerGeo = new THREE.BoxGeometry(boardW + 0.06, dividerH, 0.052);
  const dividerBar = new THREE.Mesh(dividerGeo, brushedGoldMat);
  dividerBar.position.set(0, unifiedInnerH * 0.5 - bannerH - dividerH * 0.5, 0.046);
  boardGroup.add(dividerBar);
  disposables.push(dividerGeo);

  // Huge Deep Matte Midnight Navy / Black Interactive Writing Surface directly below the divider rail
  const boardSurfaceGeo = new THREE.PlaneGeometry(boardW + 0.02, boardH + 0.02);
  const boardSurfaceMat = new THREE.MeshBasicMaterial({
    map: whiteboardTexture,
    toneMapped: false,
    fog: false,
  });
  const whiteboardSurfaceMesh = new THREE.Mesh(boardSurfaceGeo, boardSurfaceMat);
  whiteboardSurfaceMesh.position.set(0, -unifiedInnerH * 0.5 + boardH * 0.5, 0.048);
  whiteboardSurfaceMesh.name = 'InteractiveWhiteboard';
  boardGroup.add(whiteboardSurfaceMesh);
  disposables.push(boardSurfaceGeo, boardSurfaceMat);

  // === 5. PROFESSIONAL HIGH-BACK TEACHER CHAIR (LOWER-LEFT CORNER OF BLACKBOARD) ===
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-1.36, 0, -0.58);
  chairGroup.rotation.y = 0.08;
  roomGroup.add(chairGroup);

  const chairShadowGeo = new THREE.PlaneGeometry(1.38, 1.38);
  const chairShadow = new THREE.Mesh(chairShadowGeo, contactShadowMat);
  chairShadow.rotation.x = -Math.PI / 2;
  chairShadow.position.set(0, 0.012, 0);
  chairGroup.add(chairShadow);

  const baseDiscGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.036, 24);
  const baseDisc = new THREE.Mesh(baseDiscGeo, chairFrameMat);
  baseDisc.position.set(0, 0.018, 0);
  chairGroup.add(baseDisc);

  const pistonGeo = new THREE.CylinderGeometry(0.038, 0.046, 0.44, 16);
  const piston = new THREE.Mesh(pistonGeo, chairFrameMat);
  piston.position.set(0, 0.24, 0);
  chairGroup.add(piston);

  const seatGeo = new THREE.BoxGeometry(0.66, 0.095, 0.58);
  const seatBase = new THREE.Mesh(seatGeo, chairLeatherMat);
  seatBase.position.set(0, 0.46, 0.03);
  seatBase.castShadow = castSecondaryShadow;
  chairGroup.add(seatBase);

  const backGeo = new THREE.BoxGeometry(0.7, 0.88, 0.1);
  const backrest = new THREE.Mesh(backGeo, chairLeatherMat);
  backrest.position.set(0, 0.96, -0.26);
  backrest.rotation.x = -0.06;
  backrest.castShadow = castSecondaryShadow;
  chairGroup.add(backrest);

  const headGeo = new THREE.BoxGeometry(0.54, 0.24, 0.11);
  const headrest = new THREE.Mesh(headGeo, chairLeatherMat);
  headrest.position.set(0, 1.46, -0.29);
  headrest.castShadow = castSecondaryShadow;
  chairGroup.add(headrest);

  const armGeo = new THREE.BoxGeometry(0.085, 0.048, 0.42);
  const armSupportGeo = new THREE.BoxGeometry(0.048, 0.24, 0.065);
  ([-1, 1] as const).forEach((side) => {
    const armrest = new THREE.Mesh(armGeo, chairLeatherMat);
    armrest.position.set(side * 0.36, 0.69, 0.04);
    chairGroup.add(armrest);

    const support = new THREE.Mesh(armSupportGeo, chairFrameMat);
    support.position.set(side * 0.36, 0.57, 0.04);
    chairGroup.add(support);
  });

  disposables.push(
    chairShadowGeo,
    baseDiscGeo,
    pistonGeo,
    seatGeo,
    backGeo,
    headGeo,
    armGeo,
    armSupportGeo
  );

  // Subtle ambient mood adjustment on ceiling gold ring / frame accent when switching subjects
  const updateSubjectTheme = (_subject?: string) => {
    goldLedMat.emissiveIntensity = 1.55;
  };

  return {
    roomGroup,
    boardGroup,
    chairGroup,
    whiteboardSurfaceMesh,
    interactiveTargets: {
      whiteboardSurfaceMesh,
    },
    updateSubjectTheme,
    disposables,
  };
}
