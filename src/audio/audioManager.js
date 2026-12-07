const SFX_MANIFEST = {
  move_chess: { src: './assets/audio/move_chess.mp3', gain: 0.72 },
  move_xiangqi: { src: './assets/audio/move_xiangqi.mp3', gain: 0.78 },
  capture: { src: './assets/audio/capture.mp3', gain: 0.85 },
  cannon_fire: { src: './assets/audio/cannon_fire.mp3', gain: 0.85 },
  horse_move: { src: './assets/audio/horse_move.mp3', gain: 0.72 },
  check: { src: './assets/audio/check.mp3', gain: 0.9 },
  illegal: { src: './assets/audio/illegal.mp3', gain: 0.6 },
  victory: { src: './assets/audio/victory.mp3', gain: 0.82 },
  defeat: { src: './assets/audio/defeat.mp3', gain: 0.8 },
  ui_click: { src: './assets/audio/ui_click.mp3', gain: 0.45 },
  ui_hover: { src: './assets/audio/ui_hover.mp3', gain: 0.25 },
};

const MAX_ACTIVE_PER_KEY = 3;

export class AudioManager {
  constructor(settings = {}) {
    this.master = settings.masterVolume ?? 0.8;
    this.sfxVolume = settings.sfxVolume ?? 0.85;
    this.bgmVolume = settings.bgmVolume ?? 0.35;
    this.muted = !!settings.muted;
    this.bgmEnabled = settings.bgmEnabled ?? true;
    this.unlocked = false;
    this.ctx = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.activeCount = new Map();
    this.lastHover = 0;
    this.bgm = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  ensureBgm() {
    if (this.bgm) return this.bgm;
    const el = new Audio();
    el.preload = 'metadata';
    el.loop = true;
    el.src = './assets/audio/bgm_ambient.mp3';
    this.bgm = el;
    this.syncBgmVolume();
    return el;
  }

  loadBuffer(key) {
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key));
    if (this.loading.has(key)) return this.loading.get(key);
    const cfg = SFX_MANIFEST[key];
    const ctx = this.ensureContext();
    if (!cfg || !ctx) return Promise.resolve(null);

    const p = fetch(cfg.src)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (buf) this.buffers.set(key, buf);
        this.loading.delete(key);
        return buf;
      })
      .catch(() => {
        this.loading.delete(key);
        return null;
      });
    this.loading.set(key, p);
    return p;
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.ensureContext();
    if (this.bgmEnabled && !this.muted) {
      this.startBgm();
    }
  }

  startBgm() {
    if (!this.unlocked || !this.bgmEnabled || this.muted) return;
    const bgm = this.ensureBgm();
    this.syncBgmVolume();
    if (bgm.paused) {
      bgm.play().catch(() => {});
    }
  }

  stopBgm() {
    if (this.bgm && !this.bgm.paused) this.bgm.pause();
  }

  syncBgmVolume() {
    if (!this.bgm) return;
    this.bgm.volume = this.muted || !this.bgmEnabled ? 0 : Math.max(0, Math.min(1, this.master * this.bgmVolume));
  }

  setMaster(v) {
    this.master = Math.max(0, Math.min(1, v));
    this.syncBgmVolume();
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
  }

  setBgmVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    this.syncBgmVolume();
  }

  setMuted(m) {
    this.muted = !!m;
    this.syncBgmVolume();
    if (this.muted) this.stopBgm();
    else if (this.bgmEnabled) this.startBgm();
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = !!enabled;
    this.syncBgmVolume();
    if (this.bgmEnabled && !this.muted) this.startBgm();
    else this.stopBgm();
  }

  playBuffer(key, buffer) {
    const ctx = this.ctx;
    const cfg = SFX_MANIFEST[key];
    if (!ctx || !buffer || !cfg || this.muted) return;
    const current = this.activeCount.get(key) || 0;
    if (current >= MAX_ACTIVE_PER_KEY) return;

    const src = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    src.buffer = buffer;
    gainNode.gain.value = Math.max(0, Math.min(1, this.master * this.sfxVolume * cfg.gain));
    src.connect(gainNode);
    gainNode.connect(ctx.destination);
    this.activeCount.set(key, current + 1);
    src.onended = () => {
      this.activeCount.set(key, Math.max(0, (this.activeCount.get(key) || 1) - 1));
    };
    try {
      src.start(0);
    } catch {}
  }

  play(key) {
    if (!this.unlocked || this.muted || this.master <= 0.001 || this.sfxVolume <= 0.001) return;
    if (!SFX_MANIFEST[key]) return;
    if (key === 'ui_hover') {
      const now = performance.now();
      if (now - this.lastHover < 70) return;
      this.lastHover = now;
    }
    this.ensureContext();
    const cached = this.buffers.get(key);
    if (cached) {
      this.playBuffer(key, cached);
    } else {
      this.loadBuffer(key).then((buf) => {
        if (buf) this.playBuffer(key, buf);
      });
    }
  }
}
