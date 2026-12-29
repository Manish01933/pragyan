import * as THREE from 'three';
import {
  CHAIR_ANCHOR,
  ProfessorAnimationController,
  type ProfessorControllerInput,
} from './professorAnimationController';

interface ArticulatedHandRefs {
  wrist: THREE.Group;
  fingers: THREE.Group[];
  thumb: THREE.Group;
  chalkStick?: THREE.Mesh;
}

interface EyeRefs {
  eyeball: THREE.Group;
  upperLid: THREE.Mesh;
  lowerLid: THREE.Mesh;
  brow: THREE.Mesh;
}

/**
 * Generates a high-resolution warm South Asian female skin texture with natural cheek blush,
 * soft under-eye warmth, delicate kohl-lined eye framing, and a subtle traditional bindi.
 */
function createIndianFemaleFaceSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Smooth radiant warm South Asian wheatish skin tone
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  baseGrad.addColorStop(0, '#d89f79');
  baseGrad.addColorStop(0.45, '#e0a984');
  baseGrad.addColorStop(0.75, '#d49a74');
  baseGrad.addColorStop(1, '#c88d67');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Soft forehead & nose-bridge luminosity (UV center X = 512 is front of face)
  const foreheadGlow = ctx.createRadialGradient(512, 345, 22, 512, 365, 185);
  foreheadGlow.addColorStop(0, 'rgba(255, 222, 194, 0.4)');
  foreheadGlow.addColorStop(1, 'rgba(255, 222, 194, 0)');
  ctx.fillStyle = foreheadGlow;
  ctx.fillRect(260, 190, 504, 320);

  // Soft healthy rose-peach cheek blush
  for (const cx of [430, 594]) {
    const cheek = ctx.createRadialGradient(cx, 548, 10, cx, 558, 92);
    cheek.addColorStop(0, 'rgba(226, 118, 108, 0.3)');
    cheek.addColorStop(0.65, 'rgba(226, 118, 108, 0.12)');
    cheek.addColorStop(1, 'rgba(226, 118, 108, 0)');
    ctx.fillStyle = cheek;
    ctx.beginPath();
    ctx.arc(cx, 558, 92, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle warm eyeshadow contour around upper eye sockets
  for (const ex of [456, 568]) {
    const eyeShadow = ctx.createRadialGradient(ex, 464, 6, ex, 468, 46);
    eyeShadow.addColorStop(0, 'rgba(136, 78, 62, 0.24)');
    eyeShadow.addColorStop(1, 'rgba(136, 78, 62, 0)');
    ctx.fillStyle = eyeShadow;
    ctx.beginPath();
    ctx.arc(ex, 468, 46, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle soft chin highlight
  const chinGlow = ctx.createRadialGradient(512, 742, 8, 512, 742, 64);
  chinGlow.addColorStop(0, 'rgba(252, 214, 186, 0.28)');
  chinGlow.addColorStop(1, 'rgba(252, 214, 186, 0)');
  ctx.fillStyle = chinGlow;
  ctx.beginPath();
  ctx.arc(512, 742, 64, 0, Math.PI * 2);
  ctx.fill();

  // Delicate small maroon-crimson Indian bindi centered cleanly between brows
  ctx.fillStyle = '#8b1628';
  ctx.beginPath();
  ctx.arc(512, 396, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 224, 178, 0.55)';
  ctx.beginPath();
  ctx.arc(509.5, 393.5, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Fine organic skin micro-grain so face looks lifelike and never plastic
  for (let i = 0; i < 1400; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 313) % 1024;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 234, 214, 0.04)' : 'rgba(140, 82, 56, 0.03)';
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates an expressive dark-brown Indian iris + white sclera eye texture with Pixar catchlights.
 */
function createRealisticEyeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#faf7f3';
  ctx.fillRect(0, 0, 512, 512);

  const scleraShade = ctx.createRadialGradient(256, 256, 60, 256, 256, 250);
  scleraShade.addColorStop(0, 'rgba(255,255,255,0)');
  scleraShade.addColorStop(0.75, 'rgba(224,210,202,0.16)');
  scleraShade.addColorStop(1, 'rgba(198,170,160,0.34)');
  ctx.fillStyle = scleraShade;
  ctx.fillRect(0, 0, 512, 512);

  // Dark limbal ring
  ctx.fillStyle = '#180f0a';
  ctx.beginPath();
  ctx.arc(256, 256, 82, 0, Math.PI * 2);
  ctx.fill();

  // Warm espresso-brown iris
  const irisGrad = ctx.createRadialGradient(256, 256, 18, 256, 256, 76);
  irisGrad.addColorStop(0, '#2a150b');
  irisGrad.addColorStop(0.42, '#62371d');
  irisGrad.addColorStop(0.78, '#3f2211');
  irisGrad.addColorStop(1, '#1a0e08');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(256, 256, 76, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  ctx.save();
  ctx.translate(256, 256);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(154, 96, 56, 0.36)' : 'rgba(35, 18, 10, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
    ctx.lineTo(Math.cos(a) * 70, Math.sin(a) * 70);
    ctx.stroke();
  }
  ctx.restore();

  // Deep pupil
  ctx.fillStyle = '#080608';
  ctx.beginPath();
  ctx.arc(256, 256, 35, 0, Math.PI * 2);
  ctx.fill();

  // Dual specular catchlights
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.arc(236, 234, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 248, 234, 0.7)';
  ctx.beginPath();
  ctx.arc(277, 273, 6.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an elegant woven deep-teal silk-cotton Indian formal kurta fabric with subtle gold weave.
 */
function createKurtaFabricTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, 512, 512);
  base.addColorStop(0, '#0f5c6e');
  base.addColorStop(0.5, '#136b7f');
  base.addColorStop(1, '#0c4d5d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Delicate silk slub weave
  for (let y = 0; y < 512; y += 5) {
    ctx.fillStyle = y % 10 === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(6, 36, 46, 0.08)';
    ctx.fillRect(0, y, 512, 1.5);
  }
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = 'rgba(218, 178, 102, 0.045)';
    ctx.fillRect(x, 0, 1.5, 512);
  }

  // Subtle woven diamond motifs
  ctx.strokeStyle = 'rgba(232, 194, 118, 0.14)';
  ctx.lineWidth = 1.4;
  for (let y = 32; y < 512; y += 64) {
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ivory-cream & zari-gold silk dupatta/stole fabric texture.
 */
function createDupattaFabricTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f6ebd8';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle silk shimmer threads
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = 'rgba(220, 182, 110, 0.12)';
    ctx.fillRect(0, y, 512, 1.5);
  }

  // Gold zari border stripes along left & right edges
  ctx.fillStyle = '#cfa047';
  ctx.fillRect(0, 0, 26, 512);
  ctx.fillRect(486, 0, 26, 512);
  ctx.fillStyle = '#0f5c6e';
  ctx.fillRect(30, 0, 8, 512);
  ctx.fillRect(474, 0, 8, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp small professor pocket name badge ("PROF. NOVA").
 */
function createNameBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c2c38';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#e0b354';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PROF. NOVA', 128, 38);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('GURUGYAN AI', 128, 69);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Realistic, Pixar-inspired 3D Indian Female Professor (Professor Nova, ~32–36 years old).
 * Seated cleanly and visibly on the classroom executive chair (with full body visible since
 * the front desk is removed), matching her warm female voice:
 * - Sculpted graceful feminine head & warm South Asian skin with subtle blush and bindi
 * - Expressive dark-brown 3D eyes with catchlights, upper eyelash arches, blinking eyelids & arched brows
 * - Articulated 3D jaw, rose-berry lips, smile curve & teeth synced in real time to speech amplitude
 * - Glossy dark layered hairstyle framing the face with a classic low chignon bun & gold hairpin
 * - Elegant teal formal Indian kurta with gold neckline trim, draped ivory-gold silk dupatta/stole,
 *   delicate gold stud earrings, pendant necklace, slim gold watch/bangle, ivory formal trousers & pumps
 */
export class HumanProfessorTeacher {
  public readonly group = new THREE.Group();

  private readonly controller = new ProfessorAnimationController();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Structural rig joints
  private readonly hipRoot = new THREE.Group();
  private readonly spinePivot = new THREE.Group();
  private readonly neckPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();

  // Face animation refs
  private readonly leftEye!: EyeRefs;
  private readonly rightEye!: EyeRefs;
  private readonly jawPivot = new THREE.Group();
  private readonly upperLipMesh!: THREE.Mesh;
  private readonly lowerLipMesh!: THREE.Mesh;
  private readonly mouthInteriorMesh!: THREE.Mesh;
  private readonly upperTeethMesh!: THREE.Mesh;
  private readonly leftSmileCorner!: THREE.Mesh;
  private readonly rightSmileCorner!: THREE.Mesh;

  // Arms & hands
  private readonly leftShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly leftHand: ArticulatedHandRefs;

  private readonly rightShoulder = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private readonly rightHand: ArticulatedHandRefs;

  // Legs (seated gracefully in executive chair <-> standing at blackboard)
  private readonly leftHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly rightKnee = new THREE.Group();

  // Blinking & micro-expression timers
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private isBlinking = false;
  private elapsed = 0;
  private responsiveScale = 1.0;

  constructor(maxAnisotropy: number, lowEndMobile = false) {
    this.group.name = 'HumanProfessorTeacher';
    this.group.position.set(CHAIR_ANCHOR.x, 0, CHAIR_ANCHOR.z);
    this.group.rotation.y = CHAIR_ANCHOR.yaw;

    const seg = lowEndMobile ? 18 : 30;

    // === PBR MATERIALS (Warm South Asian Female Skin, Glossy Hair, Formal Indian Attire) ===
    const faceSkinTex = createIndianFemaleFaceSkinTexture(maxAnisotropy);
    const eyeTex = createRealisticEyeTexture(maxAnisotropy);
    const kurtaTex = createKurtaFabricTexture(maxAnisotropy);
    const dupattaTex = createDupattaFabricTexture(maxAnisotropy);
    const badgeTex = createNameBadgeTexture();
    this.disposables.push(faceSkinTex, eyeTex, kurtaTex, dupattaTex, badgeTex);

    const faceSkinMat = new THREE.MeshPhysicalMaterial({
      map: faceSkinTex,
      roughness: 0.5,
      metalness: 0.0,
      sheen: 0.42,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xffe1c9),
    });

    const bodySkinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd99f79,
      roughness: 0.52,
      metalness: 0.0,
      sheen: 0.38,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xffe1c9),
    });

    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0xb64a58,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.35,
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0x161112,
      roughness: 0.46,
      metalness: 0.08,
      clearcoat: 0.34,
      clearcoatRoughness: 0.42,
    });

    const eyelashMat = new THREE.MeshStandardMaterial({
      color: 0x120d0e,
      roughness: 0.55,
      metalness: 0.04,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const mouthDarkMat = new THREE.MeshStandardMaterial({
      color: 0x42141a,
      roughness: 0.85,
      metalness: 0.0,
    });

    const teethMat = new THREE.MeshStandardMaterial({
      color: 0xfbf8f2,
      roughness: 0.24,
      metalness: 0.0,
    });

    const kurtaMat = new THREE.MeshPhysicalMaterial({
      map: kurtaTex,
      roughness: 0.62,
      metalness: 0.04,
      sheen: 0.55,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0x5eead4),
    });

    const kurtaTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd9aa4c,
      roughness: 0.32,
      metalness: 0.72,
    });

    const dupattaMat = new THREE.MeshPhysicalMaterial({
      map: dupattaTex,
      roughness: 0.52,
      metalness: 0.04,
      sheen: 0.68,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0xfef3c7),
    });

    const trousersMat = new THREE.MeshStandardMaterial({
      color: 0xeee4d2,
      roughness: 0.76,
      metalness: 0.02,
    });

    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x4a251c,
      roughness: 0.32,
      metalness: 0.14,
    });

    const goldMetalMat = new THREE.MeshStandardMaterial({
      color: 0xe3b857,
      roughness: 0.22,
      metalness: 0.9,
    });

    const chalkMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
      metalness: 0.0,
    });

    const badgeMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.35,
      metalness: 0.15,
    });

    this.disposables.push(
      faceSkinMat,
      bodySkinMat,
      lipMat,
      hairMat,
      eyelashMat,
      eyeMat,
      mouthDarkMat,
      teethMat,
      kurtaMat,
      kurtaTrimMat,
      dupattaMat,
      trousersMat,
      shoeMat,
      goldMetalMat,
      chalkMat,
      badgeMat
    );

    const addShadow = (m: THREE.Mesh) => {
      m.castShadow = !lowEndMobile;
      m.receiveShadow = true;
      return m;
    };

    // === 1. HIP & PELVIS ROOT (Seated cleanly on executive chair cushion) ===
    this.hipRoot.position.set(0, 0.55, 0.03);
    this.group.add(this.hipRoot);

    // Kurta lower hem / flared tunic drape over hips so seated silhouette looks seamless and natural
    const pelvisPoints = [
      new THREE.Vector2(0.175, -0.09),
      new THREE.Vector2(0.168, 0.0),
      new THREE.Vector2(0.152, 0.075),
      new THREE.Vector2(0.132, 0.11),
    ];
    const pelvisGeo = new THREE.LatheGeometry(pelvisPoints, seg);
    pelvisGeo.scale(1.16, 1.0, 0.86);
    this.disposables.push(pelvisGeo);
    const pelvisMesh = addShadow(new THREE.Mesh(pelvisGeo, kurtaMat));
    this.hipRoot.add(pelvisMesh);

    // Subtle gold trim along waist/hem border
    const waistTrimGeo = new THREE.TorusGeometry(0.156, 0.006, 8, seg);
    waistTrimGeo.rotateX(Math.PI / 2);
    waistTrimGeo.scale(1.14, 1.0, 0.84);
    this.disposables.push(waistTrimGeo);
    const waistTrim = new THREE.Mesh(waistTrimGeo, kurtaTrimMat);
    waistTrim.position.y = -0.075;
    this.hipRoot.add(waistTrim);

    // === 2. FEMININE TORSO (ELEGANT TEAL INDIAN KURTA + DRAPED IVORY-GOLD SILK DUPATTA) ===
    this.spinePivot.position.set(0, 0.08, 0);
    this.hipRoot.add(this.spinePivot);

    // Graceful sculpted feminine torso silhouette via LatheGeometry (tapered waist -> contoured bust -> slender shoulders -> collarbone)
    const torsoPoints = [
      new THREE.Vector2(0.136, 0.0),
      new THREE.Vector2(0.128, 0.08),
      new THREE.Vector2(0.152, 0.19),
      new THREE.Vector2(0.172, 0.29),
      new THREE.Vector2(0.166, 0.39),
      new THREE.Vector2(0.12, 0.455),
      new THREE.Vector2(0.068, 0.485),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, seg);
    torsoGeo.scale(1.1, 1.0, 0.72);
    this.disposables.push(torsoGeo);
    const torsoMesh = addShadow(new THREE.Mesh(torsoGeo, kurtaMat));
    this.spinePivot.add(torsoMesh);

    // Soft rounded shoulder caps
    const shoulderCapGeo = new THREE.SphereGeometry(0.07, seg, 16);
    shoulderCapGeo.scale(1.04, 0.92, 0.86);
    this.disposables.push(shoulderCapGeo);
    for (const side of [-1, 1]) {
      const cap = addShadow(new THREE.Mesh(shoulderCapGeo, kurtaMat));
      cap.position.set(side * 0.182, 0.398, 0.0);
      this.spinePivot.add(cap);
    }

    // Elegant embroidered gold mandarin/keyhole neckline collar & front border
    const collarRingGeo = new THREE.TorusGeometry(0.074, 0.011, 10, seg);
    collarRingGeo.rotateX(Math.PI / 2);
    collarRingGeo.scale(1.06, 1.0, 0.92);
    const frontEmbroideryGeo = new THREE.BoxGeometry(0.042, 0.24, 0.008);
    const necklineSkinGeo = new THREE.CylinderGeometry(0.056, 0.068, 0.055, seg);
    this.disposables.push(collarRingGeo, frontEmbroideryGeo, necklineSkinGeo);

    const collarRing = new THREE.Mesh(collarRingGeo, kurtaTrimMat);
    collarRing.position.set(0, 0.468, 0.01);
    const frontEmbroidery = new THREE.Mesh(frontEmbroideryGeo, kurtaTrimMat);
    frontEmbroidery.position.set(0, 0.34, 0.124);
    frontEmbroidery.rotation.x = -0.06;
    const collarboneSkin = new THREE.Mesh(necklineSkinGeo, bodySkinMat);
    collarboneSkin.position.set(0, 0.478, 0.004);
    this.spinePivot.add(collarRing, frontEmbroidery, collarboneSkin);

    // Delicate gold chain & small teardrop pendant
    const chainGeo = new THREE.TorusGeometry(0.064, 0.0032, 8, 28);
    chainGeo.rotateX(Math.PI * 0.43);
    const pendantGeo = new THREE.OctahedronGeometry(0.011, 1);
    pendantGeo.scale(0.8, 1.25, 0.45);
    this.disposables.push(chainGeo, pendantGeo);
    const chain = new THREE.Mesh(chainGeo, goldMetalMat);
    chain.position.set(0, 0.455, 0.025);
    const pendant = new THREE.Mesh(pendantGeo, goldMetalMat);
    pendant.position.set(0, 0.41, 0.095);
    this.spinePivot.add(chain, pendant);

    // Softly Draped Ivory-Gold Silk Dupatta / Stole across left shoulder (side = -1)
    const dupattaShoulderGeo = new THREE.BoxGeometry(0.11, 0.024, 0.23);
    const dupattaFrontGeo = new THREE.BoxGeometry(0.105, 0.45, 0.018);
    const dupattaBackGeo = new THREE.BoxGeometry(0.105, 0.42, 0.018);
    const dupattaCrossGeo = new THREE.BoxGeometry(0.095, 0.34, 0.016);
    this.disposables.push(dupattaShoulderGeo, dupattaFrontGeo, dupattaBackGeo, dupattaCrossGeo);

    const dupattaShoulder = addShadow(new THREE.Mesh(dupattaShoulderGeo, dupattaMat));
    dupattaShoulder.position.set(-0.125, 0.448, 0.0);
    dupattaShoulder.rotation.z = 0.22;

    const dupattaFront = addShadow(new THREE.Mesh(dupattaFrontGeo, dupattaMat));
    dupattaFront.position.set(-0.122, 0.225, 0.118);
    dupattaFront.rotation.y = -0.22;
    dupattaFront.rotation.x = -0.05;

    const dupattaBack = addShadow(new THREE.Mesh(dupattaBackGeo, dupattaMat));
    dupattaBack.position.set(-0.12, 0.23, -0.115);
    dupattaBack.rotation.y = 0.2;

    // Gentle diagonal silk drape crossing softly across front waist
    const dupattaCross = new THREE.Mesh(dupattaCrossGeo, dupattaMat);
    dupattaCross.position.set(-0.02, 0.16, 0.124);
    dupattaCross.rotation.z = 0.62;
    dupattaCross.rotation.y = -0.08;
    this.spinePivot.add(dupattaShoulder, dupattaFront, dupattaBack, dupattaCross);

    // Crisp Professor Nova name badge on right lapel/chest
    const badgeGeo = new THREE.BoxGeometry(0.072, 0.026, 0.006);
    this.disposables.push(badgeGeo);
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0.106, 0.342, 0.124);
    badge.rotation.y = 0.28;
    this.spinePivot.add(badge);

    // === 3. SLENDER NECK & SCULPTED INDIAN FEMALE PROFESSOR HEAD ===
    this.neckPivot.position.set(0, 0.485, 0.0);
    this.spinePivot.add(this.neckPivot);

    const neckGeo = new THREE.CylinderGeometry(0.046, 0.056, 0.12, seg);
    this.disposables.push(neckGeo);
    const neckMesh = addShadow(new THREE.Mesh(neckGeo, bodySkinMat));
    neckMesh.position.y = 0.048;
    this.neckPivot.add(neckMesh);

    this.headGroup.position.set(0, 0.188, 0.012);
    this.neckPivot.add(this.headGroup);

    // Graceful oval feminine head contour via LatheGeometry (softer tapered chin & smooth cheeks)
    const headPoints = [
      new THREE.Vector2(0.001, -0.136),
      new THREE.Vector2(0.036, -0.13),  // Soft delicate chin
      new THREE.Vector2(0.074, -0.092), // Graceful jawline
      new THREE.Vector2(0.1, -0.026),   // Soft warm cheeks
      new THREE.Vector2(0.107, 0.036),  // Eye level
      new THREE.Vector2(0.108, 0.09),   // Smooth forehead / temples
      new THREE.Vector2(0.09, 0.136),   // Upper crown
      new THREE.Vector2(0.045, 0.16),
      new THREE.Vector2(0.001, 0.168),
    ];
    const headGeo = new THREE.LatheGeometry(headPoints, seg + 8);
    headGeo.scale(0.92, 1.0, 1.03);
    headGeo.rotateY(-Math.PI / 2);
    this.disposables.push(headGeo);
    const headMesh = addShadow(new THREE.Mesh(headGeo, faceSkinMat));
    this.headGroup.add(headMesh);

    // Delicate sculpted nose
    const noseBridgeGeo = new THREE.CylinderGeometry(0.0085, 0.013, 0.054, 12);
    const noseTipGeo = new THREE.SphereGeometry(0.0135, 14, 12);
    noseTipGeo.scale(1.06, 0.85, 1.0);
    const nostrilGeo = new THREE.SphereGeometry(0.0075, 10, 8);
    this.disposables.push(noseBridgeGeo, noseTipGeo, nostrilGeo);

    const noseGroup = new THREE.Group();
    noseGroup.position.set(0, -0.004, 0.111);
    const noseBridge = new THREE.Mesh(noseBridgeGeo, bodySkinMat);
    noseBridge.position.set(0, 0.014, -0.004);
    noseBridge.rotation.x = -0.22;
    const noseTip = new THREE.Mesh(noseTipGeo, bodySkinMat);
    noseTip.position.set(0, -0.013, 0.008);
    const leftNostril = new THREE.Mesh(nostrilGeo, bodySkinMat);
    leftNostril.position.set(-0.0095, -0.017, 0.001);
    const rightNostril = new THREE.Mesh(nostrilGeo, bodySkinMat);
    rightNostril.position.set(0.0095, -0.017, 0.001);
    noseGroup.add(noseBridge, noseTip, leftNostril, rightNostril);
    this.headGroup.add(noseGroup);

    // Sculpted Ears + Delicate Gold Stud/Jhumka-inspired Earrings
    const earGeo = new THREE.SphereGeometry(0.022, 12, 12);
    earGeo.scale(0.42, 1.18, 0.68);
    const earringStudGeo = new THREE.SphereGeometry(0.0072, 10, 10);
    const earringDropGeo = new THREE.ConeGeometry(0.0082, 0.014, 10);
    this.disposables.push(earGeo, earringStudGeo, earringDropGeo);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, bodySkinMat);
      ear.position.set(side * 0.098, 0.002, -0.006);
      ear.rotation.z = side * -0.14;
      ear.rotation.y = side * 0.22;
      this.headGroup.add(ear);

      const stud = new THREE.Mesh(earringStudGeo, goldMetalMat);
      stud.position.set(side * 0.101, -0.022, 0.002);
      const drop = new THREE.Mesh(earringDropGeo, goldMetalMat);
      drop.position.set(side * 0.101, -0.036, 0.002);
      this.headGroup.add(stud, drop);
    }

    // === EXPRESSIVE 3D EYES, UPPER EYELASHES, BLINKING EYELIDS & ARCHED BROWS ===
    const eyeballGeo = new THREE.SphereGeometry(0.0215, 18, 16);
    const eyelidGeo = new THREE.SphereGeometry(0.0232, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const lashArcGeo = new THREE.TorusGeometry(0.0225, 0.0026, 8, 16, Math.PI * 0.62);
    const browGeo = new THREE.CapsuleGeometry(0.0038, 0.031, 6, 10);
    browGeo.rotateZ(Math.PI / 2);
    this.disposables.push(eyeballGeo, eyelidGeo, lashArcGeo, browGeo);

    const buildEye = (side: -1 | 1): EyeRefs => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.038, 0.021, 0.091);
      this.headGroup.add(eyeSocket);

      const eyeball = new THREE.Group();
      const sphere = new THREE.Mesh(eyeballGeo, eyeMat);
      sphere.rotation.y = -Math.PI / 2;
      eyeball.add(sphere);
      eyeSocket.add(eyeball);

      const upperLid = new THREE.Mesh(eyelidGeo, bodySkinMat);
      upperLid.rotation.x = -0.62;
      eyeSocket.add(upperLid);

      // Subtle kohl / upper eyelash curve attached to upper lid so lashes blink naturally!
      const lash = new THREE.Mesh(lashArcGeo, eyelashMat);
      lash.position.set(0, -0.001, 0.005);
      lash.rotation.z = Math.PI * 0.19;
      lash.rotation.x = 0.25;
      upperLid.add(lash);

      const lowerLid = new THREE.Mesh(eyelidGeo, bodySkinMat);
      lowerLid.rotation.z = Math.PI;
      lowerLid.rotation.x = 0.75;
      eyeSocket.add(lowerLid);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(side * 0.04, 0.056, 0.102);
      brow.rotation.z = side * -0.14;
      brow.rotation.y = side * 0.2;
      this.headGroup.add(brow);

      return { eyeball, upperLid, lowerLid, brow };
    };

    this.leftEye = buildEye(-1);
    this.rightEye = buildEye(1);

    // === ARTICULATED 3D FEMININE LIPS, TEETH & JAW (REAL-TIME LIP-SYNC) ===
    const upperLipGeo = new THREE.CapsuleGeometry(0.0058, 0.032, 8, 12);
    upperLipGeo.rotateZ(Math.PI / 2);
    const lowerLipGeo = new THREE.CapsuleGeometry(0.0068, 0.028, 8, 12);
    lowerLipGeo.rotateZ(Math.PI / 2);
    const mouthInteriorGeo = new THREE.SphereGeometry(0.021, 12, 10);
    mouthInteriorGeo.scale(1.12, 0.54, 0.44);
    const teethGeo = new THREE.BoxGeometry(0.032, 0.0075, 0.008);
    const cornerGeo = new THREE.SphereGeometry(0.0052, 8, 8);
    this.disposables.push(upperLipGeo, lowerLipGeo, mouthInteriorGeo, teethGeo, cornerGeo);

    this.upperLipMesh = new THREE.Mesh(upperLipGeo, lipMat);
    this.upperLipMesh.position.set(0, -0.048, 0.103);
    this.headGroup.add(this.upperLipMesh);

    this.mouthInteriorMesh = new THREE.Mesh(mouthInteriorGeo, mouthDarkMat);
    this.mouthInteriorMesh.position.set(0, -0.057, 0.094);
    this.mouthInteriorMesh.scale.set(0.94, 0.12, 0.5);
    this.headGroup.add(this.mouthInteriorMesh);

    this.upperTeethMesh = new THREE.Mesh(teethGeo, teethMat);
    this.upperTeethMesh.position.set(0, -0.052, 0.098);
    this.upperTeethMesh.visible = false;
    this.headGroup.add(this.upperTeethMesh);

    // Articulated Jaw / Lower Lip Pivot
    this.jawPivot.position.set(0, -0.054, 0.056);
    this.headGroup.add(this.jawPivot);

    this.lowerLipMesh = new THREE.Mesh(lowerLipGeo, lipMat);
    this.lowerLipMesh.position.set(0, -0.006, 0.046);
    this.jawPivot.add(this.lowerLipMesh);

    this.leftSmileCorner = new THREE.Mesh(cornerGeo, lipMat);
    this.leftSmileCorner.position.set(-0.023, -0.05, 0.097);
    this.rightSmileCorner = new THREE.Mesh(cornerGeo, lipMat);
    this.rightSmileCorner.position.set(0.023, -0.05, 0.097);
    this.headGroup.add(this.leftSmileCorner, this.rightSmileCorner);

    // === GLOSSY LONG SCULPTED INDIAN FEMALE HAIRSTYLE (PARTED WAVES + CLASSIC LOW BUN) ===
    const hairGroup = new THREE.Group();
    this.headGroup.add(hairGroup);

    // Smooth glossy top cranium hair dome
    const hairCapGeo = new THREE.SphereGeometry(0.118, seg, 18, 0, Math.PI * 2, 0, Math.PI * 0.58);
    hairCapGeo.scale(0.98, 1.06, 1.08);
    this.disposables.push(hairCapGeo);
    const hairCap = addShadow(new THREE.Mesh(hairCapGeo, hairMat));
    hairCap.position.set(0, 0.044, -0.014);
    hairCap.rotation.x = -0.2;
    hairGroup.add(hairCap);

    // Full sculpted back hair flowing cleanly down to nape
    const backHairGeo = new THREE.SphereGeometry(0.114, 22, 16);
    backHairGeo.scale(0.98, 1.18, 0.86);
    this.disposables.push(backHairGeo);
    const backHair = addShadow(new THREE.Mesh(backHairGeo, hairMat));
    backHair.position.set(0, -0.01, -0.044);
    hairGroup.add(backHair);

    // Elegant side-parted sweeping bangs framing forehead gracefully
    const rightBangGeo = new THREE.SphereGeometry(0.068, 18, 14);
    rightBangGeo.scale(1.42, 0.62, 0.85);
    const leftBangGeo = new THREE.SphereGeometry(0.056, 16, 12);
    leftBangGeo.scale(1.22, 0.64, 0.86);
    this.disposables.push(rightBangGeo, leftBangGeo);

    const rightBang = addShadow(new THREE.Mesh(rightBangGeo, hairMat));
    rightBang.position.set(0.028, 0.124, 0.054);
    rightBang.rotation.z = -0.28;
    rightBang.rotation.y = 0.18;
    hairGroup.add(rightBang);

    const leftBang = addShadow(new THREE.Mesh(leftBangGeo, hairMat));
    leftBang.position.set(-0.056, 0.112, 0.044);
    leftBang.rotation.z = 0.34;
    leftBang.rotation.y = -0.2;
    hairGroup.add(leftBang);

    // Soft layered hair tresses framing both sides of face & resting over shoulders
    const sideTressGeo = new THREE.CapsuleGeometry(0.036, 0.15, 10, 14);
    sideTressGeo.scale(0.82, 1.0, 1.15);
    const shoulderWaveGeo = new THREE.CapsuleGeometry(0.032, 0.11, 8, 12);
    this.disposables.push(sideTressGeo, shoulderWaveGeo);

    for (const side of [-1, 1]) {
      const tress = addShadow(new THREE.Mesh(sideTressGeo, hairMat));
      tress.position.set(side * 0.098, -0.015, -0.012);
      tress.rotation.z = side * 0.12;
      tress.rotation.x = 0.08;
      hairGroup.add(tress);

      const lowerWave = addShadow(new THREE.Mesh(shoulderWaveGeo, hairMat));
      lowerWave.position.set(side * 0.095, -0.145, -0.02);
      lowerWave.rotation.z = side * -0.16;
      lowerWave.rotation.x = 0.18;
      hairGroup.add(lowerWave);
    }

    // Classic dignified low professor chignon bun at back of head with gold hair clip
    const bunGeo = new THREE.SphereGeometry(0.068, 18, 14);
    bunGeo.scale(1.06, 0.94, 0.86);
    const hairPinGeo = new THREE.TorusGeometry(0.066, 0.0055, 8, 22);
    this.disposables.push(bunGeo, hairPinGeo);

    const bun = addShadow(new THREE.Mesh(bunGeo, hairMat));
    bun.position.set(0, -0.052, -0.132);
    const hairPin = new THREE.Mesh(hairPinGeo, goldMetalMat);
    hairPin.position.set(0, -0.052, -0.106);
    hairGroup.add(bun, hairPin);

    // === 4. GRACEFUL ARTICULATED ARMS, 3/4 KURTA SLEEVES, GOLD WATCH/BANGLE & 5-FINGER HANDS ===
    const upperArmGeo = new THREE.CylinderGeometry(0.044, 0.038, 0.255, seg);
    const elbowJointGeo = new THREE.SphereGeometry(0.038, 14, 12);
    const sleeveForearmGeo = new THREE.CylinderGeometry(0.037, 0.032, 0.13, seg);
    const sleeveBorderGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.018, seg);
    const bareForearmGeo = new THREE.CylinderGeometry(0.03, 0.025, 0.115, seg);
    const palmGeo = new THREE.BoxGeometry(0.054, 0.062, 0.022);
    const fingerGeo = new THREE.CapsuleGeometry(0.0058, 0.04, 5, 8);
    const thumbGeo = new THREE.CapsuleGeometry(0.0066, 0.028, 5, 8);
    const bangleGeo = new THREE.TorusGeometry(0.029, 0.0042, 8, 20);
    bangleGeo.rotateX(Math.PI / 2);
    const watchDialGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.006, 14);
    const chalkGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.072, 10);
    this.disposables.push(
      upperArmGeo,
      elbowJointGeo,
      sleeveForearmGeo,
      sleeveBorderGeo,
      bareForearmGeo,
      palmGeo,
      fingerGeo,
      thumbGeo,
      bangleGeo,
      watchDialGeo,
      chalkGeo
    );

    const buildArm = (
      side: -1 | 1,
      shoulderGroup: THREE.Group,
      elbowGroup: THREE.Group
    ): ArticulatedHandRefs => {
      shoulderGroup.position.set(side * 0.2, 0.395, 0.0);
      this.spinePivot.add(shoulderGroup);

      const upperArm = addShadow(new THREE.Mesh(upperArmGeo, kurtaMat));
      upperArm.position.y = -0.136;
      shoulderGroup.add(upperArm);

      const elbowCap = new THREE.Mesh(elbowJointGeo, kurtaMat);
      elbowCap.position.y = -0.268;
      shoulderGroup.add(elbowCap);

      elbowGroup.position.set(0, -0.268, 0);
      shoulderGroup.add(elbowGroup);

      // 3/4 tailored kurta sleeve with gold zari border + slender skin-toned lower forearm
      const sleeveForearm = addShadow(new THREE.Mesh(sleeveForearmGeo, kurtaMat));
      sleeveForearm.position.y = -0.068;
      elbowGroup.add(sleeveForearm);

      const sleeveBorder = new THREE.Mesh(sleeveBorderGeo, kurtaTrimMat);
      sleeveBorder.position.y = -0.135;
      elbowGroup.add(sleeveBorder);

      const lowerForearm = addShadow(new THREE.Mesh(bareForearmGeo, bodySkinMat));
      lowerForearm.position.y = -0.196;
      elbowGroup.add(lowerForearm);

      // Slim gold wristwatch on left wrist, delicate gold bangles on right wrist
      if (side === -1) {
        const watchStrap = new THREE.Mesh(bangleGeo, goldMetalMat);
        watchStrap.position.y = -0.236;
        const watchDial = new THREE.Mesh(watchDialGeo, goldMetalMat);
        watchDial.rotation.x = Math.PI / 2;
        watchDial.position.set(0, -0.236, 0.028);
        elbowGroup.add(watchStrap, watchDial);
      } else {
        const b1 = new THREE.Mesh(bangleGeo, goldMetalMat);
        b1.position.y = -0.228;
        const b2 = new THREE.Mesh(bangleGeo, goldMetalMat);
        b2.position.y = -0.241;
        elbowGroup.add(b1, b2);
      }

      // Graceful 5-Finger Skin-Toned Hand
      const wrist = new THREE.Group();
      wrist.position.set(0, -0.256, 0);
      elbowGroup.add(wrist);

      const palm = addShadow(new THREE.Mesh(palmGeo, bodySkinMat));
      palm.position.y = -0.032;
      wrist.add(palm);

      const fingers: THREE.Group[] = [];
      for (let i = 0; i < 4; i++) {
        const fPivot = new THREE.Group();
        const fx = -0.019 + i * 0.0128;
        fPivot.position.set(fx, -0.062, 0.002);
        const fMesh = new THREE.Mesh(fingerGeo, bodySkinMat);
        fMesh.position.y = -0.022;
        fPivot.add(fMesh);
        wrist.add(fPivot);
        fingers.push(fPivot);
      }

      const thumb = new THREE.Group();
      thumb.position.set(side * -0.028, -0.026, 0.012);
      thumb.rotation.z = side * 0.55;
      const thumbMesh = new THREE.Mesh(thumbGeo, bodySkinMat);
      thumbMesh.position.y = -0.018;
      thumb.add(thumbMesh);
      wrist.add(thumb);

      let chalkStick: THREE.Mesh | undefined;
      if (side === 1) {
        chalkStick = new THREE.Mesh(chalkGeo, chalkMat);
        chalkStick.position.set(0.01, -0.078, 0.034);
        chalkStick.rotation.x = Math.PI * 0.42;
        chalkStick.visible = false;
        wrist.add(chalkStick);
      }

      return { wrist, fingers, thumb, chalkStick };
    };

    this.leftHand = buildArm(-1, this.leftShoulder, this.leftElbow);
    this.rightHand = buildArm(1, this.rightShoulder, this.rightElbow);

    // === 5. TAILORED IVORY FORMAL TROUSERS, ANKLES & GRACEFUL LOW-HEEL PUMPS (FULLY VISIBLE) ===
    const thighGeo = new THREE.CylinderGeometry(0.072, 0.056, 0.37, seg);
    const kneeGeo = new THREE.SphereGeometry(0.055, 14, 12);
    const shinGeo = new THREE.CylinderGeometry(0.052, 0.038, 0.35, seg);
    const ankleGeo = new THREE.CylinderGeometry(0.032, 0.03, 0.045, 14);
    const shoeBodyGeo = new THREE.SphereGeometry(0.044, 14, 12);
    shoeBodyGeo.scale(0.92, 0.52, 2.05);
    const heelGeo = new THREE.CylinderGeometry(0.012, 0.009, 0.034, 10);
    this.disposables.push(thighGeo, kneeGeo, shinGeo, ankleGeo, shoeBodyGeo, heelGeo);

    const buildLeg = (side: -1 | 1, hipGroup: THREE.Group, kneeGroup: THREE.Group) => {
      hipGroup.position.set(side * 0.088, -0.05, 0.0);
      this.hipRoot.add(hipGroup);

      const thigh = addShadow(new THREE.Mesh(thighGeo, trousersMat));
      thigh.position.y = -0.185;
      hipGroup.add(thigh);

      const kneeCap = new THREE.Mesh(kneeGeo, trousersMat);
      kneeCap.position.y = -0.37;
      hipGroup.add(kneeCap);

      kneeGroup.position.set(0, -0.37, 0);
      hipGroup.add(kneeGroup);

      const shin = addShadow(new THREE.Mesh(shinGeo, trousersMat));
      shin.position.y = -0.175;
      kneeGroup.add(shin);

      const ankle = new THREE.Mesh(ankleGeo, bodySkinMat);
      ankle.position.y = -0.355;
      kneeGroup.add(ankle);

      const shoe = addShadow(new THREE.Mesh(shoeBodyGeo, shoeMat));
      shoe.position.set(0, -0.382, 0.038);
      kneeGroup.add(shoe);

      const heel = new THREE.Mesh(heelGeo, shoeMat);
      heel.position.set(0, -0.398, -0.032);
      kneeGroup.add(heel);
    };

    buildLeg(-1, this.leftHip, this.leftKnee);
    buildLeg(1, this.rightHip, this.rightKnee);
  }

  public setResponsiveLayout(
    scale: number,
    chairX: number,
    chairZ: number,
    boardX: number,
    boardZ: number,
    snapImmediately = false
  ) {
    this.responsiveScale = scale;
    this.group.scale.setScalar(scale);
    this.controller.setAnchors(
      { x: chairX, z: chairZ },
      { x: boardX, z: boardZ },
      snapImmediately
    );
    if (snapImmediately) {
      this.group.position.set(chairX, 0, chairZ);
    }
  }

  public update(delta: number, input: ProfessorControllerInput) {
    this.elapsed += delta;
    const pose = this.controller.computePose(delta, input);

    // 1. World position & orientation (seated gracefully on chair <-> standing at blackboard)
    this.group.position.x = pose.rootX;
    this.group.position.z = pose.rootZ;
    this.group.rotation.y = THREE.MathUtils.damp(this.group.rotation.y, pose.rootYaw, 4.6, delta);

    // 2. Seated vs standing hip height & natural leg kinematics (feet planted neatly on floor)
    const seatedHipY = 0.55;
    const standingHipY = 0.87;
    const breathBob = Math.sin(this.elapsed * 1.5) * 0.0045;
    this.hipRoot.position.y =
      THREE.MathUtils.lerp(seatedHipY, standingHipY, pose.standFactor) + breathBob;
    this.hipRoot.position.z = THREE.MathUtils.lerp(0.04, 0.0, pose.standFactor);

    const seatedHipPitch = -1.46;
    const seatedKneePitch = 1.48;
    const targetLeftHipX =
      THREE.MathUtils.lerp(seatedHipPitch, 0, pose.standFactor) + pose.walkStride;
    const targetRightHipX =
      THREE.MathUtils.lerp(seatedHipPitch, 0, pose.standFactor) - pose.walkStride;
    const targetLeftKneeX =
      THREE.MathUtils.lerp(seatedKneePitch, Math.max(0, -pose.walkStride * 0.6), pose.standFactor);
    const targetRightKneeX =
      THREE.MathUtils.lerp(seatedKneePitch, Math.max(0, pose.walkStride * 0.6), pose.standFactor);

    // Neatly angled feminine seated knee posture (slightly together when seated, parallel when standing)
    const seatedKneeInward = THREE.MathUtils.lerp(0.055, 0, pose.standFactor);
    this.leftHip.rotation.z = THREE.MathUtils.damp(this.leftHip.rotation.z, seatedKneeInward, 5.5, delta);
    this.rightHip.rotation.z = THREE.MathUtils.damp(this.rightHip.rotation.z, -seatedKneeInward, 5.5, delta);

    this.leftHip.rotation.x = THREE.MathUtils.damp(this.leftHip.rotation.x, targetLeftHipX, 6.2, delta);
    this.rightHip.rotation.x = THREE.MathUtils.damp(this.rightHip.rotation.x, targetRightHipX, 6.2, delta);
    this.leftKnee.rotation.x = THREE.MathUtils.damp(this.leftKnee.rotation.x, targetLeftKneeX, 6.2, delta);
    this.rightKnee.rotation.x = THREE.MathUtils.damp(this.rightKnee.rotation.x, targetRightKneeX, 6.2, delta);

    // 3. Spine & Head smooth damping
    this.spinePivot.rotation.y = THREE.MathUtils.damp(this.spinePivot.rotation.y, pose.torsoYaw, 5.2, delta);
    this.spinePivot.rotation.x = THREE.MathUtils.damp(this.spinePivot.rotation.x, pose.torsoPitch, 5.2, delta);
    this.spinePivot.rotation.z = THREE.MathUtils.damp(this.spinePivot.rotation.z, pose.torsoRoll, 5.2, delta);

    this.neckPivot.rotation.y = THREE.MathUtils.damp(this.neckPivot.rotation.y, pose.headYaw, 6.4, delta);
    this.neckPivot.rotation.x = THREE.MathUtils.damp(this.neckPivot.rotation.x, pose.headPitch, 6.4, delta);
    this.neckPivot.rotation.z = THREE.MathUtils.damp(this.neckPivot.rotation.z, pose.headRoll, 6.4, delta);

    // 4. Arms & articulated 5-finger hands
    this.leftShoulder.rotation.x = THREE.MathUtils.damp(
      this.leftShoulder.rotation.x,
      pose.leftShoulderX,
      6.0,
      delta
    );
    this.leftShoulder.rotation.z = THREE.MathUtils.damp(
      this.leftShoulder.rotation.z,
      pose.leftShoulderZ,
      6.0,
      delta
    );
    this.leftElbow.rotation.x = THREE.MathUtils.damp(
      this.leftElbow.rotation.x,
      pose.leftElbowX,
      6.8,
      delta
    );

    this.rightShoulder.rotation.x = THREE.MathUtils.damp(
      this.rightShoulder.rotation.x,
      pose.rightShoulderX,
      6.6,
      delta
    );
    this.rightShoulder.rotation.z = THREE.MathUtils.damp(
      this.rightShoulder.rotation.z,
      pose.rightShoulderZ,
      6.6,
      delta
    );
    this.rightElbow.rotation.x = THREE.MathUtils.damp(
      this.rightElbow.rotation.x,
      pose.rightElbowX,
      7.2,
      delta
    );

    this.applyHandPose(this.leftHand, 'relaxed', pose.leftHandSpread, false, delta);
    this.applyHandPose(this.rightHand, pose.rightHandMode, 0.72, pose.showChalk, delta);

    // 5. Realistic Blinking, Eye Gaze, Eyebrow Expressions & Real-Time Speech Lip-Sync
    this.updateBlink(delta);
    this.updateFacialAnimation(pose, delta);
  }

  private applyHandPose(
    hand: ArticulatedHandRefs,
    mode: 'relaxed' | 'open' | 'point' | 'hold_chalk',
    spread: number,
    showChalk: boolean,
    delta: number
  ) {
    if (hand.chalkStick) {
      hand.chalkStick.visible = showChalk;
    }

    hand.fingers.forEach((f, idx) => {
      let curl = 0.25;
      if (mode === 'open') {
        curl = 0.08 + (1 - spread) * 0.2;
      } else if (mode === 'point') {
        curl = idx === 0 ? 0.04 : 1.05;
      } else if (mode === 'hold_chalk') {
        curl = idx <= 1 ? 0.65 : 0.98;
      } else {
        curl = 0.34 + idx * 0.05;
      }
      f.rotation.x = THREE.MathUtils.damp(f.rotation.x, curl, 9, delta);
    });

    const targetThumbCurl = mode === 'hold_chalk' ? 0.65 : mode === 'point' ? 0.55 : 0.2;
    hand.thumb.rotation.x = THREE.MathUtils.damp(hand.thumb.rotation.x, targetThumbCurl, 9, delta);
  }

  private updateBlink(delta: number) {
    if (!this.isBlinking) {
      this.blinkTimer -= delta;
      if (this.blinkTimer <= 0) {
        this.isBlinking = true;
        this.blinkProgress = 0;
        this.blinkTimer = 2.4 + Math.random() * 2.8;
      }
    } else {
      this.blinkProgress += delta * 7.8;
      if (this.blinkProgress >= Math.PI) {
        this.isBlinking = false;
        this.blinkProgress = 0;
      }
    }
  }

  private updateFacialAnimation(
    pose: ReturnType<ProfessorAnimationController['computePose']>,
    delta: number
  ) {
    const blinkAmount = this.isBlinking ? Math.sin(this.blinkProgress) : 0;
    const smileSquint = pose.viseme.smileAmount * 0.12;

    const targetEyeYaw = THREE.MathUtils.clamp(pose.eyeGazeX * 0.28, -0.32, 0.32);
    const targetEyePitch = THREE.MathUtils.clamp(-pose.eyeGazeY * 0.2, -0.22, 0.22);

    for (const [idx, eye] of [this.leftEye, this.rightEye].entries()) {
      const side = idx === 0 ? -1 : 1;
      eye.eyeball.rotation.y = THREE.MathUtils.damp(eye.eyeball.rotation.y, targetEyeYaw, 9, delta);
      eye.eyeball.rotation.x = THREE.MathUtils.damp(eye.eyeball.rotation.x, targetEyePitch, 9, delta);

      const targetUpperRot = THREE.MathUtils.lerp(-0.62 + smileSquint * 0.35, 0.22, blinkAmount);
      const targetLowerRot = THREE.MathUtils.lerp(0.75 - smileSquint, 0.18, blinkAmount);
      eye.upperLid.rotation.x = THREE.MathUtils.damp(eye.upperLid.rotation.x, targetUpperRot, 22, delta);
      eye.lowerLid.rotation.x = THREE.MathUtils.damp(eye.lowerLid.rotation.x, targetLowerRot, 18, delta);

      const lift = idx === 0 ? pose.browLiftLeft : pose.browLiftRight;
      const targetBrowY = 0.056 + lift * 0.0075;
      const targetBrowZ =
        pose.faceEmotion === 'thinking'
          ? side * (idx === 0 ? 0.1 : -0.16)
          : side * (-0.14 - lift * 0.05);
      eye.brow.position.y = THREE.MathUtils.damp(eye.brow.position.y, targetBrowY, 10, delta);
      eye.brow.rotation.z = THREE.MathUtils.damp(eye.brow.rotation.z, targetBrowZ, 10, delta);
    }

    // Real-Time Speech Lip Synchronization
    const open = pose.viseme.mouthOpen;
    const width = pose.viseme.mouthWidth;
    const smile = pose.viseme.smileAmount;

    const targetJawAngle = open * 0.25;
    this.jawPivot.rotation.x = THREE.MathUtils.damp(this.jawPivot.rotation.x, targetJawAngle, 18, delta);

    this.upperLipMesh.scale.x = THREE.MathUtils.damp(this.upperLipMesh.scale.x, width, 16, delta);
    this.lowerLipMesh.scale.x = THREE.MathUtils.damp(this.lowerLipMesh.scale.x, width * 0.96, 16, delta);

    const interiorScaleY = Math.max(0.06, open * 0.9);
    this.mouthInteriorMesh.scale.y = THREE.MathUtils.damp(
      this.mouthInteriorMesh.scale.y,
      interiorScaleY,
      18,
      delta
    );
    this.mouthInteriorMesh.visible = open > 0.06 || smile > 0.72;
    this.upperTeethMesh.visible = open > 0.14 || smile > 0.62;

    const cornerLiftY = -0.05 + smile * 0.0085 - open * 0.003;
    const cornerSpreadX = 0.023 + smile * 0.0045;
    this.leftSmileCorner.position.y = THREE.MathUtils.damp(
      this.leftSmileCorner.position.y,
      cornerLiftY,
      14,
      delta
    );
    this.rightSmileCorner.position.y = THREE.MathUtils.damp(
      this.rightSmileCorner.position.y,
      cornerLiftY,
      14,
      delta
    );
    this.leftSmileCorner.position.x = THREE.MathUtils.damp(
      this.leftSmileCorner.position.x,
      -cornerSpreadX,
      14,
      delta
    );
    this.rightSmileCorner.position.x = THREE.MathUtils.damp(
      this.rightSmileCorner.position.x,
      cornerSpreadX,
      14,
      delta
    );
  }

  public getScale(): number {
    return this.responsiveScale;
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
