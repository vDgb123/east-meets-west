import * as THREE from 'three';
import { XIANGQI_GLYPHS_BLACK, XIANGQI_GLYPHS_RED, FILES } from '../engine/constants.js';

const discCache = new Map();

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createXiangqiDiscTextures(type, side) {
  const key = `${side}_${type}`;
  if (discCache.has(key)) return discCache.get(key);

  const isRed = side === 0;
  const glyph = isRed ? XIANGQI_GLYPHS_RED[type] : XIANGQI_GLYPHS_BLACK[type];
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;

  const diffCanvas = createCanvas(size, size);
  const ctx = diffCanvas.getContext('2d');

  const bg = ctx.createRadialGradient(cx - 70, cy - 70, 40, cx, cy, size * 0.52);
  if (isRed) {
    bg.addColorStop(0, '#FDF8EC');
    bg.addColorStop(0.65, '#EFE2C6');
    bg.addColorStop(1, '#D5BE94');
  } else {
    bg.addColorStop(0, '#FBF6EA');
    bg.addColorStop(0.62, '#E9DEC8');
    bg.addColorStop(1, '#CBB896');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  for (let i = 0; i < 42; i++) {
    const r = 40 + i * 11;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 102, 62, 0.035)' : 'rgba(255, 252, 240, 0.04)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  const ringColor = isRed ? '#B62432' : '#C92A38';
  const inkColor = isRed ? '#AD1A26' : '#12161E';
  const goldAccent = '#C59B43';

  ctx.beginPath();
  ctx.arc(cx, cy, 456, 0, Math.PI * 2);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 26;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 424, 0, Math.PI * 2);
  ctx.strokeStyle = goldAccent;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 396, 0, Math.PI * 2);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * 412;
    const y1 = cy + Math.sin(a) * 412;
    const x2 = cx + Math.cos(a) * 436;
    const y2 = cy + Math.sin(a) * 436;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(197, 155, 67, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 470px "LXGW WenKai TC", "KaiTi", "DFKai-SB", serif';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeText(glyph, cx, cy + 16);
  ctx.fillStyle = inkColor;
  ctx.fillText(glyph, cx, cy + 16);
  ctx.restore();

  const bumpCanvas = createCanvas(size, size);
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#EBEBEB';
  bctx.fillRect(0, 0, size, size);

  bctx.beginPath();
  bctx.arc(cx, cy, 456, 0, Math.PI * 2);
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 24;
  bctx.stroke();

  bctx.beginPath();
  bctx.arc(cx, cy, 396, 0, Math.PI * 2);
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 12;
  bctx.stroke();

  bctx.filter = 'blur(3px)';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.font = '700 470px "LXGW WenKai TC", "KaiTi", "DFKai-SB", serif';
  bctx.fillStyle = '#0D0D0D';
  bctx.fillText(glyph, cx, cy + 16);
  bctx.filter = 'none';

  const roughCanvas = createCanvas(size, size);
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#404040';
  rctx.fillRect(0, 0, size, size);

  rctx.beginPath();
  rctx.arc(cx, cy, 456, 0, Math.PI * 2);
  rctx.strokeStyle = '#909090';
  rctx.lineWidth = 26;
  rctx.stroke();

  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';
  rctx.font = '700 470px "LXGW WenKai TC", "KaiTi", "DFKai-SB", serif';
  rctx.fillStyle = '#D4D4D4';
  rctx.fillText(glyph, cx, cy + 16);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  const bundle = { map, bumpMap, roughnessMap };
  discCache.set(key, bundle);
  return bundle;
}

export function createRiverTexture() {
  const c = createCanvas(1024, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 128);

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, 'rgba(244, 213, 141, 0.0)');
  grad.addColorStop(0.08, 'rgba(244, 213, 141, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 232, 175, 1.0)');
  grad.addColorStop(0.92, 'rgba(244, 213, 141, 0.85)');
  grad.addColorStop(1, 'rgba(244, 213, 141, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(10, 61, 1004, 6);

  ctx.strokeStyle = 'rgba(244, 213, 141, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 44);
  ctx.lineTo(1004, 44);
  ctx.moveTo(20, 84);
  ctx.lineTo(1004, 84);
  ctx.stroke();

  ctx.font = '700 50px "LXGW WenKai TC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(11, 15, 20, 0.85)';
  ctx.strokeText('楚   河', 240, 64);
  ctx.strokeText('漢   界', 784, 64);
  ctx.fillStyle = '#F7DC9C';
  ctx.shadowColor = 'rgba(244, 213, 141, 0.65)';
  ctx.shadowBlur = 8;
  ctx.fillText('楚   河', 240, 64);
  ctx.fillText('漢   界', 784, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createCoordinateLabelTexture(text) {
  const c = createCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '700 68px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#E8C87A';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 4;
  ctx.fillText(text, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBlockerBadgeTexture() {
  const c = createCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(230, 57, 70, 0.28)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255, 118, 72, 0.95)';
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#FF6B4A';
  ctx.beginPath();
  ctx.moveTo(76, 76);
  ctx.lineTo(180, 180);
  ctx.moveTo(180, 76);
  ctx.lineTo(76, 180);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export { FILES };
