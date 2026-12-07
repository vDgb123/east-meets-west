import { FACTION, MATCHUPS } from './engine/constants.js';
import {
  createInitialState,
  getPieceAnalysis,
  getDangerSquares,
  applyMove,
  isPromotionMove,
  serializeSnapshot,
  deserializeSnapshot,
  stateHash,
  reconstructStateAtPly,
} from './engine/rules.js';
import { AudioManager } from './audio/audioManager.js';
import { SceneManager } from './scene/sceneManager.js';
import { OnlineManager } from './net/onlineManager.js';
import { UIManager } from './ui/uiManager.js';

const SETTINGS_KEY = 'emw_hybrid_settings_v1';

const DEFAULT_SETTINGS = {
  playerName: 'Kỳ Thủ',
  masterVolume: 0.8,
  sfxVolume: 0.85,
  bgmVolume: 0.35,
  muted: false,
  bgmEnabled: true,
  quality: 'high',
  cameraMode: 'tactical',
  hintsEnabled: true,
  dangerEnabled: false,
  autoFlip: true,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

class EastMeetsWestApp {
  constructor() {
    this.settings = loadSettings();
    this.audio = new AudioManager(this.settings);
    this.state = createInitialState({ matchup: 'chess_vs_xiangqi' });
    this.initialOptions = { matchup: 'chess_vs_xiangqi', stalemateRule: 'xiangqi_loss' };

    this.mode = 'ai';
    this.matchActive = false;
    this.humanSide = 0;
    this.aiDifficulty = 'medium';
    this.perspectiveSide = 0;
    this.playerNames = ['Kỳ Thủ', 'AI Chiến Thuật'];
    this.timeControl = 600;
    this.clocks = [600, 600];
    this.lastClockTick = performance.now();

    this.selected = null;
    this.analysis = null;
    this.dangerSet = new Set();
    this.pendingPromo = null;

    this.replayActive = false;
    this.replayPly = 0;

    this.aiWorker = null;
    this.aiReqId = 0;
    this.aiThinking = false;

    this.onlineConfig = {
      matchup: 'chess_vs_xiangqi',
      hostSide: '0',
      timeControl: 600,
      stalemateRule: 'xiangqi_loss',
      hintsEnabled: true,
    };
    this.onlinePeerName = '';
    this.onlineGuestReady = false;
    this.pendingRequest = null;

    this.ui = new UIManager(this.createUIHandlers(), this.audio);
    this.ui.applySavedSettings(this.settings);
    this.ui.setCameraLabel(this.settings.cameraMode);

    this.scene = new SceneManager(document.getElementById('game-canvas'), {
      onClickSquare: (sq) => this.handleSquareClick(sq),
      onHoverSquare: (sq, x, y) => this.handleSquareHover(sq, x, y),
      onHoverMove: (sq, x, y) => this.handleSquareHoverMove(sq, x, y),
    });

    this.online = new OnlineManager(this.createOnlineHandlers());

    this.initWorker();
    this.bindGlobalShortcuts();
    this.startClockLoop();
    this.boot();
  }

  async boot() {
    this.ui.setLoadingProgress(35, 'Đang nạp mô hình Staunton 3D & thư pháp Hán...');
    this.scene.setQuality(this.settings.quality);
    this.scene.setCameraMode(this.settings.cameraMode, true);
    this.scene.preview.setHintsEnabled(this.settings.hintsEnabled);
    this.scene.preview.setDangerEnabled(this.settings.dangerEnabled);

    await this.scene.init();
    this.ui.setLoadingProgress(95, 'Khởi tạo bàn cờ cẩm thạch 8×8...');
    this.scene.syncBoardFromState(this.state);

    setTimeout(() => {
      this.ui.setLoadingProgress(100, 'Sẵn sàng!');
      this.ui.hideLoading();
      this.checkUrlRoomParam();
    }, 240);
  }

  initWorker() {
    try {
      this.aiWorker = new Worker('./src/workers/ai.worker.js', { type: 'module' });
      this.aiWorker.onmessage = (e) => {
        const { id, move } = e.data;
        if (id !== this.aiReqId) return;
        this.aiThinking = false;
        if (move && this.matchActive && this.mode === 'ai' && this.state.status === 'playing' && this.state.turn !== this.humanSide) {
          this.commitMove(move);
        }
      };
    } catch {
      this.aiWorker = null;
    }
  }

  checkUrlRoomParam() {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room && room.trim().length >= 4) {
      this.joinOnlineRoom(room.trim());
    }
  }

  createUIHandlers() {
    return {
      onPlayerNameChange: (name) => {
        this.settings.playerName = name;
        saveSettings(this.settings);
      },
      onStartAI: (cfg) => this.startAIMatch(cfg),
      onStartLocal: (cfg) => this.startLocalMatch(cfg),
      onCreateRoom: () => this.createOnlineRoom(),
      onQuickMatch: () => this.startQuickMatch(),
      onJoinRoom: (code) => this.joinOnlineRoom(code),
      onRefreshRooms: () => this.online.refreshPublicRooms(),
      onLeaveRoom: () => this.leaveOnlineRoom(),
      onCopyInvite: () => this.copyInviteLink(),
      onToggleReady: () => this.toggleGuestReady(),
      onStagingConfigChange: (cfg) => this.updateStagingConfig(cfg),
      onStartOnline: () => this.hostStartOnlineMatch(),
      onCycleCamera: () => this.cycleCamera(),
      onFlipBoard: () => this.flipBoard(),
      onToggleHints: () => this.toggleHints(),
      onToggleDanger: () => this.toggleDanger(),
      onAudioChange: (patch) => this.updateAudioSettings(patch),
      onQualityChange: (q) => {
        this.settings.quality = q;
        saveSettings(this.settings);
        this.scene.setQuality(q);
      },
      onDefaultCameraChange: (cam) => {
        this.settings.cameraMode = cam;
        saveSettings(this.settings);
        this.scene.setCameraMode(cam);
        this.ui.setCameraLabel(cam);
      },
      onAutoFlipChange: (v) => {
        this.settings.autoFlip = v;
        saveSettings(this.settings);
      },
      onUndo: () => this.handleUndoAction(),
      onDraw: () => this.handleDrawAction(),
      onResign: () => this.handleResignAction(),
      onRequestDecision: (accept) => this.handleIncomingDecision(accept),
      onSendChat: (text) => this.sendChatMessage(text),
      onPromotionPick: (promo) => this.completePromotion(promo),
      onRematch: (swap) => this.handleRematch(swap),
      onEnterReplay: () => this.enterReplay(),
      onExitReplay: () => this.exitReplay(),
      onReplayJump: (dir) => this.stepReplay(dir),
      onHistoryClick: (ply) => {
        if (this.state.status !== 'playing' || this.replayActive) {
          this.enterReplay(ply);
        }
      },
    };
  }

  createOnlineHandlers() {
    return {
      onRoomCreated: (code) => {
        this.onlinePeerName = '';
        this.onlineGuestReady = false;
        this.renderStaging(`Phòng ${code} đã tạo — chia sẻ mã hoặc link mời`);
      },
      onStatus: (text) => {
        if (!document.getElementById('staging-overlay').classList.contains('hidden')) {
          this.ui.el['staging-status'].textContent = text;
        }
      },
      onError: (msg) => {
        this.ui.toast(msg, 'error');
        this.ui.hideStaging();
        this.ui.showLobby(this.matchActive);
      },
      onPublicRooms: (rooms) => this.ui.renderPublicRooms(rooms),
      onPing: (ms) => this.ui.setOnlineHud(true, ms),
      onPeerConnected: ({ name }) => {
        this.onlinePeerName = name || 'Đối Thủ';
        this.ui.toast(`${this.onlinePeerName} đã kết nối!`, 'success');
        if (this.online.role === 'host') {
          this.onlineGuestReady = false;
          this.sendStagingSync();
          this.renderStaging(`${this.onlinePeerName} đã vào phòng`);
        } else {
          this.online.send({ type: 'hello', name: this.settings.playerName });
          this.renderStaging('Đã kết nối chủ phòng — bấm Sẵn Sàng!');
        }
      },
      onPeerDisconnected: (reason) => {
        this.ui.toast(reason || 'Đối thủ đã ngắt kết nối', 'error');
        if (!this.matchActive) {
          this.onlinePeerName = '';
          this.onlineGuestReady = false;
          if (this.online.role === 'host') {
            this.renderStaging('Đối thủ đã rời phòng — đang chờ người mới...');
          } else {
            this.ui.hideStaging();
            this.ui.showLobby(false);
          }
        }
      },
      onMessage: (msg) => this.handleOnlineMessage(msg),
    };
  }

  bindGlobalShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
      this.audio.unlock();
      const k = e.key.toLowerCase();
      if (k === 'c') this.cycleCamera();
      else if (k === 'f') this.flipBoard();
      else if (k === 'h') this.toggleHints();
      else if (k === 'd') this.toggleDanger();
      else if (k === 'escape') {
        this.clearSelection();
        this.ui.hideTooltip();
      } else if (this.replayActive && e.key === 'ArrowLeft') {
        this.stepReplay('prev');
      } else if (this.replayActive && e.key === 'ArrowRight') {
        this.stepReplay('next');
      }
    });
  }

  startClockLoop() {
    setInterval(() => {
      const now = performance.now();
      const dt = (now - this.lastClockTick) / 1000;
      this.lastClockTick = now;

      if (!this.matchActive || this.replayActive || this.state.status !== 'playing' || this.timeControl <= 0) return;
      const side = this.state.turn;
      if (this.clocks[side] === null) return;
      this.clocks[side] = Math.max(0, this.clocks[side] - dt);
      this.ui.updateClocks(this.clocks, this.perspectiveSide);

      if (this.clocks[side] <= 0) {
        if (this.mode !== 'online' || this.online.role === 'host') {
          this.finishBySpecialEnd('timeout', 1 - side, 'Hết thời gian (Timeout)');
          if (this.mode === 'online') {
            this.online.send({
              type: 'match_end',
              status: 'timeout',
              winner: 1 - side,
              reason: 'Hết thời gian (Timeout)',
            });
          }
        }
      }
    }, 100);
  }

  startAIMatch(cfg) {
    this.online.disconnect(true);
    this.mode = 'ai';
    this.humanSide = cfg.humanSide;
    this.aiDifficulty = cfg.difficulty;
    this.timeControl = cfg.timeControl;
    this.initialOptions = { matchup: cfg.matchup, stalemateRule: cfg.stalemateRule };
    const aiLabel = cfg.difficulty === 'hard' ? 'AI Đại Kiện Tướng' : cfg.difficulty === 'easy' ? 'AI Tập Luyện' : 'AI Chiến Thuật';
    this.playerNames = cfg.humanSide === 0 ? [this.settings.playerName, aiLabel] : [aiLabel, this.settings.playerName];
    this.perspectiveSide = cfg.humanSide;
    this.ui.setOnlineHud(false);
    this.beginFreshGame();
    if (this.state.turn !== this.humanSide) {
      this.scheduleAIMove();
    }
  }

  startLocalMatch(cfg) {
    this.online.disconnect(true);
    this.mode = 'local';
    this.timeControl = cfg.timeControl;
    this.settings.autoFlip = cfg.autoFlip;
    saveSettings(this.settings);
    this.ui.el['opt-auto-flip'].checked = cfg.autoFlip;
    this.initialOptions = { matchup: cfg.matchup, stalemateRule: cfg.stalemateRule };
    this.playerNames = ['Người Chơi 1', 'Người Chơi 2'];
    this.perspectiveSide = 0;
    this.ui.setOnlineHud(false);
    this.beginFreshGame();
  }

  beginFreshGame() {
    this.aiReqId++;
    this.aiThinking = false;
    this.replayActive = false;
    this.pendingPromo = null;
    this.pendingRequest = null;
    this.state = createInitialState(this.initialOptions);
    this.clocks = this.timeControl > 0 ? [this.timeControl, this.timeControl] : [null, null];
    this.lastClockTick = performance.now();
    this.matchActive = true;

    this.clearSelection();
    this.ui.hideLobby();
    this.ui.hideStaging();
    this.ui.hideGameOver();
    this.ui.hideReplayBar();
    this.ui.hideIncomingRequest();
    this.scene.setPerspectiveSide(this.perspectiveSide);
    this.scene.syncBoardFromState(this.state);
    this.refreshUI();
    this.audio.unlock();
  }

  refreshUI() {
    this.ui.updateHud(this.state, this.perspectiveSide, this.playerNames, this.clocks);
    this.ui.renderHistory(this.state.history, this.replayActive ? this.replayPly : this.state.history.length);
  }

  canLocalActNow() {
    if (!this.matchActive || this.replayActive || this.state.status !== 'playing' || this.pendingPromo) return false;
    if (this.mode === 'ai') return this.state.turn === this.humanSide && !this.aiThinking;
    if (this.mode === 'online') return this.state.turn === this.humanSide && this.online.connected;
    return true;
  }

  clearSelection() {
    this.selected = null;
    this.analysis = null;
    this.scene.setSelectedPiece(null);
    this.scene.preview.clearSelection();
    this.ui.hideTooltip();
  }

  handleSquareClick(sq) {
    this.audio.unlock();
    if (!this.canLocalActNow()) return;

    const clickedPiece = this.state.board[sq.r][sq.c];

    if (this.selected) {
      if (this.selected.r === sq.r && this.selected.c === sq.c) {
        this.clearSelection();
        return;
      }

      const matchMove = this.analysis?.legalMoves.find((m) => m.to.r === sq.r && m.to.c === sq.c);
      if (matchMove) {
        if (isPromotionMove(this.state, this.selected, sq)) {
          this.pendingPromo = { from: { ...this.selected }, to: { ...sq } };
          this.ui.showPromotionModal();
          return;
        }
        this.submitPlayerMove({ from: { ...this.selected }, to: { ...sq } });
        return;
      }

      const illegalKey = `${sq.r},${sq.c}`;
      const illegalReason = this.analysis?.illegalReasons.get(illegalKey);
      if (illegalReason === 'flying_general') {
        this.audio.play('illegal');
        this.ui.toast('Bất hợp lệ: Không được gây Lộ Mặt Tướng (Flying General)!', 'error');
        return;
      }
      if (illegalReason === 'self_check') {
        this.audio.play('illegal');
        this.ui.toast('Bất hợp lệ: Không được để Vua / Tướng rơi vào thế bị chiếu!', 'error');
        return;
      }

      const blk = this.scene.preview.findBlockerAt(sq.r, sq.c);
      if (blk) {
        this.audio.play('illegal');
        this.ui.toast(`Bất hợp lệ: ${blk.label}!`, 'error');
        return;
      }
    }

    if (clickedPiece && clickedPiece.side === this.state.turn) {
      this.selected = { r: sq.r, c: sq.c };
      this.analysis = getPieceAnalysis(this.state, sq.r, sq.c);
      this.dangerSet = getDangerSquares(this.state, this.state.turn);
      this.scene.setSelectedPiece(clickedPiece.id);
      this.scene.preview.showSelection(clickedPiece, this.selected, this.analysis, this.dangerSet);
      this.audio.play('ui_click');
      return;
    }

    if (this.selected) {
      this.audio.play('illegal');
      this.clearSelection();
    }
  }

  handleSquareHover(sq, clientX, clientY) {
    if (!this.selected || !this.analysis || !sq) {
      this.scene.preview.clearHover();
      this.ui.hideTooltip();
      return;
    }

    const piece = this.state.board[this.selected.r][this.selected.c];
    const matchMove = this.analysis.legalMoves.find((m) => m.to.r === sq.r && m.to.c === sq.c);
    if (matchMove && piece) {
      this.scene.preview.showHoverPreview(piece, matchMove);
      if (this.settings.dangerEnabled && this.dangerSet.has(`${sq.r},${sq.c}`)) {
        const pt = this.scene.projectSquareToScreen(sq.r, sq.c, 0.7);
        this.ui.showTooltip('⚠ Ô đang nằm trong tầm kiểm soát đối thủ', pt.x, pt.y, true);
      } else {
        this.ui.hideTooltip();
      }
      return;
    }

    this.scene.preview.clearHover();
    const blk = this.scene.preview.findBlockerAt(sq.r, sq.c);
    if (blk) {
      const pt = this.scene.projectSquareToScreen(blk.r, blk.c, 0.55);
      this.ui.showTooltip(`✕ ${blk.label}`, pt.x, pt.y, false);
    } else {
      const reason = this.analysis.illegalReasons.get(`${sq.r},${sq.c}`);
      if (reason === 'flying_general') {
        this.ui.showTooltip('✕ Cấm Lộ Mặt Tướng', clientX, clientY, false);
      } else if (reason === 'self_check') {
        this.ui.showTooltip('✕ Tự để bị chiếu', clientX, clientY, false);
      } else {
        this.ui.hideTooltip();
      }
    }
  }

  handleSquareHoverMove(sq, clientX, clientY) {
    if (!this.selected || !this.analysis || !sq) return;
    const reason = this.analysis.illegalReasons.get(`${sq.r},${sq.c}`);
    if (reason === 'flying_general' || reason === 'self_check') {
      this.ui.showTooltip(reason === 'flying_general' ? '✕ Cấm Lộ Mặt Tướng' : '✕ Tự để bị chiếu', clientX, clientY, false);
    }
  }

  completePromotion(promo) {
    if (!this.pendingPromo) return;
    const move = { ...this.pendingPromo, promotion: promo };
    this.pendingPromo = null;
    this.ui.hidePromotionModal();
    this.submitPlayerMove(move);
  }

  submitPlayerMove(move) {
    if (this.mode === 'online') {
      if (this.online.role === 'host') {
        const record = this.commitMove(move);
        if (record) {
          this.online.send({
            type: 'move_ack',
            move: { from: move.from, to: move.to, promotion: move.promotion || null },
            clocks: [...this.clocks],
            hash: record.hash,
          });
        }
      } else {
        this.clearSelection();
        this.online.send({
          type: 'move_req',
          move: { from: move.from, to: move.to, promotion: move.promotion || null },
          sentAt: Date.now(),
        });
      }
      return;
    }

    const record = this.commitMove(move);
    if (!record) return;

    if (this.mode === 'ai' && this.state.status === 'playing' && this.state.turn !== this.humanSide) {
      this.scheduleAIMove();
    } else if (this.mode === 'local' && this.state.status === 'playing' && this.settings.autoFlip) {
      setTimeout(() => {
        if (this.mode === 'local' && this.state.status === 'playing') {
          this.perspectiveSide = this.state.turn;
          this.scene.setPerspectiveSide(this.perspectiveSide);
          this.refreshUI();
        }
      }, 420);
    }
  }

  commitMove(rawMove) {
    const next = applyMove(this.state, rawMove);
    if (!next) {
      this.audio.play('illegal');
      return null;
    }

    this.state = next;
    const record = next.lastMove;
    this.clearSelection();
    this.scene.animateMove(record, next, this.audio);
    this.refreshUI();

    if (record.isCheckmate) {
      this.ui.showCheckBanner(true);
      this.onMatchEnded();
    } else if (record.inCheck) {
      this.ui.showCheckBanner(false);
    } else if (next.status !== 'playing') {
      this.onMatchEnded();
    }

    return record;
  }

  scheduleAIMove() {
    this.aiThinking = true;
    const reqId = ++this.aiReqId;
    const snapshot = this.state;
    const delayStart = performance.now();

    const finishWithMove = (move) => {
      if (reqId !== this.aiReqId) return;
      const elapsed = performance.now() - delayStart;
      const wait = Math.max(0, 380 - elapsed);
      setTimeout(() => {
        if (reqId !== this.aiReqId) return;
        this.aiThinking = false;
        if (move && this.matchActive && this.state.status === 'playing') {
          this.commitMove(move);
        }
      }, wait);
    };

    if (this.aiWorker) {
      const prevHandler = this.aiWorker.onmessage;
      this.aiWorker.onmessage = (e) => {
        if (e.data.id === reqId) {
          finishWithMove(e.data.move);
        } else {
          prevHandler?.(e);
        }
      };
      this.aiWorker.postMessage({ id: reqId, state: snapshot, difficulty: this.aiDifficulty });
    } else {
      import('./engine/ai.js').then(({ computeBestMove }) => {
        finishWithMove(computeBestMove(snapshot, this.aiDifficulty));
      });
    }
  }

  finishBySpecialEnd(status, winner, reason) {
    if (this.state.status !== 'playing') return;
    this.aiReqId++;
    this.aiThinking = false;
    this.state.status = status;
    this.state.winner = winner;
    this.state.endReason = reason;
    this.clearSelection();
    this.refreshUI();
    this.onMatchEnded();
  }

  onMatchEnded() {
    const win = this.state.winner;
    setTimeout(() => {
      if (win === null) {
        this.audio.play('victory');
      } else if (this.mode === 'local' || win === this.humanSide) {
        this.audio.play('victory');
      } else {
        this.audio.play('defeat');
      }
      this.ui.showGameOver(this.state, this.playerNames, this.mode === 'online');
    }, this.state.status === 'checkmate' ? 1150 : 350);
  }

  cycleCamera() {
    const order = ['tactical', 'topdown', 'cinematic'];
    const idx = (order.indexOf(this.scene.cameraMode) + 1) % order.length;
    const next = order[idx];
    this.scene.setCameraMode(next);
    this.ui.setCameraLabel(next);
    this.settings.cameraMode = next;
    saveSettings(this.settings);
    this.ui.el['opt-default-cam'].value = next;
  }

  flipBoard() {
    this.perspectiveSide = 1 - this.perspectiveSide;
    this.scene.setPerspectiveSide(this.perspectiveSide);
    this.refreshUI();
  }

  toggleHints() {
    this.settings.hintsEnabled = !this.settings.hintsEnabled;
    saveSettings(this.settings);
    this.scene.preview.setHintsEnabled(this.settings.hintsEnabled);
    this.ui.setHintsActive(this.settings.hintsEnabled);
    if (!this.settings.hintsEnabled) this.clearSelection();
  }

  toggleDanger() {
    this.settings.dangerEnabled = !this.settings.dangerEnabled;
    saveSettings(this.settings);
    this.scene.preview.setDangerEnabled(this.settings.dangerEnabled);
    this.ui.setDangerActive(this.settings.dangerEnabled);
    if (this.selected && this.analysis) {
      const p = this.state.board[this.selected.r][this.selected.c];
      if (p) this.scene.preview.showSelection(p, this.selected, this.analysis, this.dangerSet);
    }
  }

  updateAudioSettings(patch) {
    Object.assign(this.settings, patch);
    saveSettings(this.settings);
    if ('muted' in patch) this.audio.setMuted(patch.muted);
    if ('bgmEnabled' in patch) this.audio.setBgmEnabled(patch.bgmEnabled);
    if ('masterVolume' in patch) this.audio.setMaster(patch.masterVolume);
    if ('sfxVolume' in patch) this.audio.setSfxVolume(patch.sfxVolume);
    if ('bgmVolume' in patch) this.audio.setBgmVolume(patch.bgmVolume);
  }

  handleUndoAction() {
    if (!this.matchActive || this.replayActive || this.state.status !== 'playing' || this.state.history.length === 0) {
      this.ui.toast('Chưa có nước đi nào để hoàn tác', 'info');
      return;
    }

    if (this.mode === 'online') {
      this.online.send({ type: 'undo_req', fromName: this.settings.playerName });
      this.ui.toast('Đã gửi yêu cầu xin đi lại cho đối thủ...', 'info');
      return;
    }

    this.aiReqId++;
    this.aiThinking = false;
    const pliesBack = this.mode === 'ai' && this.state.turn === this.humanSide && this.state.history.length >= 2 ? 2 : 1;
    const targetPly = Math.max(0, this.state.history.length - pliesBack);
    this.state = reconstructStateAtPly(this.initialOptions, this.state.history, targetPly);
    this.clearSelection();
    this.scene.syncBoardFromState(this.state);
    this.refreshUI();
    this.ui.toast('Đã hoàn tác nước đi', 'success');
  }

  handleDrawAction() {
    if (!this.matchActive || this.state.status !== 'playing') return;
    if (this.mode === 'online') {
      this.online.send({ type: 'draw_offer', fromName: this.settings.playerName });
      this.ui.toast('Đã gửi lời mời cầu hòa...', 'info');
    } else {
      this.finishBySpecialEnd('draw_agreement', null, 'Thỏa thuận hòa cờ');
    }
  }

  handleResignAction() {
    if (!this.matchActive || this.state.status !== 'playing') return;
    const loserSide = this.mode === 'local' ? this.state.turn : this.humanSide;
    const winner = 1 - loserSide;
    const reason = `${this.playerNames[loserSide]} đầu hàng`;
    this.finishBySpecialEnd('resign', winner, reason);
    if (this.mode === 'online') {
      this.online.send({ type: 'match_end', status: 'resign', winner, reason });
    }
  }

  handleRematch(swapSides) {
    if (this.mode === 'online') {
      this.online.send({ type: 'rematch_req', swap: swapSides, fromName: this.settings.playerName });
      this.ui.toast(swapSides ? 'Đã gửi lời mời đổi phe & tái đấu...' : 'Đã gửi lời mời tái đấu...', 'info');
      return;
    }

    if (swapSides) {
      if (this.mode === 'ai') {
        this.humanSide = 1 - this.humanSide;
        this.perspectiveSide = this.humanSide;
        this.playerNames = [this.playerNames[1], this.playerNames[0]];
      } else {
        this.playerNames = [this.playerNames[1], this.playerNames[0]];
      }
    }
    this.beginFreshGame();
    if (this.mode === 'ai' && this.state.turn !== this.humanSide) {
      this.scheduleAIMove();
    }
  }

  enterReplay(startPly = null) {
    this.ui.hideGameOver();
    this.replayActive = true;
    this.replayPly = startPly === null ? this.state.history.length : Math.max(0, Math.min(startPly, this.state.history.length));
    this.renderReplayPly();
  }

  exitReplay() {
    this.replayActive = false;
    this.ui.hideReplayBar();
    this.scene.syncBoardFromState(this.state);
    this.refreshUI();
  }

  stepReplay(dir) {
    if (!this.replayActive) return;
    const total = this.state.history.length;
    if (dir === 'first') this.replayPly = 0;
    else if (dir === 'prev') this.replayPly = Math.max(0, this.replayPly - 1);
    else if (dir === 'next') this.replayPly = Math.min(total, this.replayPly + 1);
    else if (dir === 'last') this.replayPly = total;
    this.renderReplayPly();
  }

  renderReplayPly() {
    const snap = reconstructStateAtPly(this.initialOptions, this.state.history, this.replayPly);
    this.clearSelection();
    this.scene.syncBoardFromState(snap);
    this.ui.updateHud(snap, this.perspectiveSide, this.playerNames, this.clocks);
    this.ui.renderHistory(this.state.history, this.replayPly);
    this.ui.showReplayBar(this.replayPly, this.state.history.length);
  }

  createOnlineRoom() {
    this.mode = 'online';
    this.online.createRoom(this.settings.playerName, true, this.onlineConfig);
  }

  startQuickMatch() {
    this.mode = 'online';
    this.ui.toast('Đang tìm đối thủ ghép trận nhanh...', 'info');
    this.online.quickMatch(this.settings.playerName, this.onlineConfig);
  }

  joinOnlineRoom(code) {
    this.mode = 'online';
    this.onlinePeerName = '';
    this.onlineGuestReady = false;
    this.online.joinRoom(code, this.settings.playerName);
    this.renderStaging(`Đang kết nối tới phòng ${code.toUpperCase()}...`);
  }

  leaveOnlineRoom() {
    this.online.disconnect(false);
    this.ui.hideStaging();
    this.ui.setOnlineHud(false);
    this.ui.showLobby(this.matchActive && this.mode !== 'online');
  }

  copyInviteLink() {
    const url = this.online.getInviteUrl();
    navigator.clipboard?.writeText(url).then(
      () => this.ui.toast(`Đã sao chép link mời phòng ${this.online.roomCode}!`, 'success'),
      () => this.ui.toast(`Mã phòng: ${this.online.roomCode}`, 'info')
    );
  }

  renderStaging(statusText) {
    const isHost = this.online.role === 'host';
    const hostName = isHost ? this.settings.playerName : this.onlinePeerName || 'Chủ phòng';
    const guestName = isHost ? this.onlinePeerName : this.settings.playerName;
    this.ui.showStaging(isHost, this.online.roomCode, hostName, guestName, this.onlineGuestReady, this.onlineConfig, statusText);
  }

  updateStagingConfig(cfg) {
    if (this.online.role !== 'host') return;
    this.onlineConfig = { ...this.onlineConfig, ...cfg };
    this.online.staging = { ...this.onlineConfig };
    this.sendStagingSync();
    this.renderStaging(this.onlinePeerName ? `${this.onlinePeerName} đang ở trong phòng` : 'Đang chờ đối thủ...');
  }

  toggleGuestReady() {
    if (this.online.role !== 'guest' || !this.online.connected) return;
    this.onlineGuestReady = !this.onlineGuestReady;
    this.online.send({ type: 'guest_ready', ready: this.onlineGuestReady, name: this.settings.playerName });
    this.renderStaging(this.onlineGuestReady ? 'Đã sẵn sàng — chờ chủ phòng bắt đầu!' : 'Bấm Sẵn Sàng khi bạn đã chuẩn bị');
  }

  sendStagingSync() {
    this.online.send({
      type: 'staging_sync',
      hostName: this.settings.playerName,
      guestReady: this.onlineGuestReady,
      config: this.onlineConfig,
    });
  }

  hostStartOnlineMatch(overrideHostSide = null) {
    if (this.online.role !== 'host' || !this.online.connected) return;
    let hostSide = overrideHostSide;
    if (hostSide === null) {
      hostSide =
        this.onlineConfig.hostSide === 'random'
          ? Math.random() < 0.5
            ? 0
            : 1
          : Number(this.onlineConfig.hostSide);
    }

    this.mode = 'online';
    this.humanSide = hostSide;
    this.perspectiveSide = hostSide;
    this.timeControl = this.onlineConfig.timeControl;
    this.initialOptions = {
      matchup: this.onlineConfig.matchup,
      stalemateRule: this.onlineConfig.stalemateRule,
    };
    this.playerNames = hostSide === 0 ? [this.settings.playerName, this.onlinePeerName] : [this.onlinePeerName, this.settings.playerName];

    this.scene.preview.setHintsEnabled(this.onlineConfig.hintsEnabled);
    this.ui.setHintsActive(this.onlineConfig.hintsEnabled);
    this.ui.setOnlineHud(true, this.online.pingMs);
    this.ui.clearChat();
    this.beginFreshGame();

    this.online.send({
      type: 'match_start',
      snapshot: serializeSnapshot(this.state),
      initialOptions: this.initialOptions,
      clocks: [...this.clocks],
      timeControl: this.timeControl,
      hostSide,
      playerNames: [...this.playerNames],
      hintsEnabled: this.onlineConfig.hintsEnabled,
    });
  }

  sendChatMessage(text) {
    if (this.mode !== 'online' || !this.online.connected) return;
    this.ui.appendChat(this.settings.playerName, text, true);
    this.online.send({ type: 'chat', author: this.settings.playerName, text });
  }

  handleIncomingDecision(accept) {
    const req = this.pendingRequest;
    this.pendingRequest = null;
    this.ui.hideIncomingRequest();
    if (!req) return;

    if (req.type === 'draw_offer') {
      this.online.send({ type: 'draw_resp', accepted: accept });
      if (accept) this.finishBySpecialEnd('draw_agreement', null, 'Hai bên đồng ý hòa cờ');
    } else if (req.type === 'undo_req') {
      this.online.send({ type: 'undo_resp', accepted: accept });
      if (accept && this.online.role === 'host') {
        const targetPly = Math.max(0, this.state.history.length - 1);
        this.state = reconstructStateAtPly(this.initialOptions, this.state.history, targetPly);
        this.clearSelection();
        this.scene.syncBoardFromState(this.state);
        this.refreshUI();
        this.online.send({ type: 'snapshot', snapshot: serializeSnapshot(this.state), clocks: [...this.clocks] });
      }
    } else if (req.type === 'rematch_req') {
      this.online.send({ type: 'rematch_resp', accepted: accept, swap: req.swap });
      if (accept && this.online.role === 'host') {
        const nextHostSide = req.swap ? 1 - this.humanSide : this.humanSide;
        this.hostStartOnlineMatch(nextHostSide);
      }
    }
  }

  handleOnlineMessage(msg) {
    switch (msg.type) {
      case 'hello':
        this.onlinePeerName = msg.name || 'Đối Thủ';
        if (this.online.role === 'host') {
          this.sendStagingSync();
          this.renderStaging(`${this.onlinePeerName} đã vào phòng`);
        }
        break;
      case 'staging_sync':
        this.onlinePeerName = msg.hostName || 'Chủ phòng';
        this.onlineConfig = { ...this.onlineConfig, ...msg.config };
        this.onlineGuestReady = !!msg.guestReady;
        this.renderStaging('Chờ chủ phòng bắt đầu trận đấu');
        break;
      case 'guest_ready':
        this.onlinePeerName = msg.name || this.onlinePeerName;
        this.onlineGuestReady = !!msg.ready;
        this.sendStagingSync();
        this.renderStaging(this.onlineGuestReady ? `${this.onlinePeerName} đã sẵn sàng!` : `${this.onlinePeerName} chưa sẵn sàng`);
        break;
      case 'match_start':
        this.mode = 'online';
        this.humanSide = 1 - msg.hostSide;
        this.perspectiveSide = this.humanSide;
        this.timeControl = msg.timeControl;
        this.initialOptions = msg.initialOptions;
        this.playerNames = msg.playerNames;
        this.state = deserializeSnapshot(msg.snapshot);
        this.clocks = [...msg.clocks];
        this.lastClockTick = performance.now();
        this.matchActive = true;
        this.replayActive = false;
        this.scene.preview.setHintsEnabled(msg.hintsEnabled);
        this.ui.setHintsActive(msg.hintsEnabled);
        this.ui.setOnlineHud(true, this.online.pingMs);
        this.ui.hideStaging();
        this.ui.hideLobby();
        this.ui.hideGameOver();
        this.ui.hideReplayBar();
        this.ui.clearChat();
        this.scene.setPerspectiveSide(this.perspectiveSide);
        this.scene.syncBoardFromState(this.state);
        this.refreshUI();
        this.ui.toast('Trận đấu trực tuyến bắt đầu!', 'success');
        break;
      case 'move_req':
        if (this.online.role === 'host' && this.state.status === 'playing' && this.state.turn !== this.humanSide) {
          const latencySec = Math.min(0.6, Math.max(0, (Date.now() - (msg.sentAt || Date.now())) / 1000));
          if (this.clocks[this.state.turn] !== null) {
            this.clocks[this.state.turn] = Math.max(0.1, this.clocks[this.state.turn] + latencySec * 0.5);
          }
          const rec = this.commitMove(msg.move);
          if (rec) {
            this.online.send({
              type: 'move_ack',
              move: msg.move,
              clocks: [...this.clocks],
              hash: rec.hash,
            });
          } else {
            this.online.send({
              type: 'snapshot',
              snapshot: serializeSnapshot(this.state),
              clocks: [...this.clocks],
            });
          }
        }
        break;
      case 'move_ack':
        if (Array.isArray(msg.clocks)) this.clocks = [...msg.clocks];
        this.lastClockTick = performance.now();
        const applied = this.commitMove(msg.move);
        if (!applied || (msg.hash && stateHash(this.state) !== msg.hash)) {
          this.online.send({ type: 'snapshot_req' });
        }
        break;
      case 'snapshot_req':
        if (this.online.role === 'host') {
          this.online.send({
            type: 'snapshot',
            snapshot: serializeSnapshot(this.state),
            clocks: [...this.clocks],
          });
        }
        break;
      case 'snapshot':
        this.state = deserializeSnapshot(msg.snapshot);
        if (Array.isArray(msg.clocks)) this.clocks = [...msg.clocks];
        this.clearSelection();
        this.scene.syncBoardFromState(this.state);
        this.refreshUI();
        this.ui.toast('Đã đồng bộ trạng thái bàn cờ', 'info');
        break;
      case 'match_end':
        this.finishBySpecialEnd(msg.status, msg.winner, msg.reason);
        break;
      case 'chat':
        this.ui.appendChat(msg.author || this.onlinePeerName, msg.text, false);
        break;
      case 'draw_offer':
        this.pendingRequest = { type: 'draw_offer' };
        this.ui.showIncomingRequest(`${msg.fromName || 'Đối thủ'} đề nghị hòa cờ`);
        break;
      case 'draw_resp':
        if (msg.accepted) this.finishBySpecialEnd('draw_agreement', null, 'Hai bên đồng ý hòa cờ');
        else this.ui.toast('Đối thủ từ chối cầu hòa', 'info');
        break;
      case 'undo_req':
        this.pendingRequest = { type: 'undo_req' };
        this.ui.showIncomingRequest(`${msg.fromName || 'Đối thủ'} xin đi lại 1 nước`);
        break;
      case 'undo_resp':
        if (msg.accepted) {
          if (this.online.role === 'host') {
            const targetPly = Math.max(0, this.state.history.length - 1);
            this.state = reconstructStateAtPly(this.initialOptions, this.state.history, targetPly);
            this.clearSelection();
            this.scene.syncBoardFromState(this.state);
            this.refreshUI();
            this.online.send({ type: 'snapshot', snapshot: serializeSnapshot(this.state), clocks: [...this.clocks] });
          }
          this.ui.toast('Đã đồng ý hoàn tác nước đi', 'success');
        } else {
          this.ui.toast('Đối thủ từ chối yêu cầu đi lại', 'info');
        }
        break;
      case 'rematch_req':
        this.pendingRequest = { type: 'rematch_req', swap: !!msg.swap };
        this.ui.showIncomingRequest(
          msg.swap ? `${msg.fromName || 'Đối thủ'} mời đổi phe & tái đấu` : `${msg.fromName || 'Đối thủ'} mời tái đấu`
        );
        break;
      case 'rematch_resp':
        if (msg.accepted && this.online.role === 'host') {
          const nextHostSide = msg.swap ? 1 - this.humanSide : this.humanSide;
          this.hostStartOnlineMatch(nextHostSide);
        } else if (!msg.accepted) {
          this.ui.toast('Đối thủ từ chối tái đấu', 'info');
        }
        break;
    }
  }
}

const app = new EastMeetsWestApp();
window.__EMW__ = app;
