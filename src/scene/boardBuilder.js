import * as THREE from 'three';
import { BOARD_SIZE, FILES, FACTION } from '../engine/constants.js';
import { createRiverTexture, createCoordinateLabelTexture } from './textures.js';

export const TILE_SIZE = 1.0;

export function squareToWorld(r, c, y = 0) {
  return new THREE.Vector3((c - 3.5) * TILE_SIZE, y, (3.5 - r) * TILE_SIZE);
}

function loadPbrTex(loader, path, isColor = false, repeat = 1) {
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildPalaceOverlay(side) {
  const group = new THREE.Group();
  const centerR = side === 0 ? 1 : 6;
  const centerC = 4;
  const center = squareToWorld(centerR, centerC, 0.006);

  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xd9534f,
    emissive: 0x8f241c,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
  });

  const diagLen = Math.SQRT2 * 2.92 * TILE_SIZE;
  const diagGeo = new THREE.PlaneGeometry(diagLen, 0.042);

  const d1 = new THREE.Mesh(diagGeo, lineMat);
  d1.rotation.x = -Math.PI / 2;
  d1.rotation.z = Math.PI / 4;
  d1.position.copy(center);
  group.add(d1);

  const d2 = new THREE.Mesh(diagGeo, lineMat);
  d2.rotation.x = -Math.PI / 2;
  d2.rotation.z = -Math.PI / 4;
  d2.position.copy(center);
  group.add(d2);

  const borderMat = new THREE.MeshStandardMaterial({
    color: 0xe29552,
    emissive: 0x9c3620,
    emissiveIntensity: 0.35,
    metalness: 0.8,
    roughness: 0.25,
    transparent: true,
    opacity: 0.72,
  });

  const span = 3.0 * TILE_SIZE;
  const thick = 0.036;
  const hGeo = new THREE.PlaneGeometry(span, thick);
  const vGeo = new THREE.PlaneGeometry(thick, span);

  const edges = [
    [hGeo, 0, -span / 2],
    [hGeo, 0, span / 2],
    [vGeo, -span / 2, 0],
    [vGeo, span / 2, 0],
  ];
  for (const [geo, ox, oz] of edges) {
    const m = new THREE.Mesh(geo, borderMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(center.x + ox, 0.005, center.z + oz);
    group.add(m);
  }

  group.userData = { lineMat, borderMat };
  return group;
}

export function buildBoard(scene) {
  const loader = new THREE.TextureLoader();
  const root = new THREE.Group();

  const marbleDiff = loadPbrTex(loader, './assets/textures/marble_Diffuse.jpg', true, 1);
  const marbleNor = loadPbrTex(loader, './assets/textures/marble_nor_gl.jpg', false, 1);
  const marbleRough = loadPbrTex(loader, './assets/textures/marble_Rough.jpg', false, 1);

  const walnutDiff = loadPbrTex(loader, './assets/textures/walnut_Diffuse.jpg', true, 2);
  const walnutNor = loadPbrTex(loader, './assets/textures/walnut_nor_gl.jpg', false, 2);
  const walnutRough = loadPbrTex(loader, './assets/textures/walnut_Rough.jpg', false, 2);

  const lightTileMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8DEC8'),
    map: marbleDiff,
    normalMap: marbleNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: marbleRough,
    roughness: 0.32,
    metalness: 0.06,
  });

  const darkTileMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#273140'),
    map: marbleDiff,
    normalMap: marbleNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: marbleRough,
    roughness: 0.26,
    metalness: 0.14,
  });

  const walnutMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6E4E37'),
    map: walnutDiff,
    normalMap: walnutNor,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: walnutRough,
    roughness: 0.45,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#D9B462'),
    metalness: 0.88,
    roughness: 0.24,
  });

  const tableGeo = new THREE.CylinderGeometry(11.5, 12.2, 0.4, 48);
  const tableMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#131922'),
    map: walnutDiff,
    roughnessMap: walnutRough,
    roughness: 0.78,
    metalness: 0.1,
  });
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.position.y = -0.66;
  table.receiveShadow = true;
  root.add(table);

  const plinthGeo = new THREE.BoxGeometry(9.2, 0.44, 9.2);
  const plinth = new THREE.Mesh(plinthGeo, walnutMat);
  plinth.position.y = -0.24;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  root.add(plinth);

  const outerRim = new THREE.Mesh(new THREE.BoxGeometry(9.36, 0.12, 9.36), brassMat);
  outerRim.position.y = -0.4;
  root.add(outerRim);

  const innerTrimThick = 0.06;
  const innerSpan = 8.12;
  const trimBars = [
    [innerSpan, 0.03, innerTrimThick, 0, 0.005, -4.04],
    [innerSpan, 0.03, innerTrimThick, 0, 0.005, 4.04],
    [innerTrimThick, 0.03, innerSpan, -4.04, 0.005, 0],
    [innerTrimThick, 0.03, innerSpan, 4.04, 0.005, 0],
  ];
  for (const [w, h, d, x, y, z] of trimBars) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brassMat);
    m.position.set(x, y, z);
    root.add(m);
  }

  for (const side of [-1, 1]) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 7.6), walnutMat);
    tray.position.set(side * 5.65, -0.38, 0);
    tray.receiveShadow = true;
    tray.castShadow = true;
    root.add(tray);

    const trayEdge = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 7.68), brassMat);
    trayEdge.position.set(side * 5.65, -0.44, 0);
    root.add(trayEdge);
  }

  const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.992, 0.06, TILE_SIZE * 0.992);
  const tileMeshes = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const isLight = (r + c) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? lightTileMat : darkTileMat);
      const pos = squareToWorld(r, c, -0.03);
      tile.position.copy(pos);
      tile.receiveShadow = true;
      tile.userData = { kind: 'tile', r, c };
      root.add(tile);
      tileMeshes.push(tile);
    }
  }

  const riverTex = createRiverTexture();
  const riverMat = new THREE.MeshBasicMaterial({
    map: riverTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 0.34), riverMat);
  riverPlane.rotation.x = -Math.PI / 2;
  riverPlane.position.set(0, 0.008, 0);
  root.add(riverPlane);

  const riverGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf4d58d,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const riverGlow = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 0.045), riverGlowMat);
  riverGlow.rotation.x = -Math.PI / 2;
  riverGlow.position.set(0, 0.007, 0);
  root.add(riverGlow);

  const palaceGroups = [buildPalaceOverlay(0), buildPalaceOverlay(1)];
  palaceGroups[0].visible = false;
  palaceGroups[1].visible = true;
  root.add(palaceGroups[0], palaceGroups[1]);

  const coordGeo = new THREE.PlaneGeometry(0.42, 0.42);
  for (let c = 0; c < 8; c++) {
    const tex = createCoordinateLabelTexture(FILES[c]);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const x = (c - 3.5) * TILE_SIZE;

    const south = new THREE.Mesh(coordGeo, mat);
    south.rotation.x = -Math.PI / 2;
    south.position.set(x, -0.014, 4.32);
    root.add(south);

    const north = new THREE.Mesh(coordGeo, mat);
    north.rotation.x = -Math.PI / 2;
    north.rotation.z = Math.PI;
    north.position.set(x, -0.014, -4.32);
    root.add(north);
  }

  for (let r = 0; r < 8; r++) {
    const tex = createCoordinateLabelTexture(String(r + 1));
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const z = (3.5 - r) * TILE_SIZE;

    const west = new THREE.Mesh(coordGeo, mat);
    west.rotation.x = -Math.PI / 2;
    west.position.set(-4.32, -0.014, z);
    root.add(west);

    const east = new THREE.Mesh(coordGeo, mat);
    east.rotation.x = -Math.PI / 2;
    east.rotation.z = Math.PI;
    east.position.set(4.32, -0.014, z);
    root.add(east);
  }

  scene.add(root);

  return {
    root,
    tileMeshes,
    riverMat,
    riverGlowMat,
    palaceGroups,
    setMatchupSides(sides) {
      palaceGroups[0].visible = sides[0] === FACTION.XIANGQI;
      palaceGroups[1].visible = sides[1] === FACTION.XIANGQI;
    },
  };
}
