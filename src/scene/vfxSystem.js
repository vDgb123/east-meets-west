import * as THREE from 'three';
import { FACTION } from '../engine/constants.js';

const MAX_PARTICLES = 420;

export class VFXSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.particles = [];
    this.rings = [];
    this.projectiles = [];
    this.pillars = [];
    this.fireworkTimer = 0;
    this.fireworkActive = false;
    this.fireworkFaction = FACTION.CHESS;
    this.shakeIntensity = 0;

    const geo = new THREE.OctahedronGeometry(0.065, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.instanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;
    this.group.add(this.instanced);

    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
    this.hideMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.instanced.setMatrixAt(i, this.hideMatrix);
      this.instanced.setColorAt(i, this.tmpColor.setHex(0xf4d58d));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    this.instanced.instanceColor.needsUpdate = true;
  }

  emitParticle(pos, vel, colorHex, size, life, gravity = 6.5, bounce = true) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push({
      pos: pos.clone(),
      vel: vel.clone(),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      rotVel: new THREE.Vector3(Math.random() * 7, Math.random() * 7, Math.random() * 7),
      color: new THREE.Color(colorHex),
      size,
      life,
      maxLife: life,
      gravity,
      bounce,
    });
  }

  spawnShockwave(pos, colorHex, maxRadius = 1.65, duration = 0.55) {
    const geo = new THREE.RingGeometry(0.2, 0.34, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.03, pos.z);
    this.group.add(mesh);
    this.rings.push({ mesh, age: 0, duration, maxRadius });
  }

  spawnCaptureBurst(worldPos, attackerFaction, victimFaction) {
    const palette =
      attackerFaction === FACTION.CHESS
        ? [0xf4d58d, 0x38bdf8, 0xfff3d1]
        : [0xe63946, 0xf59e0b, 0xff8a3d];
    const shockColor = attackerFaction === FACTION.CHESS ? 0x38bdf8 : 0xe63946;

    this.spawnShockwave(worldPos, shockColor, 1.75, 0.52);
    this.spawnShockwave(worldPos, 0xf4d58d, 1.2, 0.38);

    const origin = new THREE.Vector3(worldPos.x, 0.32, worldPos.z);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      const vy = 1.8 + Math.random() * 4.2;
      const col = palette[i % palette.length];
      this.emitParticle(
        origin,
        new THREE.Vector3(Math.cos(a) * spd, vy, Math.sin(a) * spd),
        col,
        0.7 + Math.random() * 1.15,
        0.55 + Math.random() * 0.45,
        8.8,
        true
      );
    }

    const shardPalette = victimFaction === FACTION.CHESS ? [0xfaf1dc, 0xd9b462] : [0xe9dec8, 0xc82834, 0x2a313c];
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.5;
      const vy = 1.4 + Math.random() * 3.1;
      this.emitParticle(
        new THREE.Vector3(worldPos.x, 0.25, worldPos.z),
        new THREE.Vector3(Math.cos(a) * spd, vy, Math.sin(a) * spd),
        shardPalette[i % shardPalette.length],
        1.1 + Math.random() * 0.9,
        0.75 + Math.random() * 0.4,
        10.5,
        true
      );
    }
    this.triggerShake(0.14);
  }

  spawnCannonProjectile(fromPos, toPos, onImpact) {
    const start = new THREE.Vector3(fromPos.x, 0.35, fromPos.z);
    const end = new THREE.Vector3(toPos.x, 0.3, toPos.z);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 16),
      new THREE.MeshBasicMaterial({
        color: 0xff7b29,
        transparent: true,
        opacity: 0.96,
      })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 14),
      new THREE.MeshBasicMaterial({
        color: 0xe63946,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    orb.add(halo);
    orb.position.copy(start);
    this.group.add(orb);

    this.projectiles.push({
      mesh: orb,
      start,
      end,
      age: 0,
      duration: 0.36,
      arcHeight: 1.85,
      onImpact,
    });
  }

  spawnPromotionPillar(worldPos) {
    const geo = new THREE.CylinderGeometry(0.38, 0.56, 3.6, 32, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4d58d,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(worldPos.x, 1.8, worldPos.z);
    this.group.add(mesh);
    this.pillars.push({ mesh, age: 0, duration: 0.95 });
    this.spawnShockwave(worldPos, 0xf4d58d, 1.9, 0.7);

    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const rad = 0.25 + Math.random() * 0.25;
      this.emitParticle(
        new THREE.Vector3(worldPos.x + Math.cos(a) * rad, 0.1, worldPos.z + Math.sin(a) * rad),
        new THREE.Vector3(Math.cos(a) * 0.4, 2.4 + Math.random() * 2.2, Math.sin(a) * 0.4),
        i % 2 === 0 ? 0xf4d58d : 0xfff5d6,
        0.75 + Math.random() * 0.7,
        0.85 + Math.random() * 0.35,
        -0.8,
        false
      );
    }
  }

  spawnCheckPulse(worldPos) {
    this.spawnShockwave(worldPos, 0xe63946, 2.2, 0.65);
    this.triggerShake(0.24);
  }

  startVictoryCelebration(winnerFaction) {
    this.fireworkActive = true;
    this.fireworkFaction = winnerFaction;
    this.fireworkTimer = 0;
  }

  stopVictoryCelebration() {
    this.fireworkActive = false;
  }

  triggerShake(amount) {
    this.shakeIntensity = Math.max(this.shakeIntensity, amount);
  }

  getShakeOffset() {
    if (this.shakeIntensity <= 0.002) return new THREE.Vector3();
    return new THREE.Vector3(
      (Math.random() - 0.5) * this.shakeIntensity,
      (Math.random() - 0.5) * this.shakeIntensity * 0.6,
      (Math.random() - 0.5) * this.shakeIntensity
    );
  }

  update(dt) {
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.75);
    }

    if (this.fireworkActive) {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.45;
        const bx = (Math.random() - 0.5) * 6.4;
        const bz = (Math.random() - 0.5) * 6.4;
        const by = 2.6 + Math.random() * 1.8;
        const cols =
          this.fireworkFaction === FACTION.CHESS
            ? [0xf4d58d, 0x38bdf8, 0x10b981]
            : [0xf4d58d, 0xe63946, 0xf59e0b];
        for (let i = 0; i < 24; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const spd = 1.4 + Math.random() * 2.4;
          this.emitParticle(
            new THREE.Vector3(bx, by, bz),
            new THREE.Vector3(
              Math.sin(phi) * Math.cos(theta) * spd,
              Math.cos(phi) * spd + 0.8,
              Math.sin(phi) * Math.sin(theta) * spd
            ),
            cols[i % cols.length],
            0.9 + Math.random() * 0.8,
            1.15 + Math.random() * 0.45,
            3.2,
            false
          );
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      const t = Math.min(1, pr.age / pr.duration);
      const pos = pr.start.clone().lerp(pr.end, t);
      pos.y += Math.sin(t * Math.PI) * pr.arcHeight;
      pr.mesh.position.copy(pos);

      this.emitParticle(
        pos,
        new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.8, (Math.random() - 0.5) * 0.8),
        Math.random() > 0.5 ? 0xf59e0b : 0xe63946,
        0.75,
        0.25,
        1.5,
        false
      );

      if (t >= 1) {
        this.group.remove(pr.mesh);
        pr.mesh.traverse((o) => {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        });
        this.projectiles.splice(i, 1);
        pr.onImpact?.();
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const s = 0.6 + ease * r.maxRadius * 3.1;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.group.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.age += dt;
      const t = Math.min(1, p.age / p.duration);
      p.mesh.rotation.y += dt * 3.2;
      p.mesh.material.opacity = Math.sin(t * Math.PI) * 0.65;
      const s = 1 + t * 0.45;
      p.mesh.scale.set(s, 1, s);
      if (t >= 1) {
        this.group.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.pillars.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.pos.addScaledVector(pt.vel, dt);
      if (pt.bounce && pt.pos.y < 0.05) {
        pt.pos.y = 0.05;
        pt.vel.y = Math.abs(pt.vel.y) * 0.35;
        pt.vel.x *= 0.72;
        pt.vel.z *= 0.72;
      }
      pt.rot.x += pt.rotVel.x * dt;
      pt.rot.y += pt.rotVel.y * dt;
      pt.rot.z += pt.rotVel.z * dt;
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (i < this.particles.length) {
        const pt = this.particles[i];
        const ratio = pt.life / pt.maxLife;
        const sc = pt.size * Math.min(1, ratio * 1.4);
        this.dummy.position.copy(pt.pos);
        this.dummy.rotation.copy(pt.rot);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        this.instanced.setColorAt(i, pt.color);
      } else {
        this.instanced.setMatrixAt(i, this.hideMatrix);
      }
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
  }
}
