import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FACTION } from '../engine/constants.js';
import { createXiangqiDiscTextures } from './textures.js';

const CHESS_MODEL_MAP = {
  K: './assets/models/king.glb',
  Q: './assets/models/queen.glb',
  R: './assets/models/rook.glb',
  B: './assets/models/bishop.glb',
  N: './assets/models/knight.glb',
  P: './assets/models/pawn.glb',
};

const SCALE_FACTOR = 16.5;

export class PieceFactory {
  constructor() {
    this.loader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();
    this.chessTemplates = new Map();
    this.ready = false;

    const loadTex = (url, isColor = false) => {
      const t = this.texLoader.load(url);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.anisotropy = 8;
      return t;
    };

    const whiteDiff = loadTex('./assets/textures/pieces_white_diff.jpg', true);
    const whiteNor = loadTex('./assets/textures/pieces_white_nor_gl.jpg');
    const whiteArm = loadTex('./assets/textures/pieces_white_arm.jpg');

    const blackDiff = loadTex('./assets/textures/pieces_black_diff.jpg', true);
    const blackNor = loadTex('./assets/textures/pieces_black_nor_gl.jpg');
    const blackArm = loadTex('./assets/textures/pieces_black_arm.jpg');

    this.chessMaterials = [
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#FAF1DC'),
        map: whiteDiff,
        normalMap: whiteNor,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: whiteArm,
        aoMap: whiteArm,
        roughness: 0.34,
        metalness: 0.14,
      }),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2B3340'),
        map: blackDiff,
        normalMap: blackNor,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: blackArm,
        aoMap: blackArm,
        roughness: 0.28,
        metalness: 0.25,
      }),
    ];

    this.goldAccentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E8C56E'),
      metalness: 0.88,
      roughness: 0.22,
    });

    this.bronzeAccentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#B8864B'),
      metalness: 0.82,
      roughness: 0.28,
    });

    this.xiangqiBodyMats = [
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#E7D7B7'),
        roughness: 0.26,
        metalness: 0.08,
      }),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#DFD2B8'),
        roughness: 0.26,
        metalness: 0.08,
      }),
    ];

    this.xiangqiRimMats = [
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#D4AF37'),
        emissive: new THREE.Color('#573E0E'),
        emissiveIntensity: 0.25,
        metalness: 0.82,
        roughness: 0.24,
      }),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#C82834'),
        emissive: new THREE.Color('#5E0E15'),
        emissiveIntensity: 0.32,
        metalness: 0.45,
        roughness: 0.32,
      }),
    ];

    this.xiangqiBodyGeo = this.buildXiangqiDiscGeometry();
    this.xiangqiTopGeo = new THREE.CircleGeometry(0.376, 48);
    this.xiangqiRimGeo = new THREE.TorusGeometry(0.398, 0.022, 12, 48);
    this.chessRingGeo = new THREE.TorusGeometry(0.31, 0.018, 10, 36);
  }

  buildXiangqiDiscGeometry() {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.37, 0.0),
      new THREE.Vector2(0.415, 0.03),
      new THREE.Vector2(0.422, 0.095),
      new THREE.Vector2(0.405, 0.135),
      new THREE.Vector2(0.422, 0.175),
      new THREE.Vector2(0.412, 0.225),
      new THREE.Vector2(0.382, 0.25),
      new THREE.Vector2(0.0, 0.25),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }

  async loadAll() {
    await document.fonts.ready;
    const entries = Object.entries(CHESS_MODEL_MAP);
    await Promise.all(
      entries.map(
        ([type, url]) =>
          new Promise((resolve, reject) => {
            this.loader.load(
              url,
              (gltf) => {
                const container = new THREE.Group();
                const raw = gltf.scene;
                raw.scale.setScalar(SCALE_FACTOR);
                raw.updateMatrixWorld(true);
                const box = new THREE.Box3().setFromObject(raw);
                const center = box.getCenter(new THREE.Vector3());
                raw.position.set(-center.x, -box.min.y, -center.z);
                container.add(raw);
                this.chessTemplates.set(type, container);
                resolve();
              },
              undefined,
              reject
            );
          })
      )
    );
    this.ready = true;
  }

  createPieceMesh(piece) {
    const group = new THREE.Group();
    group.userData = {
      kind: 'piece',
      pieceId: piece.id,
      type: piece.type,
      side: piece.side,
      faction: piece.faction,
    };

    if (piece.faction === FACTION.CHESS) {
      const tpl = this.chessTemplates.get(piece.type);
      const model = tpl ? tpl.clone(true) : new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.9, 24));
      const mat = this.chessMaterials[piece.side].clone();

      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.material = mat;
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.userData = group.userData;
        }
      });

      if (piece.type === 'N') {
        model.rotation.y = piece.side === 0 ? Math.PI : 0;
      }

      group.add(model);

      const collar = new THREE.Mesh(
        this.chessRingGeo,
        piece.side === 0 ? this.goldAccentMat : this.bronzeAccentMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.024;
      collar.scale.setScalar(piece.type === 'P' ? 0.8 : piece.type === 'K' || piece.type === 'Q' ? 1.12 : 0.98);
      collar.userData = group.userData;
      group.add(collar);
    } else {
      const body = new THREE.Mesh(this.xiangqiBodyGeo, this.xiangqiBodyMats[piece.side]);
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = group.userData;
      group.add(body);

      const rim = new THREE.Mesh(this.xiangqiRimGeo, this.xiangqiRimMats[piece.side]);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.135;
      rim.castShadow = true;
      rim.userData = group.userData;
      group.add(rim);

      const tex = createXiangqiDiscTextures(piece.type, piece.side);
      const topMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.025,
        roughnessMap: tex.roughnessMap,
        roughness: 0.35,
        metalness: 0.08,
      });
      const top = new THREE.Mesh(this.xiangqiTopGeo, topMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.252;
      top.receiveShadow = true;
      top.userData = group.userData;
      group.add(top);
    }

    const auraGeo = new THREE.RingGeometry(0.34, 0.44, 36);
    const auraMat = new THREE.MeshBasicMaterial({
      color: piece.faction === FACTION.CHESS ? 0xf4d58d : 0xe63946,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.014;
    group.add(aura);
    group.userData.aura = aura;

    return group;
  }

  createGhostMesh(piece) {
    const base = this.createPieceMesh(piece);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: piece.faction === FACTION.CHESS ? 0x38bdf8 : 0x10b981,
      emissive: piece.faction === FACTION.CHESS ? 0x0c4a6e : 0x065f46,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.44,
      roughness: 0.2,
      metalness: 0.1,
      depthWrite: false,
    });
    base.traverse((obj) => {
      if (obj.isMesh) {
        if (obj === base.userData.aura) {
          obj.visible = false;
        } else {
          obj.material = ghostMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.raycast = () => {};
        }
      }
    });
    return base;
  }
}
