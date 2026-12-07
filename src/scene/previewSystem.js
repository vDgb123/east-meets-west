import * as THREE from 'three';
import { squareToWorld } from './boardBuilder.js';
import { createBlockerBadgeTexture } from './textures.js';

export class PreviewSystem {
  constructor(scene, boardRefs, pieceFactory) {
    this.scene = scene;
    this.boardRefs = boardRefs;
    this.pieceFactory = pieceFactory;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.hintsEnabled = true;
    this.dangerEnabled = false;
    this.dangerSquares = new Set();

    this.moveMarkers = [];
    this.captureMarkers = [];
    this.blockerMarkers = [];
    this.screenMarkers = [];
    this.cannonArcs = [];
    this.dangerMarkers = [];
    this.activeBlockers = [];

    this.ghostMesh = null;
    this.trajectoryGroup = new THREE.Group();
    this.group.add(this.trajectoryGroup);

    this.lastMoveGroup = new THREE.Group();
    this.group.add(this.lastMoveGroup);

    this.checkGroup = new THREE.Group();
    this.group.add(this.checkGroup);

    this.selectedRing = this.createTileFrame(0x38bdf8, 0.94, 0.06, 0.9);
    this.selectedRing.visible = false;
    this.group.add(this.selectedRing);

    this.hoverDangerRing = this.createTileFrame(0xf59e0b, 0.96, 0.07, 0.95);
    this.hoverDangerRing.visible = false;
    this.group.add(this.hoverDangerRing);

    this.blockerTex = createBlockerBadgeTexture();
    this.glowMode = { river: false, palaceSide: -1 };
    this.time = 0;

    this.discGeo = new THREE.RingGeometry(0.14, 0.28, 6);
    this.discCoreGeo = new THREE.CircleGeometry(0.11, 24);
    this.captureOuterGeo = new THREE.RingGeometry(0.36, 0.46, 32);
    this.captureInnerGeo = new THREE.RingGeometry(0.24, 0.29, 4);
    this.screenRingGeo = new THREE.RingGeometry(0.38, 0.47, 36);
    this.blockerGeo = new THREE.PlaneGeometry(0.56, 0.56);
    this.tileOverlayGeo = new THREE.PlaneGeometry(0.94, 0.94);

    this.lastFromMesh = new THREE.Mesh(
      this.tileOverlayGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4d58d, transparent: true, opacity: 0.22, depthWrite: false })
    );
    this.lastFromMesh.rotation.x = -Math.PI / 2;
    this.lastFromMesh.position.y = 0.007;

    this.lastToMesh = new THREE.Mesh(
      this.tileOverlayGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4d58d, transparent: true, opacity: 0.34, depthWrite: false })
    );
    this.lastToMesh.rotation.x = -Math.PI / 2;
    this.lastToMesh.position.y = 0.007;

    this.lastMoveGroup.add(this.lastFromMesh, this.lastToMesh);
    this.lastMoveGroup.visible = false;

    this.checkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.48, 36),
      new THREE.MeshBasicMaterial({
        color: 0xe63946,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.checkRing.rotation.x = -Math.PI / 2;
    this.checkRing.position.y = 0.018;

    this.checkPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 2.2, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe63946,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.checkPillar.position.y = 1.1;

    this.checkGroup.add(this.checkRing, this.checkPillar);
    this.checkGroup.visible = false;
  }

  createTileFrame(color, size, thickness, opacity) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const hGeo = new THREE.PlaneGeometry(size, thickness);
    const vGeo = new THREE.PlaneGeometry(thickness, size);
    const half = size / 2 - thickness / 2;
    const parts = [
      [hGeo, 0, -half],
      [hGeo, 0, half],
      [vGeo, -half, 0],
      [vGeo, half, 0],
    ];
    for (const [geo, ox, oz] of parts) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(ox, 0.015, oz);
      g.add(m);
    }
    return g;
  }

  setHintsEnabled(enabled) {
    this.hintsEnabled = !!enabled;
    if (!this.hintsEnabled) this.clearSelection();
  }

  setDangerEnabled(enabled) {
    this.dangerEnabled = !!enabled;
    if (!this.dangerEnabled) {
      this.hoverDangerRing.visible = false;
      this.clearDangerMarkers();
    }
  }

  setLastMove(lastMove) {
    if (!lastMove) {
      this.lastMoveGroup.visible = false;
      return;
    }
    const pFrom = squareToWorld(lastMove.from.r, lastMove.from.c, 0.007);
    const pTo = squareToWorld(lastMove.to.r, lastMove.to.c, 0.007);
    this.lastFromMesh.position.copy(pFrom);
    this.lastToMesh.position.copy(pTo);
    this.lastMoveGroup.visible = true;
  }

  setCheckSquare(royalPos) {
    if (!royalPos) {
      this.checkGroup.visible = false;
      return;
    }
    const p = squareToWorld(royalPos.r, royalPos.c, 0);
    this.checkGroup.position.set(p.x, 0, p.z);
    this.checkGroup.visible = true;
  }

  clearArray(list) {
    for (const obj of list) {
      this.group.remove(obj);
      obj.traverse?.((c) => {
        if (c.isMesh || c.isLine) {
          c.material?.dispose?.();
        }
      });
    }
    list.length = 0;
  }

  clearDangerMarkers() {
    this.clearArray(this.dangerMarkers);
  }

  clearHover() {
    if (this.ghostMesh) {
      this.group.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    while (this.trajectoryGroup.children.length > 0) {
      const ch = this.trajectoryGroup.children[0];
      this.trajectoryGroup.remove(ch);
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }
    this.hoverDangerRing.visible = false;
  }

  clearSelection() {
    this.selectedRing.visible = false;
    this.clearArray(this.moveMarkers);
    this.clearArray(this.captureMarkers);
    this.clearArray(this.blockerMarkers);
    this.clearArray(this.screenMarkers);
    this.clearArray(this.cannonArcs);
    this.clearDangerMarkers();
    this.clearHover();
    this.activeBlockers = [];
    this.glowMode = { river: false, palaceSide: -1 };
  }

  showSelection(piece, from, analysis, dangerSet) {
    this.clearSelection();
    this.dangerSquares = dangerSet || new Set();

    const origin = squareToWorld(from.r, from.c, 0);
    this.selectedRing.position.set(origin.x, 0, origin.z);
    this.selectedRing.visible = true;

    if (!this.hintsEnabled) return;

    if (piece.type === 'G' || piece.type === 'A') {
      this.glowMode.palaceSide = piece.side;
    }
    if (piece.type === 'E' || piece.type === 'S') {
      this.glowMode.river = true;
    }

    const seenTargets = new Set();
    for (const m of analysis.legalMoves) {
      const k = `${m.to.r},${m.to.c}`;
      if (seenTargets.has(k)) continue;
      seenTargets.add(k);

      const pos = squareToWorld(m.to.r, m.to.c, 0.016);
      if (m.capture) {
        const g = new THREE.Group();
        g.position.copy(pos);
        const outer = new THREE.Mesh(
          this.captureOuterGeo,
          new THREE.MeshBasicMaterial({
            color: 0xe63946,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        outer.rotation.x = -Math.PI / 2;
        const inner = new THREE.Mesh(
          this.captureInnerGeo,
          new THREE.MeshBasicMaterial({
            color: 0xff8c42,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        inner.rotation.x = -Math.PI / 2;
        g.add(outer, inner);
        this.group.add(g);
        this.captureMarkers.push(g);
      } else {
        const g = new THREE.Group();
        g.position.copy(pos);
        const ring = new THREE.Mesh(
          this.discGeo,
          new THREE.MeshBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        const core = new THREE.Mesh(
          this.discCoreGeo,
          new THREE.MeshBasicMaterial({
            color: 0x6ee7b7,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        core.rotation.x = -Math.PI / 2;
        g.add(ring, core);
        this.group.add(g);
        this.moveMarkers.push(g);
      }

      if (this.dangerEnabled && this.dangerSquares.has(k)) {
        const warn = this.createTileFrame(0xf59e0b, 0.92, 0.055, 0.72);
        warn.position.set(pos.x, 0.004, pos.z);
        this.group.add(warn);
        this.dangerMarkers.push(warn);
      }
    }

    this.activeBlockers = analysis.blockers || [];
    for (const blk of this.activeBlockers) {
      const pos = squareToWorld(blk.r, blk.c, 0.36);
      const badge = new THREE.Mesh(
        this.blockerGeo,
        new THREE.MeshBasicMaterial({
          map: this.blockerTex,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      badge.rotation.x = -Math.PI / 2;
      badge.position.copy(pos);
      badge.userData = { blocker: blk };
      this.group.add(badge);
      this.blockerMarkers.push(badge);
    }

    const screenKeys = new Set();
    for (const cs of analysis.cannonScreens || []) {
      const sk = `${cs.screen.r},${cs.screen.c}`;
      if (!screenKeys.has(sk)) {
        screenKeys.add(sk);
        const sp = squareToWorld(cs.screen.r, cs.screen.c, 0.02);
        const sRing = new THREE.Mesh(
          this.screenRingGeo,
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        sRing.rotation.x = -Math.PI / 2;
        sRing.position.copy(sp);
        this.group.add(sRing);
        this.screenMarkers.push(sRing);
      }

      const arc = this.buildTrajectoryMesh(from, cs.target, true, 0xf59e0b, 1.35);
      this.group.add(arc);
      this.cannonArcs.push(arc);
    }
  }

  buildTrajectoryMesh(from, to, isArc, colorHex, arcHeight = 1.15) {
    const start = squareToWorld(from.r, from.c, 0.22);
    const end = squareToWorld(to.r, to.c, 0.22);
    let curve;
    if (isArc) {
      const mid = start.clone().lerp(end, 0.5);
      mid.y += arcHeight;
      curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    } else {
      curve = new THREE.LineCurve3(start, end);
    }
    const pts = curve.getPoints(isArc ? 32 : 16);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineDashedMaterial({
      color: colorHex,
      dashSize: 0.16,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.92,
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    return line;
  }

  showHoverPreview(piece, move) {
    this.clearHover();
    if (!this.hintsEnabled || !piece || !move) return;

    this.ghostMesh = this.pieceFactory.createGhostMesh(piece);
    const dest = squareToWorld(move.to.r, move.to.c, 0.04);
    this.ghostMesh.position.copy(dest);
    this.group.add(this.ghostMesh);

    const isParabolic = move.jump || move.cannonCapture;
    const colorHex = move.capture ? 0xe63946 : 0x38bdf8;
    const arcHeight = move.cannonCapture ? 1.45 : 1.05;
    const line = this.buildTrajectoryMesh(move.from, move.to, isParabolic, colorHex, arcHeight);
    this.trajectoryGroup.add(line);

    const k = `${move.to.r},${move.to.c}`;
    if (this.dangerEnabled && this.dangerSquares.has(k)) {
      this.hoverDangerRing.position.set(dest.x, 0.008, dest.z);
      this.hoverDangerRing.visible = true;
    }
  }

  findBlockerAt(r, c) {
    for (const blk of this.activeBlockers) {
      if (blk.r === r && blk.c === c) return blk;
      if (blk.target && blk.target.r === r && blk.target.c === c) return blk;
      if (blk.targets && blk.targets.some((t) => t.r === r && t.c === c)) return blk;
    }
    return null;
  }

  update(dt) {
    this.time += dt;

    for (const m of this.moveMarkers) {
      m.rotation.y += dt * 1.3;
      const s = 0.94 + Math.sin(this.time * 3.2) * 0.07;
      m.scale.set(s, 1, s);
    }

    for (const m of this.captureMarkers) {
      m.children[1].rotation.z -= dt * 2.2;
      const s = 0.95 + Math.sin(this.time * 5.2) * 0.09;
      m.scale.set(s, 1, s);
    }

    for (const s of this.screenMarkers) {
      const p = 0.96 + Math.sin(this.time * 4.4) * 0.08;
      s.scale.set(p, p, 1);
    }

    for (const b of this.blockerMarkers) {
      b.position.y = 0.36 + Math.sin(this.time * 4.5) * 0.04;
    }

    if (this.ghostMesh) {
      this.ghostMesh.position.y = 0.04 + Math.sin(this.time * 3.8) * 0.035;
    }

    if (this.checkGroup.visible) {
      const pulse = 0.55 + Math.sin(this.time * 6.5) * 0.35;
      this.checkPillar.material.opacity = 0.14 + pulse * 0.22;
      this.checkRing.scale.setScalar(0.95 + pulse * 0.14);
    }

    const riverTarget = this.glowMode.river ? 0.65 + Math.sin(this.time * 4) * 0.2 : 0.22;
    this.boardRefs.riverGlowMat.opacity += (riverTarget - this.boardRefs.riverGlowMat.opacity) * Math.min(1, dt * 8);

    for (let s = 0; s < 2; s++) {
      const pg = this.boardRefs.palaceGroups[s];
      const active = this.glowMode.palaceSide === s;
      const targetEm = active ? 1.35 + Math.sin(this.time * 4.5) * 0.35 : 0.4;
      const targetOp = active ? 0.98 : 0.78;
      pg.userData.lineMat.emissiveIntensity += (targetEm - pg.userData.lineMat.emissiveIntensity) * Math.min(1, dt * 8);
      pg.userData.borderMat.emissiveIntensity += (targetEm - pg.userData.borderMat.emissiveIntensity) * Math.min(1, dt * 8);
      pg.userData.borderMat.opacity += (targetOp - pg.userData.borderMat.opacity) * Math.min(1, dt * 8);
    }
  }
}
