import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { BOARD_SIZE, FACTION } from '../engine/constants.js';
import { buildBoard, squareToWorld } from './boardBuilder.js';
import { PieceFactory } from './pieceFactory.js';
import { PreviewSystem } from './previewSystem.js';
import { VFXSystem } from './vfxSystem.js';

const CAMERA_PRESETS = {
  tactical: { dist: 9.8, height: 8.6, lookY: -0.25 },
  topdown: { dist: 0.01, height: 12.8, lookY: 0 },
  cinematic: { dist: 10.6, height: 5.4, lookY: 0.1 },
};

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class SceneManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0B0F14');
    this.scene.fog = new THREE.FogExp2('#0B0F14', 0.024);

    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.position.set(0, 8.6, 9.8);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.0;
    this.controls.maxDistance = 17.5;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = 0.02;
    this.controls.mouseButtons = {
      LEFT: null,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    this.setupLights();
    this.boardRefs = buildBoard(this.scene);
    this.pieceFactory = new PieceFactory();
    this.preview = new PreviewSystem(this.scene, this.boardRefs, this.pieceFactory);
    this.vfx = new VFXSystem(this.scene);

    this.piecesGroup = new THREE.Group();
    this.trayGroup = new THREE.Group();
    this.scene.add(this.piecesGroup, this.trayGroup);

    this.pieceMeshes = new Map();
    this.animations = [];
    this.selectedPieceId = null;

    this.cameraMode = 'tactical';
    this.perspectiveSide = 0;
    this.camLerpActive = false;
    this.camTargetPos = new THREE.Vector3(0, 8.6, 9.8);
    this.camTargetLook = new THREE.Vector3(0, -0.25, 0);
    this.cinematicFocusTimer = 0;
    this.cinematicFocusPoint = new THREE.Vector3();

    this.slowMoTimer = 0;
    this.clock = new THREE.Clock();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = null;
    this.hoveredSquare = null;

    this.setQuality('high');
    this.bindEvents();
    this.animate = this.animate.bind(this);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xdce8f8, 0x1a1410, 0.72);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    this.keyLight.position.set(6, 13, 7);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 30;
    const d = 6.8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0006;
    this.scene.add(this.keyLight);

    const azureRim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    azureRim.position.set(-8, 6, -6);
    this.scene.add(azureRim);

    const emberFill = new THREE.PointLight(0xe63946, 1.35, 18, 1.8);
    emberFill.position.set(0, 4.2, -6.2);
    this.scene.add(emberFill);

    const goldFill = new THREE.PointLight(0xf4d58d, 1.15, 18, 1.8);
    goldFill.position.set(0, 4.2, 6.2);
    this.scene.add(goldFill);
  }

  async init() {
    await this.pieceFactory.loadAll();
    this.clock.start();
    requestAnimationFrame(this.animate);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    new RGBELoader().load(
      './assets/textures/studio_small_09_1k.hdr',
      (hdrTex) => {
        const envRT = pmrem.fromEquirectangular(hdrTex);
        this.scene.environment = envRT.texture;
        hdrTex.dispose();
        pmrem.dispose();
      },
      undefined,
      () => pmrem.dispose()
    );
  }

  setQuality(level) {
    const dpr = window.devicePixelRatio || 1;
    if (level === 'low') {
      this.renderer.setPixelRatio(Math.min(1, dpr));
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
    } else if (level === 'medium') {
      this.renderer.setPixelRatio(Math.min(1.5, dpr));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    } else {
      this.renderer.setPixelRatio(Math.min(2, dpr));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
  }

  setCameraMode(mode, immediate = false) {
    if (!CAMERA_PRESETS[mode]) return;
    this.cameraMode = mode;
    this.recomputeCameraTarget(immediate);
  }

  setPerspectiveSide(side, immediate = false) {
    this.perspectiveSide = side === 1 ? 1 : 0;
    this.recomputeCameraTarget(immediate);
  }

  recomputeCameraTarget(immediate = false) {
    const preset = CAMERA_PRESETS[this.cameraMode];
    const sign = this.perspectiveSide === 0 ? 1 : -1;
    this.camTargetPos.set(0, preset.height, sign * preset.dist);
    this.camTargetLook.set(0, preset.lookY, 0);
    if (immediate) {
      this.camera.position.copy(this.camTargetPos);
      this.controls.target.copy(this.camTargetLook);
      this.controls.update();
      this.camLerpActive = false;
    } else {
      this.camLerpActive = true;
    }
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.controls.addEventListener('start', () => {
      this.camLerpActive = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0 || e.pointerType === 'touch') {
        this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      this.updatePointer(e);
      const hit = this.pickSquare();
      const prev = this.hoveredSquare;
      if (hit && (!prev || prev.r !== hit.r || prev.c !== hit.c)) {
        this.hoveredSquare = hit;
        this.callbacks.onHoverSquare?.(hit, e.clientX, e.clientY);
      } else if (!hit && prev) {
        this.hoveredSquare = null;
        this.callbacks.onHoverSquare?.(null, e.clientX, e.clientY);
      } else if (hit) {
        this.callbacks.onHoverMove?.(hit, e.clientX, e.clientY);
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (!this.pointerDownPos) return;
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const dist = Math.hypot(dx, dy);
      this.pointerDownPos = null;
      if (dist > 9) return;

      this.updatePointer(e);
      const hit = this.pickSquare();
      if (hit) {
        this.callbacks.onClickSquare?.(hit);
      }
    });
  }

  updatePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  pickSquare() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pieceList = Array.from(this.pieceMeshes.values());
    const hitsP = this.raycaster.intersectObjects(pieceList, true);
    if (hitsP.length > 0) {
      let obj = hitsP[0].object;
      while (obj && obj.userData?.kind !== 'piece') obj = obj.parent;
      if (obj && obj.userData.r !== undefined) {
        return { r: obj.userData.r, c: obj.userData.c };
      }
    }
    const hitsT = this.raycaster.intersectObjects(this.boardRefs.tileMeshes, false);
    if (hitsT.length > 0) {
      const { r, c } = hitsT[0].object.userData;
      return { r, c };
    }
    return null;
  }

  projectSquareToScreen(r, c, y = 0.55) {
    const v = squareToWorld(r, c, y);
    v.project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((v.x + 1) * 0.5) * rect.width + rect.left,
      y: ((-v.y + 1) * 0.5) * rect.height + rect.top,
    };
  }

  clearPieces() {
    this.animations = [];
    for (const mesh of this.pieceMeshes.values()) {
      this.piecesGroup.remove(mesh);
    }
    this.pieceMeshes.clear();
    while (this.trayGroup.children.length > 0) {
      this.trayGroup.remove(this.trayGroup.children[0]);
    }
    this.selectedPieceId = null;
    this.vfx.stopVictoryCelebration();
  }

  syncBoardFromState(state) {
    this.clearPieces();
    this.boardRefs.setMatchupSides(state.sides);

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = state.board[r][c];
        if (!p) continue;
        const mesh = this.pieceFactory.createPieceMesh(p);
        mesh.position.copy(squareToWorld(r, c, 0));
        mesh.userData.r = r;
        mesh.userData.c = c;
        this.piecesGroup.add(mesh);
        this.pieceMeshes.set(p.id, mesh);
      }
    }

    this.rebuildCapturedTrays(state.captured);
    this.preview.setLastMove(state.lastMove);
    this.updateCheckHighlight(state);
  }

  rebuildCapturedTrays(captured) {
    while (this.trayGroup.children.length > 0) {
      this.trayGroup.remove(this.trayGroup.children[0]);
    }
    for (let capturerSide = 0; capturerSide < 2; capturerSide++) {
      const list = captured[capturerSide] || [];
      const trayX = capturerSide === 0 ? 5.65 : -5.65;
      list.forEach((p, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const mini = this.pieceFactory.createPieceMesh(p);
        mini.scale.setScalar(0.56);
        mini.position.set(trayX + (col - 0.5) * 0.54, -0.31, -3.1 + row * 0.86);
        mini.traverse((o) => {
          if (o.isMesh) o.raycast = () => {};
        });
        this.trayGroup.add(mini);
      });
    }
  }

  updateCheckHighlight(state) {
    if (!state.inCheck && state.status !== 'checkmate') {
      this.preview.setCheckSquare(null);
      return;
    }
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = state.board[r][c];
        if (p && p.side === state.turn && (p.type === 'K' || p.type === 'G')) {
          this.preview.setCheckSquare({ r, c });
          return;
        }
      }
    }
    this.preview.setCheckSquare(null);
  }

  setSelectedPiece(pieceId) {
    if (this.selectedPieceId && this.selectedPieceId !== pieceId) {
      const prev = this.pieceMeshes.get(this.selectedPieceId);
      if (prev) {
        prev.userData.selected = false;
        if (prev.userData.aura) prev.userData.aura.material.opacity = 0;
      }
    }
    this.selectedPieceId = pieceId;
    if (pieceId) {
      const mesh = this.pieceMeshes.get(pieceId);
      if (mesh) {
        mesh.userData.selected = true;
      }
    }
  }

  animateMove(record, nextState, audio) {
    const mover = this.pieceMeshes.get(record.piece.id);
    if (!mover) {
      this.syncBoardFromState(nextState);
      return;
    }

    this.setSelectedPiece(null);
    this.preview.clearSelection();
    this.preview.setLastMove(record);

    const startPos = mover.position.clone();
    startPos.y = 0;
    const endPos = squareToWorld(record.to.r, record.to.c, 0);
    mover.userData.r = record.to.r;
    mover.userData.c = record.to.c;

    const victimMesh = record.capture ? this.pieceMeshes.get(record.capture.id) : null;
    if (record.capture) {
      this.pieceMeshes.delete(record.capture.id);
    }

    const triggerCaptureImpact = () => {
      if (victimMesh) {
        this.piecesGroup.remove(victimMesh);
      }
      if (record.capture) {
        const impactPos = record.enPassantCapture
          ? squareToWorld(record.enPassantCapture.r, record.enPassantCapture.c, 0)
          : endPos;
        this.vfx.spawnCaptureBurst(impactPos, record.piece.faction, record.capture.faction);
        this.rebuildCapturedTrays(nextState.captured);
        if (!record.cannonCapture) audio?.play('capture');
      }
    };

    const finishMoveEffects = () => {
      if (record.promotion) {
        this.vfx.spawnPromotionPillar(endPos);
        const promotedPiece = nextState.board[record.to.r][record.to.c];
        if (promotedPiece) {
          this.piecesGroup.remove(mover);
          const newMesh = this.pieceFactory.createPieceMesh(promotedPiece);
          newMesh.position.copy(endPos);
          newMesh.userData.r = record.to.r;
          newMesh.userData.c = record.to.c;
          this.piecesGroup.add(newMesh);
          this.pieceMeshes.set(promotedPiece.id, newMesh);
          this.animations.push({
            mesh: newMesh,
            type: 'promo_spin',
            age: 0,
            duration: 0.65,
          });
        }
      }

      this.updateCheckHighlight(nextState);

      if (record.isCheckmate) {
        this.slowMoTimer = 0.55;
        audio?.play('check');
        this.toppleDefeatedRoyal(nextState);
        this.vfx.startVictoryCelebration(nextState.sides[nextState.winner]);
      } else if (record.inCheck) {
        audio?.play('check');
        for (let r = 0; r < BOARD_SIZE; r++) {
          for (let c = 0; c < BOARD_SIZE; c++) {
            const p = nextState.board[r][c];
            if (p && p.side === nextState.turn && (p.type === 'K' || p.type === 'G')) {
              const rp = squareToWorld(r, c, 0);
              this.vfx.spawnCheckPulse(rp);
              if (this.cameraMode === 'cinematic') {
                this.cinematicFocusPoint.copy(rp);
                this.cinematicFocusTimer = 1.4;
              }
            }
          }
        }
      }
    };

    if (this.cameraMode === 'cinematic' && (record.capture || record.inCheck || record.isCheckmate)) {
      this.cinematicFocusPoint.copy(endPos);
      this.cinematicFocusTimer = 1.3;
    }

    if (record.cannonCapture) {
      audio?.play('cannon_fire');
      this.animations.push({
        mesh: mover,
        type: 'cannon_charge',
        age: 0,
        duration: 0.14,
        onComplete: () => {
          this.vfx.spawnCannonProjectile(startPos, endPos, () => {
            triggerCaptureImpact();
            this.animations.push({
              mesh: mover,
              type: 'slide',
              startPos,
              endPos,
              age: 0,
              duration: 0.34,
              onComplete: () => {
                audio?.play('move_xiangqi');
                finishMoveEffects();
              },
            });
          });
        },
      });
      return;
    }

    if (record.castle && record.rookFrom && record.rookTo) {
      const rookPiece = nextState.board[record.rookTo.r][record.rookTo.c];
      const rookMesh = rookPiece ? this.pieceMeshes.get(rookPiece.id) : null;
      if (rookMesh) {
        const rStart = rookMesh.position.clone();
        rStart.y = 0;
        const rEnd = squareToWorld(record.rookTo.r, record.rookTo.c, 0);
        rookMesh.userData.r = record.rookTo.r;
        rookMesh.userData.c = record.rookTo.c;
        this.animations.push({
          mesh: rookMesh,
          type: 'jump',
          startPos: rStart,
          endPos: rEnd,
          arcHeight: 1.05,
          age: 0,
          duration: 0.44,
        });
      }
    }

    const isJump = record.jump || record.piece.type === 'N' || record.piece.type === 'H' || record.piece.type === 'E';
    if (isJump && !record.capture) {
      audio?.play('horse_move');
    } else if (!record.capture) {
      audio?.play(record.piece.faction === FACTION.CHESS ? 'move_chess' : 'move_xiangqi');
    }

    this.animations.push({
      mesh: mover,
      type: isJump || record.capture ? 'jump' : 'slide',
      startPos,
      endPos,
      arcHeight: isJump ? 1.28 : record.capture ? 0.72 : 0,
      age: 0,
      duration: isJump ? 0.4 : record.capture ? 0.36 : 0.3,
      isCapture: !!record.capture,
      onComplete: () => {
        if (record.capture) triggerCaptureImpact();
        finishMoveEffects();
      },
    });
  }

  toppleDefeatedRoyal(state) {
    const loser = 1 - state.winner;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = state.board[r][c];
        if (p && p.side === loser && (p.type === 'K' || p.type === 'G')) {
          const mesh = this.pieceMeshes.get(p.id);
          if (mesh) {
            const pos = squareToWorld(r, c, 0);
            this.vfx.spawnCheckPulse(pos);
            this.animations.push({
              mesh,
              type: 'topple',
              age: 0,
              duration: 0.9,
              onComplete: () => {
                this.vfx.spawnCaptureBurst(pos, state.sides[state.winner], p.faction);
              },
            });
          }
          return;
        }
      }
    }
  }

  updateAnimations(dt) {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const a = this.animations[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.duration);

      if (a.type === 'slide') {
        const e = easeInOutCubic(t);
        a.mesh.position.lerpVectors(a.startPos, a.endPos, e);
        a.mesh.position.y = Math.sin(t * Math.PI) * 0.1;
      } else if (a.type === 'jump') {
        const e = easeInOutCubic(t);
        a.mesh.position.lerpVectors(a.startPos, a.endPos, e);
        a.mesh.position.y = Math.sin(t * Math.PI) * a.arcHeight;
        if (t > 0.85) {
          const sq = Math.sin(((t - 0.85) / 0.15) * Math.PI);
          a.mesh.scale.set(1 + sq * 0.08, 1 - sq * 0.12, 1 + sq * 0.08);
        } else {
          a.mesh.scale.set(1, 1, 1);
        }
      } else if (a.type === 'cannon_charge') {
        a.mesh.position.y = Math.sin(t * Math.PI) * 0.32;
      } else if (a.type === 'promo_spin') {
        a.mesh.rotation.y = easeOutBack(t) * Math.PI * 4;
        const sc = 0.35 + easeOutBack(t) * 0.65;
        a.mesh.scale.setScalar(sc);
      } else if (a.type === 'topple') {
        const e = easeInOutCubic(t);
        a.mesh.rotation.z = e * (Math.PI * 0.48);
        a.mesh.position.y = e * 0.22;
      }

      if (t >= 1) {
        if (a.type === 'slide' || a.type === 'jump') {
          a.mesh.position.copy(a.endPos);
          a.mesh.scale.set(1, 1, 1);
        } else if (a.type === 'promo_spin') {
          a.mesh.rotation.y = 0;
          a.mesh.scale.setScalar(1);
        }
        this.animations.splice(i, 1);
        a.onComplete?.();
      }
    }

    const animatingMeshes = new Set(this.animations.map((a) => a.mesh));
    for (const mesh of this.pieceMeshes.values()) {
      if (animatingMeshes.has(mesh)) continue;
      const sel = !!mesh.userData.selected;
      const targetY = sel ? 0.28 : 0;
      const targetTilt = sel ? 0.055 : 0;
      mesh.position.y += (targetY - mesh.position.y) * Math.min(1, dt * 14);
      mesh.rotation.z += (targetTilt - mesh.rotation.z) * Math.min(1, dt * 12);
      if (mesh.userData.aura) {
        const targetOp = sel ? 0.78 : 0;
        mesh.userData.aura.material.opacity += (targetOp - mesh.userData.aura.material.opacity) * Math.min(1, dt * 10);
      }
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (document.hidden) return;
    const rawDt = Math.min(0.05, this.clock.getDelta());

    let dt = rawDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      dt = rawDt * 0.28;
    }

    this.updateAnimations(dt);
    this.preview.update(dt);
    this.vfx.update(dt);

    if (this.cinematicFocusTimer > 0 && this.cameraMode === 'cinematic') {
      this.cinematicFocusTimer = Math.max(0, this.cinematicFocusTimer - rawDt);
      const focusLook = this.cinematicFocusPoint.clone().multiplyScalar(0.32);
      this.controls.target.lerp(focusLook, Math.min(1, rawDt * 5));
    } else if (this.camLerpActive) {
      this.camera.position.lerp(this.camTargetPos, Math.min(1, rawDt * 6));
      this.controls.target.lerp(this.camTargetLook, Math.min(1, rawDt * 6));
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.03 &&
        this.controls.target.distanceTo(this.camTargetLook) < 0.03
      ) {
        this.camLerpActive = false;
      }
    }

    this.controls.update();

    const shake = this.vfx.getShakeOffset();
    if (shake.lengthSq() > 0) {
      this.camera.position.add(shake);
      this.renderer.render(this.scene, this.camera);
      this.camera.position.sub(shake);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
