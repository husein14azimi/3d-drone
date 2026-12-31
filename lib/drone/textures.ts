import * as THREE from 'three';

export interface ProceduralTexturePack {
  helipad: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  solarPanel: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  beachBall: THREE.CanvasTexture;
  gateBanner: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Helipad landing disc texture
  const padCanvas = document.createElement('canvas');
  padCanvas.width = 512;
  padCanvas.height = 512;
  const pctx = padCanvas.getContext('2d')!;
  pctx.fillStyle = '#334155';
  pctx.fillRect(0, 0, 512, 512);

  // Subtle concrete speckle
  for (let i = 0; i < 1600; i++) {
    const shade = 45 + Math.floor(Math.random() * 30);
    pctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 18})`;
    pctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  // Outer yellow safety ring
  pctx.strokeStyle = '#f59e0b';
  pctx.lineWidth = 22;
  pctx.beginPath();
  pctx.arc(256, 256, 224, 0, Math.PI * 2);
  pctx.stroke();

  // Inner crisp white dashed ring
  pctx.strokeStyle = '#f8fafc';
  pctx.lineWidth = 10;
  pctx.setLineDash([28, 18]);
  pctx.beginPath();
  pctx.arc(256, 256, 178, 0, Math.PI * 2);
  pctx.stroke();
  pctx.setLineDash([]);

  // Center H letter
  pctx.fillStyle = '#f8fafc';
  pctx.fillRect(166, 146, 38, 220);
  pctx.fillRect(308, 146, 38, 220);
  pctx.fillRect(166, 236, 180, 40);

  // North indicator triangle on edge
  pctx.fillStyle = '#ef4444';
  pctx.beginPath();
  pctx.moveTo(256, 18);
  pctx.lineTo(234, 54);
  pctx.lineTo(278, 54);
  pctx.closePath();
  pctx.fill();

  const helipad = finalizeTexture(padCanvas, maxAnisotropy, true);

  // 2. Soft radial contact shadow disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sctx = shCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 18, 28, 0.65)');
  grad.addColorStop(0.55, 'rgba(10, 18, 28, 0.28)');
  grad.addColorStop(1, 'rgba(10, 18, 28, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shCanvas, 1, true);

  // 3. Solar panel crisp grid
  const solCanvas = document.createElement('canvas');
  solCanvas.width = 256;
  solCanvas.height = 256;
  const solCtx = solCanvas.getContext('2d')!;
  solCtx.fillStyle = '#0f294a';
  solCtx.fillRect(0, 0, 256, 256);
  solCtx.strokeStyle = '#60a5fa';
  solCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    solCtx.beginPath();
    solCtx.moveTo(i * 64, 0);
    solCtx.lineTo(i * 64, 256);
    solCtx.stroke();
  }
  for (let j = 0; j <= 8; j++) {
    solCtx.beginPath();
    solCtx.moveTo(0, j * 32);
    solCtx.lineTo(256, j * 32);
    solCtx.stroke();
  }
  const solarPanel = finalizeTexture(solCanvas, maxAnisotropy, true);

  // 4. Foam crate markings
  const crCanvas = document.createElement('canvas');
  crCanvas.width = 128;
  crCanvas.height = 128;
  const cctx = crCanvas.getContext('2d')!;
  cctx.fillStyle = '#f8fafc';
  cctx.fillRect(0, 0, 128, 128);
  cctx.strokeStyle = '#334155';
  cctx.lineWidth = 10;
  cctx.strokeRect(8, 8, 112, 112);
  cctx.lineWidth = 6;
  cctx.beginPath();
  cctx.moveTo(14, 14);
  cctx.lineTo(114, 114);
  cctx.moveTo(114, 14);
  cctx.lineTo(14, 114);
  cctx.stroke();
  const crate = finalizeTexture(crCanvas, maxAnisotropy, true);

  // 5. Beach ball stripes (crisp alternating color & white panels)
  const bbCanvas = document.createElement('canvas');
  bbCanvas.width = 256;
  bbCanvas.height = 128;
  const bctx = bbCanvas.getContext('2d')!;
  const ballColors = ['#f8fafc', '#ef4444', '#f8fafc', '#f59e0b', '#f8fafc', '#0ea5e9'];
  for (let i = 0; i < 6; i++) {
    bctx.fillStyle = ballColors[i];
    bctx.fillRect((i * 256) / 6, 0, Math.ceil(256 / 6), 128);
  }
  bctx.fillStyle = '#f8fafc';
  bctx.fillRect(0, 0, 256, 12);
  bctx.fillRect(0, 116, 256, 12);
  const beachBall = finalizeTexture(bbCanvas, maxAnisotropy, true);

  // 6. Checkered flight gate top banner
  const gtCanvas = document.createElement('canvas');
  gtCanvas.width = 256;
  gtCanvas.height = 64;
  const gctx = gtCanvas.getContext('2d')!;
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 4; y++) {
      gctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#1e293b';
      gctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const gateBanner = finalizeTexture(gtCanvas, maxAnisotropy, true);

  // 7. Subtle grayscale noise bump map for asphalt/concrete
  const bmCanvas = document.createElement('canvas');
  bmCanvas.width = 128;
  bmCanvas.height = 128;
  const bmCtx = bmCanvas.getContext('2d')!;
  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const v = 100 + Math.floor(Math.random() * 56);
    bmCtx.fillStyle = `rgb(${v},${v},${v})`;
    bmCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const asphaltBump = finalizeTexture(bmCanvas, maxAnisotropy, false, 4, 4);

  return {
    helipad,
    contactShadow,
    solarPanel,
    crate,
    beachBall,
    gateBanner,
    asphaltBump,
    dispose: () => {
      helipad.dispose();
      contactShadow.dispose();
      solarPanel.dispose();
      crate.dispose();
      beachBall.dispose();
      gateBanner.dispose();
      asphaltBump.dispose();
    },
  };
}
