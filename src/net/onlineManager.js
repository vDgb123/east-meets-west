const ROOM_PREFIX = 'emw-hybrid-v1-room-';
const QM_SLOT_PREFIX = 'emw-hybrid-v1-qm-';
const DIR_PEER_ID = 'emw-hybrid-v1-dir';
const BC_CHANNEL_NAME = 'emw-hybrid-v1-bc';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function peerConfig() {
  return {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    },
  };
}

export class OnlineManager {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.peer = null;
    this.conn = null;
    this.qmPeer = null;
    this.dirPeer = null;
    this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BC_CHANNEL_NAME) : null;
    this.clientId = `c_${Math.random().toString(36).slice(2, 10)}`;

    this.role = null;
    this.roomCode = null;
    this.transport = null;
    this.connected = false;
    this.pingMs = null;
    this.heartbeatTimer = null;
    this.lastPongAt = 0;
    this.publicRooms = new Map();
    this.dirHeartbeatTimer = null;
    this.isPublicRoom = true;
    this.localName = 'Kỳ Thủ';
    this.staging = null;

    this.setupBroadcastChannel();
  }

  setupBroadcastChannel() {
    if (!this.bc) return;
    this.bc.onmessage = (e) => {
      const msg = e.data;
      if (!msg || msg.sender === this.clientId) return;

      if (msg.bcType === 'room_announce') {
        this.publicRooms.set(msg.room.code, { ...msg.room, updatedAt: Date.now() });
        this.prunePublicRooms();
        this.handlers.onPublicRooms?.(this.getPublicRoomList());
      } else if (msg.bcType === 'room_query') {
        if (this.role === 'host' && this.roomCode && this.isPublicRoom && !this.connected) {
          this.broadcastLocalRoom();
        }
      } else if (msg.bcType === 'room_remove') {
        this.publicRooms.delete(msg.code);
        this.handlers.onPublicRooms?.(this.getPublicRoomList());
      } else if (msg.bcType === 'join_req' && this.role === 'host' && msg.code === this.roomCode && !this.connected) {
        this.transport = 'bc';
        this.connected = true;
        this.bc.postMessage({
          bcType: 'join_ack',
          sender: this.clientId,
          code: this.roomCode,
          target: msg.sender,
          hostName: this.localName,
        });
        this.startHeartbeat();
        this.handlers.onPeerConnected?.({ name: msg.guestName, transport: 'local-channel' });
      } else if (msg.bcType === 'join_ack' && this.role === 'guest' && msg.code === this.roomCode && msg.target === this.clientId && !this.connected) {
        this.transport = 'bc';
        this.connected = true;
        this.startHeartbeat();
        this.handlers.onPeerConnected?.({ name: msg.hostName, transport: 'local-channel' });
      } else if (msg.bcType === 'payload' && msg.code === this.roomCode && this.transport === 'bc') {
        this.handleIncomingMessage(msg.payload);
      } else if (msg.bcType === 'leave' && msg.code === this.roomCode && this.transport === 'bc') {
        this.handleDisconnect('Đối thủ đã rời phòng');
      } else if (msg.bcType === 'qm_seek' && this.qmSeeking && !this.connected) {
        if (this.clientId > msg.sender && this.role === 'host' && this.roomCode) {
          this.bc.postMessage({
            bcType: 'qm_match',
            sender: this.clientId,
            target: msg.sender,
            code: this.roomCode,
          });
        }
      } else if (msg.bcType === 'qm_match' && this.qmSeeking && msg.target === this.clientId) {
        this.qmSeeking = false;
        this.joinRoom(msg.code, this.localName);
      }
    };
  }

  getPublicRoomList() {
    this.prunePublicRooms();
    return Array.from(this.publicRooms.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  prunePublicRooms() {
    const now = Date.now();
    for (const [code, r] of this.publicRooms.entries()) {
      if (now - r.updatedAt > 15000) this.publicRooms.delete(code);
    }
  }

  broadcastLocalRoom() {
    if (!this.bc || this.role !== 'host' || !this.roomCode || this.connected || !this.isPublicRoom) return;
    this.bc.postMessage({
      bcType: 'room_announce',
      sender: this.clientId,
      room: {
        code: this.roomCode,
        hostName: this.localName,
        matchup: this.staging?.matchup || 'chess_vs_xiangqi',
        timeControl: this.staging?.timeControl ?? 600,
      },
    });
  }

  refreshPublicRooms() {
    if (this.bc) {
      this.bc.postMessage({ bcType: 'room_query', sender: this.clientId });
    }
    if (typeof window.Peer !== 'function') return;
    try {
      const probe = new window.Peer(undefined, peerConfig());
      const cleanup = () => {
        try {
          probe.destroy();
        } catch {}
      };
      const timer = setTimeout(cleanup, 4000);
      probe.on('open', () => {
        const c = probe.connect(DIR_PEER_ID, { reliable: true });
        c.on('open', () => c.send({ dirType: 'list' }));
        c.on('data', (d) => {
          if (d?.dirType === 'rooms' && Array.isArray(d.rooms)) {
            for (const rm of d.rooms) {
              this.publicRooms.set(rm.code, { ...rm, updatedAt: Date.now() });
            }
            this.handlers.onPublicRooms?.(this.getPublicRoomList());
          }
          clearTimeout(timer);
          cleanup();
        });
        c.on('error', () => {
          clearTimeout(timer);
          cleanup();
        });
      });
      probe.on('error', () => {
        clearTimeout(timer);
        cleanup();
      });
    } catch {}
  }

  registerWithDirectory(roomInfo) {
    if (typeof window.Peer !== 'function' || !this.isPublicRoom) return;
    try {
      const reg = new window.Peer(undefined, peerConfig());
      reg.on('open', () => {
        const c = reg.connect(DIR_PEER_ID, { reliable: true });
        const fallbackTimer = setTimeout(() => {
          try {
            reg.destroy();
          } catch {}
          this.tryHostDirectory(roomInfo);
        }, 2500);

        c.on('open', () => {
          clearTimeout(fallbackTimer);
          c.send({ dirType: 'register', room: roomInfo });
          setTimeout(() => {
            try {
              reg.destroy();
            } catch {}
          }, 500);
        });
        c.on('error', () => {
          clearTimeout(fallbackTimer);
          try {
            reg.destroy();
          } catch {}
          this.tryHostDirectory(roomInfo);
        });
      });
      reg.on('error', () => {
        try {
          reg.destroy();
        } catch {}
      });
    } catch {}
  }

  tryHostDirectory(ownRoom) {
    if (this.dirPeer || typeof window.Peer !== 'function') return;
    try {
      const dp = new window.Peer(DIR_PEER_ID, peerConfig());
      const entries = new Map();
      entries.set(ownRoom.code, { ...ownRoom, updatedAt: Date.now() });
      dp.on('open', () => {
        this.dirPeer = dp;
      });
      dp.on('connection', (c) => {
        c.on('data', (d) => {
          const now = Date.now();
          for (const [k, v] of entries.entries()) {
            if (now - v.updatedAt > 60000) entries.delete(k);
          }
          if (d?.dirType === 'register' && d.room?.code) {
            entries.set(d.room.code, { ...d.room, updatedAt: now });
          } else if (d?.dirType === 'unregister' && d.code) {
            entries.delete(d.code);
          } else if (d?.dirType === 'list') {
            c.send({ dirType: 'rooms', rooms: Array.from(entries.values()) });
          }
        });
      });
      dp.on('error', () => {
        try {
          dp.destroy();
        } catch {}
        if (this.dirPeer === dp) this.dirPeer = null;
      });
    } catch {}
  }

  async createRoom(playerName, isPublic = true, staging = {}) {
    this.disconnect(true);
    this.localName = playerName || 'Kỳ Thủ';
    this.isPublicRoom = isPublic;
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.staging = { ...staging };
    this.connected = false;
    this.transport = null;

    this.handlers.onRoomCreated?.(this.roomCode, this.getInviteUrl());
    this.handlers.onStatus?.(`Phòng ${this.roomCode} — đang mở kênh trực tuyến...`, 'waiting');

    if (this.bc && isPublic) {
      this.broadcastLocalRoom();
      this.dirHeartbeatTimer = setInterval(() => this.broadcastLocalRoom(), 4000);
    }

    if (typeof window.Peer === 'function') {
      try {
        this.peer = new window.Peer(ROOM_PREFIX + this.roomCode, peerConfig());
        this.peer.on('open', () => {
          this.handlers.onStatus?.(`Phòng ${this.roomCode} sẵn sàng — chờ đối thủ`, 'waiting');
          if (isPublic) {
            this.registerWithDirectory({
              code: this.roomCode,
              hostName: this.localName,
              matchup: this.staging.matchup || 'chess_vs_xiangqi',
              timeControl: this.staging.timeControl ?? 600,
            });
          }
        });
        this.peer.on('connection', (conn) => {
          if (this.connected && this.transport === 'peerjs') {
            conn.close();
            return;
          }
          this.attachPeerConnection(conn);
        });
        this.peer.on('error', (err) => {
          if (err.type === 'unavailable-id') {
            this.createRoom(playerName, isPublic, staging);
          } else {
            this.handlers.onStatus?.(`Phòng ${this.roomCode} (kênh cục bộ sẵn sàng)`, 'waiting');
          }
        });
      } catch {}
    }

    return this.roomCode;
  }

  async joinRoom(code, playerName) {
    const clean = String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!clean) return;

    this.disconnect(true);
    this.localName = playerName || 'Kỳ Thủ';
    this.role = 'guest';
    this.roomCode = clean;
    this.connected = false;
    this.transport = null;

    this.handlers.onStatus?.(`Đang kết nối phòng ${clean}...`, 'connecting');

    if (this.bc) {
      const sendJoin = () => {
        if (this.connected || this.role !== 'guest' || this.roomCode !== clean) return;
        this.bc.postMessage({
          bcType: 'join_req',
          sender: this.clientId,
          code: clean,
          guestName: this.localName,
        });
      };
      sendJoin();
      setTimeout(sendJoin, 500);
      setTimeout(sendJoin, 1400);
    }

    if (typeof window.Peer === 'function') {
      try {
        this.peer = new window.Peer(undefined, peerConfig());
        this.peer.on('open', () => {
          if (this.connected) return;
          const conn = this.peer.connect(ROOM_PREFIX + clean, {
            reliable: true,
            metadata: { name: this.localName },
          });
          this.attachPeerConnection(conn);
        });
        this.peer.on('error', (err) => {
          if (this.connected) return;
          if (err.type === 'peer-unavailable') {
            setTimeout(() => {
              if (!this.connected) {
                this.handlers.onError?.(`Không tìm thấy phòng ${clean}. Hãy kiểm tra lại mã phòng.`);
              }
            }, 900);
          }
        });
      } catch {}
    }
  }

  async quickMatch(playerName, staging = {}) {
    this.disconnect(true);
    this.localName = playerName || 'Kỳ Thủ';
    this.qmSeeking = true;
    this.handlers.onStatus?.('Đang tìm đối thủ ghép trận nhanh...', 'connecting');

    const localList = this.getPublicRoomList();
    if (localList.length > 0) {
      this.qmSeeking = false;
      this.joinRoom(localList[0].code, this.localName);
      return;
    }

    if (this.bc) {
      this.bc.postMessage({ bcType: 'qm_seek', sender: this.clientId, name: this.localName });
    }

    if (typeof window.Peer !== 'function') {
      this.createRoom(this.localName, true, staging);
      return;
    }

    const slotId = `${QM_SLOT_PREFIX}0`;
    try {
      const seeker = new window.Peer(undefined, peerConfig());
      let resolved = false;

      const hostNewMatch = () => {
        if (resolved) return;
        resolved = true;
        try {
          seeker.destroy();
        } catch {}
        this.createRoom(this.localName, true, staging).then((code) => {
          this.holdQuickMatchSlot(slotId, code);
        });
      };

      const timeout = setTimeout(hostNewMatch, 2800);

      seeker.on('open', () => {
        const c = seeker.connect(slotId, { reliable: true });
        c.on('open', () => c.send({ qm: 'pair' }));
        c.on('data', (d) => {
          if (d?.code && !resolved) {
            resolved = true;
            clearTimeout(timeout);
            this.qmSeeking = false;
            try {
              seeker.destroy();
            } catch {}
            this.joinRoom(d.code, this.localName);
          }
        });
        c.on('error', () => {
          clearTimeout(timeout);
          hostNewMatch();
        });
      });

      seeker.on('error', () => {
        clearTimeout(timeout);
        hostNewMatch();
      });
    } catch {
      this.createRoom(this.localName, true, staging);
    }
  }

  holdQuickMatchSlot(slotId, roomCode) {
    if (typeof window.Peer !== 'function') return;
    try {
      const qmp = new window.Peer(slotId, peerConfig());
      this.qmPeer = qmp;
      qmp.on('connection', (c) => {
        c.on('data', (d) => {
          if (d?.qm === 'pair') {
            c.send({ code: roomCode });
            setTimeout(() => {
              try {
                qmp.destroy();
              } catch {}
              if (this.qmPeer === qmp) this.qmPeer = null;
            }, 600);
          }
        });
      });
      qmp.on('error', () => {
        try {
          qmp.destroy();
        } catch {}
        if (this.qmPeer === qmp) this.qmPeer = null;
      });
    } catch {}
  }

  attachPeerConnection(conn) {
    this.conn = conn;
    conn.on('open', () => {
      if (this.connected && this.transport === 'bc') {
        conn.close();
        return;
      }
      this.transport = 'peerjs';
      this.connected = true;
      this.qmSeeking = false;
      this.stopDirectoryAnnounce();
      this.startHeartbeat();

      this.send({ type: 'hello', name: this.localName, role: this.role });
      this.handlers.onPeerConnected?.({
        name: conn.metadata?.name || 'Đối Thủ',
        transport: 'webrtc',
      });
    });

    conn.on('data', (data) => {
      this.handleIncomingMessage(data);
    });

    conn.on('close', () => {
      if (this.transport === 'peerjs') {
        this.handleDisconnect('Mất kết nối với đối thủ');
      }
    });

    conn.on('error', () => {
      if (this.transport === 'peerjs') {
        this.handleDisconnect('Lỗi kết nối WebRTC');
      }
    });
  }

  handleIncomingMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') {
      this.send({ type: 'pong', ts: msg.ts });
      return;
    }
    if (msg.type === 'pong') {
      this.lastPongAt = Date.now();
      this.pingMs = Math.max(1, Math.round(Date.now() - msg.ts));
      this.handlers.onPing?.(this.pingMs);
      return;
    }
    this.handlers.onMessage?.(msg);
  }

  send(payload) {
    if (!this.connected) return false;
    if (this.transport === 'peerjs' && this.conn?.open) {
      this.conn.send(payload);
      return true;
    }
    if (this.transport === 'bc' && this.bc) {
      this.bc.postMessage({
        bcType: 'payload',
        sender: this.clientId,
        code: this.roomCode,
        payload,
      });
      return true;
    }
    return false;
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.lastPongAt = Date.now();
    this.heartbeatTimer = setInterval(() => {
      if (!this.connected) return;
      this.send({ type: 'ping', ts: Date.now() });
      if (Date.now() - this.lastPongAt > 12000) {
        this.handleDisconnect('Hết thời gian chờ tín hiệu đối thủ');
      }
    }, 2500);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  stopDirectoryAnnounce() {
    if (this.dirHeartbeatTimer) {
      clearInterval(this.dirHeartbeatTimer);
      this.dirHeartbeatTimer = null;
    }
    if (this.bc && this.roomCode) {
      this.bc.postMessage({ bcType: 'room_remove', sender: this.clientId, code: this.roomCode });
    }
  }

  handleDisconnect(reason) {
    if (!this.connected) return;
    this.connected = false;
    this.stopHeartbeat();
    this.handlers.onPeerDisconnected?.(reason);
  }

  getInviteUrl() {
    const u = new URL(window.location.href);
    u.searchParams.set('room', this.roomCode || '');
    return u.toString();
  }

  disconnect(silent = false) {
    this.qmSeeking = false;
    this.stopHeartbeat();
    this.stopDirectoryAnnounce();
    if (this.transport === 'bc' && this.bc && this.roomCode) {
      this.bc.postMessage({ bcType: 'leave', sender: this.clientId, code: this.roomCode });
    }
    try {
      this.conn?.close();
    } catch {}
    try {
      this.peer?.destroy();
    } catch {}
    try {
      this.qmPeer?.destroy();
    } catch {}
    try {
      this.dirPeer?.destroy();
    } catch {}
    this.conn = null;
    this.peer = null;
    this.qmPeer = null;
    this.dirPeer = null;
    this.connected = false;
    this.transport = null;
    this.role = null;
    this.roomCode = null;
    this.pingMs = null;
    if (!silent) {
      this.handlers.onStatus?.('Đã ngắt kết nối', 'idle');
    }
  }
}
