import { FACTION, getPieceGlyph, MATERIAL_DISPLAY, MATCHUPS } from '../engine/constants.js';
import { getMaterialScore } from '../engine/rules.js';

function formatClock(sec) {
  if (sec === null || sec === undefined || sec < 0) return '∞';
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export class UIManager {
  constructor(handlers, audio) {
    this.handlers = handlers;
    this.audio = audio;
    this.unreadChat = 0;
    this.el = {};

    const ids = [
      'loading-screen',
      'loading-fill',
      'loading-text',
      'check-vignette',
      'hud',
      'player-card-top',
      'player-card-bottom',
      'top-crest',
      'top-name',
      'top-faction',
      'top-captured',
      'top-delta',
      'top-clock',
      'bottom-crest',
      'bottom-name',
      'bottom-faction',
      'bottom-captured',
      'bottom-delta',
      'bottom-clock',
      'turn-dot',
      'turn-label',
      'net-badge',
      'ping-val',
      'btn-open-lobby',
      'replay-bar',
      'replay-first',
      'replay-prev',
      'replay-step',
      'replay-next',
      'replay-last',
      'replay-exit',
      'incoming-request',
      'request-text',
      'btn-req-accept',
      'btn-req-decline',
      'btn-camera',
      'camera-label',
      'btn-flip',
      'btn-hints',
      'btn-danger',
      'btn-audio',
      'btn-history',
      'btn-chat',
      'chat-unread',
      'btn-settings',
      'btn-undo',
      'btn-draw',
      'btn-resign',
      'popover-audio',
      'popover-settings',
      'opt-mute',
      'opt-bgm',
      'rng-master',
      'rng-sfx',
      'rng-bgm',
      'lbl-master',
      'lbl-sfx',
      'lbl-bgm',
      'quality-seg',
      'opt-default-cam',
      'opt-auto-flip',
      'drawer-history',
      'history-list',
      'drawer-chat',
      'chat-messages',
      'chat-form',
      'chat-input',
      'lobby-overlay',
      'lobby-tabs',
      'btn-resume-match',
      'input-player-name',
      'ai-matchup',
      'ai-side',
      'ai-difficulty',
      'ai-time',
      'ai-stalemate',
      'btn-start-ai',
      'local-matchup',
      'local-time',
      'local-stalemate',
      'local-autoflip',
      'btn-start-local',
      'btn-create-room',
      'btn-quick-match',
      'input-room-code',
      'btn-join-room',
      'btn-refresh-rooms',
      'public-rooms-list',
      'staging-overlay',
      'staging-status',
      'btn-leave-room',
      'staging-code',
      'btn-copy-link',
      'slot-host-name',
      'slot-host-state',
      'slot-guest-name',
      'slot-guest-state',
      'staging-config',
      'stg-matchup',
      'stg-host-side',
      'stg-time',
      'stg-stalemate',
      'stg-hints',
      'btn-toggle-ready',
      'btn-start-online',
      'promo-overlay',
      'gameover-overlay',
      'go-crest',
      'go-title',
      'go-reason',
      'go-stats',
      'btn-go-rematch',
      'btn-go-swap',
      'btn-go-replay',
      'btn-go-lobby',
      'check-banner',
      'check-banner-han',
      'check-banner-vi',
      'board-tooltip',
      'toast-container',
    ];

    for (const id of ids) this.el[id] = document.getElementById(id);
    this.bindEvents();
  }

  bindEvents() {
    document.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('mouseenter', () => this.audio?.play('ui_hover'));
      btn.addEventListener('click', () => {
        this.audio?.unlock();
        this.audio?.play('ui_click');
      });
    });

    this.el['lobby-tabs'].querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        this.el['lobby-tabs'].querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
        if (tab === 'online') this.handlers.onRefreshRooms?.();
      });
    });

    this.el['input-player-name'].addEventListener('change', (e) => {
      this.handlers.onPlayerNameChange?.(e.target.value.trim() || 'Kỳ Thủ');
    });

    this.el['btn-start-ai'].addEventListener('click', () => {
      this.handlers.onStartAI?.({
        matchup: this.el['ai-matchup'].value,
        humanSide: Number(this.el['ai-side'].value),
        difficulty: this.el['ai-difficulty'].value,
        timeControl: Number(this.el['ai-time'].value),
        stalemateRule: this.el['ai-stalemate'].value,
      });
    });

    this.el['btn-start-local'].addEventListener('click', () => {
      this.handlers.onStartLocal?.({
        matchup: this.el['local-matchup'].value,
        timeControl: Number(this.el['local-time'].value),
        stalemateRule: this.el['local-stalemate'].value,
        autoFlip: this.el['local-autoflip'].checked,
      });
    });

    this.el['btn-create-room'].addEventListener('click', () => this.handlers.onCreateRoom?.());
    this.el['btn-quick-match'].addEventListener('click', () => this.handlers.onQuickMatch?.());
    this.el['btn-join-room'].addEventListener('click', () => {
      const code = this.el['input-room-code'].value.trim();
      if (code) this.handlers.onJoinRoom?.(code);
    });
    this.el['input-room-code'].addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.el['btn-join-room'].click();
    });
    this.el['btn-refresh-rooms'].addEventListener('click', () => this.handlers.onRefreshRooms?.());

    this.el['btn-leave-room'].addEventListener('click', () => this.handlers.onLeaveRoom?.());
    this.el['btn-copy-link'].addEventListener('click', () => this.handlers.onCopyInvite?.());
    this.el['btn-toggle-ready'].addEventListener('click', () => this.handlers.onToggleReady?.());
    this.el['btn-start-online'].addEventListener('click', () => this.handlers.onStartOnline?.());

    ['stg-matchup', 'stg-host-side', 'stg-time', 'stg-stalemate', 'stg-hints'].forEach((id) => {
      this.el[id].addEventListener('change', () => {
        this.handlers.onStagingConfigChange?.({
          matchup: this.el['stg-matchup'].value,
          hostSide: this.el['stg-host-side'].value,
          timeControl: Number(this.el['stg-time'].value),
          stalemateRule: this.el['stg-stalemate'].value,
          hintsEnabled: this.el['stg-hints'].checked,
        });
      });
    });

    this.el['btn-open-lobby'].addEventListener('click', () => this.showLobby(true));
    this.el['btn-resume-match'].addEventListener('click', () => this.hideLobby());

    this.el['btn-camera'].addEventListener('click', () => this.handlers.onCycleCamera?.());
    this.el['btn-flip'].addEventListener('click', () => this.handlers.onFlipBoard?.());
    this.el['btn-hints'].addEventListener('click', () => this.handlers.onToggleHints?.());
    this.el['btn-danger'].addEventListener('click', () => this.handlers.onToggleDanger?.());

    this.el['btn-audio'].addEventListener('click', () => this.togglePanel('popover-audio'));
    this.el['btn-settings'].addEventListener('click', () => this.togglePanel('popover-settings'));
    this.el['btn-history'].addEventListener('click', () => this.togglePanel('drawer-history'));
    this.el['btn-chat'].addEventListener('click', () => {
      this.togglePanel('drawer-chat');
      if (!this.el['drawer-chat'].classList.contains('hidden')) {
        this.unreadChat = 0;
        this.el['chat-unread'].classList.add('hidden');
      }
    });

    document.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => this.el[b.dataset.close]?.classList.add('hidden'));
    });

    this.el['opt-mute'].addEventListener('change', (e) => this.handlers.onAudioChange?.({ muted: e.target.checked }));
    this.el['opt-bgm'].addEventListener('change', (e) => this.handlers.onAudioChange?.({ bgmEnabled: e.target.checked }));
    this.el['rng-master'].addEventListener('input', (e) => {
      this.el['lbl-master'].textContent = `${e.target.value}%`;
      this.handlers.onAudioChange?.({ masterVolume: Number(e.target.value) / 100 });
    });
    this.el['rng-sfx'].addEventListener('input', (e) => {
      this.el['lbl-sfx'].textContent = `${e.target.value}%`;
      this.handlers.onAudioChange?.({ sfxVolume: Number(e.target.value) / 100 });
    });
    this.el['rng-bgm'].addEventListener('input', (e) => {
      this.el['lbl-bgm'].textContent = `${e.target.value}%`;
      this.handlers.onAudioChange?.({ bgmVolume: Number(e.target.value) / 100 });
    });

    this.el['quality-seg'].querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        this.el['quality-seg'].querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
        this.handlers.onQualityChange?.(b.dataset.q);
      });
    });

    this.el['opt-default-cam'].addEventListener('change', (e) => {
      this.handlers.onDefaultCameraChange?.(e.target.value);
    });
    this.el['opt-auto-flip'].addEventListener('change', (e) => {
      this.handlers.onAutoFlipChange?.(e.target.checked);
    });

    this.el['btn-undo'].addEventListener('click', () => this.handlers.onUndo?.());
    this.el['btn-draw'].addEventListener('click', () => this.handlers.onDraw?.());
    this.el['btn-resign'].addEventListener('click', () => this.handlers.onResign?.());

    this.el['btn-req-accept'].addEventListener('click', () => this.handlers.onRequestDecision?.(true));
    this.el['btn-req-decline'].addEventListener('click', () => this.handlers.onRequestDecision?.(false));

    this.el['chat-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.el['chat-input'].value.trim();
      if (!text) return;
      this.el['chat-input'].value = '';
      this.handlers.onSendChat?.(text);
    });

    document.querySelectorAll('.emoji-btn').forEach((b) => {
      b.addEventListener('click', () => this.handlers.onSendChat?.(b.dataset.emoji));
    });

    document.querySelectorAll('.promo-btn').forEach((b) => {
      b.addEventListener('click', () => this.handlers.onPromotionPick?.(b.dataset.promo));
    });

    this.el['btn-go-rematch'].addEventListener('click', () => this.handlers.onRematch?.(false));
    this.el['btn-go-swap'].addEventListener('click', () => this.handlers.onRematch?.(true));
    this.el['btn-go-replay'].addEventListener('click', () => this.handlers.onEnterReplay?.());
    this.el['btn-go-lobby'].addEventListener('click', () => {
      this.hideGameOver();
      this.showLobby(false);
    });

    this.el['replay-first'].addEventListener('click', () => this.handlers.onReplayJump?.('first'));
    this.el['replay-prev'].addEventListener('click', () => this.handlers.onReplayJump?.('prev'));
    this.el['replay-next'].addEventListener('click', () => this.handlers.onReplayJump?.('next'));
    this.el['replay-last'].addEventListener('click', () => this.handlers.onReplayJump?.('last'));
    this.el['replay-exit'].addEventListener('click', () => this.handlers.onExitReplay?.());
  }

  togglePanel(id) {
    const panels = ['popover-audio', 'popover-settings', 'drawer-history', 'drawer-chat'];
    for (const p of panels) {
      if (p !== id) this.el[p].classList.add('hidden');
    }
    this.el[id].classList.toggle('hidden');
  }

  applySavedSettings(settings) {
    this.el['input-player-name'].value = settings.playerName || 'Kỳ Thủ';
    this.el['opt-mute'].checked = !!settings.muted;
    this.el['opt-bgm'].checked = settings.bgmEnabled ?? true;
    const m = Math.round((settings.masterVolume ?? 0.8) * 100);
    const s = Math.round((settings.sfxVolume ?? 0.85) * 100);
    const b = Math.round((settings.bgmVolume ?? 0.35) * 100);
    this.el['rng-master'].value = m;
    this.el['rng-sfx'].value = s;
    this.el['rng-bgm'].value = b;
    this.el['lbl-master'].textContent = `${m}%`;
    this.el['lbl-sfx'].textContent = `${s}%`;
    this.el['lbl-bgm'].textContent = `${b}%`;

    this.el['quality-seg'].querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.q === (settings.quality || 'high'));
    });
    this.el['opt-default-cam'].value = settings.cameraMode || 'tactical';
    this.el['opt-auto-flip'].checked = settings.autoFlip ?? true;
    this.el['local-autoflip'].checked = settings.autoFlip ?? true;
    this.setHintsActive(settings.hintsEnabled ?? true);
    this.setDangerActive(settings.dangerEnabled ?? false);
  }

  setLoadingProgress(pct, text) {
    this.el['loading-fill'].style.width = `${pct}%`;
    if (text) this.el['loading-text'].textContent = text;
  }

  hideLoading() {
    this.el['loading-screen'].classList.add('fade-out');
    setTimeout(() => this.el['loading-screen'].classList.add('hidden'), 460);
  }

  showLobby(canResume = false) {
    this.el['btn-resume-match'].classList.toggle('hidden', !canResume);
    this.el['lobby-overlay'].classList.remove('hidden');
  }

  hideLobby() {
    this.el['lobby-overlay'].classList.add('hidden');
    this.el['hud'].classList.remove('hidden');
  }

  showStaging(isHost, code, hostName, guestName, guestReady, config, statusText) {
    this.el['lobby-overlay'].classList.add('hidden');
    this.el['staging-overlay'].classList.remove('hidden');
    this.el['staging-code'].textContent = code || '------';
    this.el['staging-status'].textContent = statusText || '';
    this.el['slot-host-name'].textContent = hostName || 'Chủ phòng';
    this.el['slot-guest-name'].textContent = guestName || 'Đang chờ đối thủ...';
    this.el['slot-guest-state'].textContent = guestName ? (guestReady ? 'Sẵn sàng' : 'Chưa sẵn sàng') : 'Trống';
    this.el['slot-guest-state'].className = guestReady ? 'badge-jade' : 'badge-muted';

    this.el['stg-matchup'].value = config.matchup;
    this.el['stg-host-side'].value = String(config.hostSide);
    this.el['stg-time'].value = String(config.timeControl);
    this.el['stg-stalemate'].value = config.stalemateRule;
    this.el['stg-hints'].checked = !!config.hintsEnabled;

    ['stg-matchup', 'stg-host-side', 'stg-time', 'stg-stalemate', 'stg-hints'].forEach((id) => {
      this.el[id].disabled = !isHost;
    });

    this.el['btn-toggle-ready'].classList.toggle('hidden', isHost);
    this.el['btn-toggle-ready'].textContent = guestReady ? '✕ Hủy Sẵn Sàng' : '✓ Sẵn Sàng';
    this.el['btn-start-online'].classList.toggle('hidden', !isHost);
    this.el['btn-start-online'].disabled = !(isHost && guestName && guestReady);
  }

  hideStaging() {
    this.el['staging-overlay'].classList.add('hidden');
  }

  renderPublicRooms(rooms) {
    const box = this.el['public-rooms-list'];
    if (!rooms || rooms.length === 0) {
      box.innerHTML = '<div class="empty-hint">Chưa có phòng công khai nào. Tạo phòng hoặc bấm Ghép Nhanh!</div>';
      return;
    }
    box.innerHTML = '';
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'room-row';
      const label = MATCHUPS[r.matchup]?.label || '8×8 Hybrid';
      const tc = r.timeControl > 0 ? `${Math.round(r.timeControl / 60)}p` : '∞';
      row.innerHTML = `<div><strong>${r.hostName}</strong> · <span style="color:#9BA7B4">${label} · ${tc}</span></div>`;
      const btn = document.createElement('button');
      btn.className = 'btn-jade-sm';
      btn.textContent = `Vào ${r.code}`;
      btn.addEventListener('click', () => this.handlers.onJoinRoom?.(r.code));
      row.appendChild(btn);
      box.appendChild(row);
    }
  }

  setOnlineHud(isOnline, pingMs = null) {
    this.el['btn-chat'].classList.toggle('hidden', !isOnline);
    this.el['net-badge'].classList.toggle('hidden', !isOnline);
    if (pingMs !== null) {
      this.el['ping-val'].textContent = String(pingMs);
    }
  }

  setCameraLabel(mode) {
    this.el['camera-label'].textContent = mode === 'topdown' ? '2D' : mode === 'cinematic' ? 'Cine' : '3D';
  }

  setHintsActive(active) {
    this.el['btn-hints'].classList.toggle('active', !!active);
  }

  setDangerActive(active) {
    this.el['btn-danger'].classList.toggle('active', !!active);
  }

  updateHud(state, perspectiveSide, playerNames, clocks) {
    const bottomSide = perspectiveSide;
    const topSide = 1 - perspectiveSide;
    const [m0, m1] = getMaterialScore(state.board);
    const scores = [m0, m1];

    const renderSlot = (prefix, side) => {
      const faction = state.sides[side];
      const isChess = faction === FACTION.CHESS;
      this.el[`${prefix}-crest`].textContent = isChess ? (side === 0 ? '♔' : '♚') : side === 0 ? '帥' : '將';
      this.el[`${prefix}-name`].textContent = playerNames[side];
      const tag = this.el[`${prefix}-faction`];
      tag.textContent = isChess ? 'Cờ Vua' : 'Cờ Tướng';
      tag.className = `faction-tag ${isChess ? 'west' : 'east'}`;

      const capBox = this.el[`${prefix}-captured`];
      const sorted = [...state.captured[side]].sort(
        (a, b) => (MATERIAL_DISPLAY[b.type] || 0) - (MATERIAL_DISPLAY[a.type] || 0)
      );
      capBox.textContent = sorted.map((p) => getPieceGlyph(p)).join('');

      const diff = scores[side] - scores[1 - side];
      this.el[`${prefix}-delta`].textContent = diff > 0 ? `+${Number.isInteger(diff) ? diff : diff.toFixed(1)}` : '';

      const card = this.el[`player-card-${prefix}`];
      card.classList.toggle('active-turn', state.status === 'playing' && state.turn === side);
      card.classList.toggle('in-check', state.inCheck && state.turn === side);
    };

    renderSlot('bottom', bottomSide);
    renderSlot('top', topSide);
    this.updateClocks(clocks, perspectiveSide);

    const activeFaction = state.sides[state.turn];
    this.el['turn-dot'].className = `turn-dot ${activeFaction === FACTION.XIANGQI ? 'east' : ''}`;
    if (state.status !== 'playing') {
      this.el['turn-label'].textContent = state.endReason || 'Kết thúc';
    } else {
      const fName = activeFaction === FACTION.CHESS ? 'Cờ Vua' : 'Cờ Tướng';
      this.el['turn-label'].textContent = `Lượt: ${playerNames[state.turn]} (${fName})`;
    }
  }

  updateClocks(clocks, perspectiveSide) {
    const bottomSide = perspectiveSide;
    const topSide = 1 - perspectiveSide;
    const bVal = clocks[bottomSide];
    const tVal = clocks[topSide];
    this.el['bottom-clock'].textContent = formatClock(bVal);
    this.el['top-clock'].textContent = formatClock(tVal);
    this.el['bottom-clock'].classList.toggle('low-time', bVal !== null && bVal > 0 && bVal <= 20);
    this.el['top-clock'].classList.toggle('low-time', tVal !== null && tVal > 0 && tVal <= 20);
  }

  renderHistory(history, activePly = null) {
    const box = this.el['history-list'];
    box.innerHTML = '';
    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'hist-row';

      const num = document.createElement('span');
      num.className = 'hist-num';
      num.textContent = `${Math.floor(i / 2) + 1}.`;
      row.appendChild(num);

      for (const offset of [0, 1]) {
        const h = history[i + offset];
        const cell = document.createElement('span');
        if (h) {
          cell.className = `hist-move ${activePly === h.ply ? 'active' : ''}`;
          cell.textContent = h.notation;
          cell.addEventListener('click', () => this.handlers.onHistoryClick?.(h.ply));
        }
        row.appendChild(cell);
      }
      box.appendChild(row);
    }
    box.scrollTop = box.scrollHeight;
  }

  showReplayBar(currentPly, totalPlies) {
    this.el['replay-bar'].classList.remove('hidden');
    this.el['replay-step'].textContent = `${currentPly} / ${totalPlies}`;
  }

  hideReplayBar() {
    this.el['replay-bar'].classList.add('hidden');
  }

  showPromotionModal() {
    this.el['promo-overlay'].classList.remove('hidden');
  }

  hidePromotionModal() {
    this.el['promo-overlay'].classList.add('hidden');
  }

  showCheckBanner(isCheckmate = false) {
    this.el['check-banner-han'].textContent = isCheckmate ? '絕 殺' : '將 軍';
    this.el['check-banner-vi'].textContent = isCheckmate ? 'CHIẾU HẾT!' : 'CHIẾU!';
    const b = this.el['check-banner'];
    b.classList.remove('hidden', 'show');
    void b.offsetWidth;
    b.classList.add('show');

    const v = this.el['check-vignette'];
    v.classList.remove('flash');
    void v.offsetWidth;
    v.classList.add('flash');

    setTimeout(() => b.classList.add('hidden'), 1300);
  }

  showGameOver(state, playerNames, isOnline) {
    const winSide = state.winner;
    if (winSide === null) {
      this.el['go-crest'].textContent = '和';
      this.el['go-title'].textContent = 'VÁN CỜ HÒA';
    } else {
      const f = state.sides[winSide];
      this.el['go-crest'].textContent = f === FACTION.CHESS ? '♔' : '將';
      this.el['go-title'].textContent = `${playerNames[winSide]} CHIẾN THẮNG!`;
    }
    this.el['go-reason'].textContent = state.endReason || '';
    this.el['go-stats'].textContent = `Tổng số nước đi: ${state.history.length} · Quân đã ăn: ${state.captured[0].length} – ${state.captured[1].length}`;
    this.el['btn-go-rematch'].textContent = isOnline ? '↻ Mời Tái Đấu' : '↻ Tái Đấu';
    this.el['btn-go-swap'].textContent = isOnline ? '⇄ Mời Đổi Phe' : '⇄ Đổi Phe & Tái Đấu';
    this.el['gameover-overlay'].classList.remove('hidden');
  }

  hideGameOver() {
    this.el['gameover-overlay'].classList.add('hidden');
  }

  showIncomingRequest(text) {
    this.el['request-text'].textContent = text;
    this.el['incoming-request'].classList.remove('hidden');
  }

  hideIncomingRequest() {
    this.el['incoming-request'].classList.add('hidden');
  }

  appendChat(author, text, isMe = false) {
    const box = this.el['chat-messages'];
    const el = document.createElement('div');
    el.className = `chat-msg ${isMe ? 'me' : ''}`;
    const safeAuthor = author.replace(/[<>]/g, '');
    const safeText = text.replace(/[<>]/g, '');
    el.innerHTML = `<span class="author">${safeAuthor}</span>${safeText}`;
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;

    if (!isMe && this.el['drawer-chat'].classList.contains('hidden')) {
      this.unreadChat++;
      this.el['chat-unread'].textContent = String(this.unreadChat);
      this.el['chat-unread'].classList.remove('hidden');
    }
  }

  clearChat() {
    this.el['chat-messages'].innerHTML = '';
    this.unreadChat = 0;
    this.el['chat-unread'].classList.add('hidden');
  }

  showTooltip(text, x, y, warn = false) {
    const t = this.el['board-tooltip'];
    t.textContent = text;
    t.className = `board-tooltip ${warn ? 'warn' : ''}`;
    t.style.left = `${x}px`;
    t.style.top = `${y}px`;
  }

  hideTooltip() {
    this.el['board-tooltip'].classList.add('hidden');
  }

  toast(message, kind = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    this.el['toast-container'].appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }
}
