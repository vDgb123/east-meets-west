import {
  BOARD_SIZE,
  FACTION,
  MATCHUPS,
  MATERIAL_DISPLAY,
  PIECE_NAMES_VI,
  FILES,
  sqName,
  isRoyal,
  inBounds,
  inPalace,
  inOwnHalf,
  hasCrossedRiver,
} from './constants.js';

const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIAG = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const ALL_DIRS = [...ORTHO, ...DIAG];

const KNIGHT_STEPS = [
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
];

const HORSE_STEPS = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
];

const ELEPHANT_STEPS = [
  [2, 2, 1, 1],
  [2, -2, 1, -1],
  [-2, 2, -1, 1],
  [-2, -2, -1, -1],
];

function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

function makePiece(id, type, side, faction) {
  return { id, type, side, faction };
}

function placeSide(board, side, faction, idCounter) {
  const put = (r, c, type) => {
    board[r][c] = makePiece(`p${idCounter.v++}`, type, side, faction);
  };

  if (faction === FACTION.CHESS) {
    const back = side === 0 ? 0 : 7;
    const pawn = side === 0 ? 1 : 6;
    const order = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    for (let c = 0; c < 8; c++) {
      put(back, c, order[c]);
      put(pawn, c, 'P');
    }
  } else {
    const back = side === 0 ? 0 : 7;
    const mid = side === 0 ? 1 : 6;
    const front = side === 0 ? 2 : 5;
    const order = ['C', 'H', 'E', 'A', 'G', 'E', 'H', 'C'];
    for (let c = 0; c < 8; c++) put(back, c, order[c]);
    put(mid, 1, 'X');
    put(mid, 4, 'A');
    put(mid, 6, 'X');
    for (const c of [0, 2, 3, 5, 7]) put(front, c, 'S');
  }
}

export function cloneBoard(board) {
  const out = new Array(BOARD_SIZE);
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row = board[r];
    const copy = new Array(BOARD_SIZE);
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = row[c];
      copy[c] = p ? { id: p.id, type: p.type, side: p.side, faction: p.faction } : null;
    }
    out[r] = copy;
  }
  return out;
}

export function createInitialState(options = {}) {
  const matchupKey = MATCHUPS[options.matchup] ? options.matchup : 'chess_vs_xiangqi';
  const sides = [...MATCHUPS[matchupKey].sides];
  const board = createEmptyBoard();
  const idCounter = { v: 1 };
  placeSide(board, 0, sides[0], idCounter);
  placeSide(board, 1, sides[1], idCounter);

  const castling = [
    { K: sides[0] === FACTION.CHESS, Q: sides[0] === FACTION.CHESS },
    { K: sides[1] === FACTION.CHESS, Q: sides[1] === FACTION.CHESS },
  ];

  const state = {
    board,
    sides,
    matchup: matchupKey,
    turn: 0,
    castling,
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    history: [],
    captured: [[], []],
    positionCounts: {},
    status: 'playing',
    winner: null,
    endReason: null,
    inCheck: false,
    lastMove: null,
    options: {
      stalemateRule: options.stalemateRule || 'xiangqi_loss',
    },
  };

  const key = positionKey(state);
  state.positionCounts[key] = 1;
  return state;
}

export function cloneState(state) {
  return {
    board: cloneBoard(state.board),
    sides: [...state.sides],
    matchup: state.matchup,
    turn: state.turn,
    castling: [
      { K: state.castling[0].K, Q: state.castling[0].Q },
      { K: state.castling[1].K, Q: state.castling[1].Q },
    ],
    enPassant: state.enPassant ? { ...state.enPassant } : null,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    history: state.history.map((h) => ({ ...h })),
    captured: [
      state.captured[0].map((p) => ({ ...p })),
      state.captured[1].map((p) => ({ ...p })),
    ],
    positionCounts: { ...state.positionCounts },
    status: state.status,
    winner: state.winner,
    endReason: state.endReason,
    inCheck: state.inCheck,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    options: { ...state.options },
  };
}

export function positionKey(state) {
  let s = '';
  for (let r = 0; r < BOARD_SIZE; r++) {
    let empty = 0;
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = state.board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty) {
          s += empty;
          empty = 0;
        }
        s += p.side === 0 ? p.type : p.type.toLowerCase();
      }
    }
    if (empty) s += empty;
    if (r < 7) s += '/';
  }
  const c0 = (state.castling[0].K ? 'K' : '') + (state.castling[0].Q ? 'Q' : '');
  const c1 = (state.castling[1].K ? 'k' : '') + (state.castling[1].Q ? 'q' : '');
  const ep = state.enPassant ? `${state.enPassant.r},${state.enPassant.c}` : '-';
  return `${s} ${state.turn} ${c0 || '-'}${c1 || '-'} ${ep}`;
}

export function stateHash(state) {
  const str = `${positionKey(state)}|${state.halfMoveClock}|${state.fullMoveNumber}|${state.status}|${state.winner ?? '-'}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function serializeSnapshot(state) {
  return JSON.stringify(state);
}

export function deserializeSnapshot(raw) {
  return typeof raw === 'string' ? JSON.parse(raw) : cloneState(raw);
}

export function findRoyal(board, side) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (p && p.side === side && isRoyal(p.type)) {
        return { r, c, piece: p };
      }
    }
  }
  return null;
}

export function hasFlyingGeneral(board) {
  const r0 = findRoyal(board, 0);
  const r1 = findRoyal(board, 1);
  if (!r0 || !r1) return false;
  if (r0.piece.type !== 'G' && r1.piece.type !== 'G') return false;
  if (r0.c !== r1.c) return false;
  const minR = Math.min(r0.r, r1.r);
  const maxR = Math.max(r0.r, r1.r);
  for (let r = minR + 1; r < maxR; r++) {
    if (board[r][r0.c]) return false;
  }
  return true;
}

export function isSquareAttacked(board, tr, tc, bySide) {
  const attackerDir = bySide === 0 ? 1 : -1;

  for (const [dr, dc] of ORTHO) {
    let screenSeen = false;
    for (let dist = 1; dist < BOARD_SIZE; dist++) {
      const r = tr + dr * dist;
      const c = tc + dc * dist;
      if (!inBounds(r, c)) break;
      const p = board[r][c];
      if (!p) continue;
      if (!screenSeen) {
        if (p.side === bySide) {
          if (p.type === 'R' || p.type === 'Q' || p.type === 'C') return true;
          if (dist === 1) {
            if (p.type === 'K') return true;
            if (p.type === 'G' && inPalace(tr, tc, bySide)) return true;
            if (p.type === 'S') {
              if (r + attackerDir === tr && c === tc) return true;
              if (r === tr && hasCrossedRiver(r, bySide)) return true;
            }
          }
        }
        screenSeen = true;
      } else {
        if (p.side === bySide && p.type === 'X') return true;
        break;
      }
    }
  }

  for (const [dr, dc] of DIAG) {
    for (let dist = 1; dist < BOARD_SIZE; dist++) {
      const r = tr + dr * dist;
      const c = tc + dc * dist;
      if (!inBounds(r, c)) break;
      const p = board[r][c];
      if (!p) continue;
      if (p.side === bySide) {
        if (p.type === 'B' || p.type === 'Q') return true;
        if (dist === 1) {
          if (p.type === 'K') return true;
          if (p.type === 'A' && inPalace(tr, tc, bySide)) return true;
          if (p.type === 'P' && r + attackerDir === tr) return true;
        } else if (dist === 2 && p.type === 'E' && inOwnHalf(tr, bySide)) {
          return true;
        }
      }
      break;
    }
  }

  for (const [dr, dc] of KNIGHT_STEPS) {
    const sr = tr + dr;
    const sc = tc + dc;
    if (!inBounds(sr, sc)) continue;
    const p = board[sr][sc];
    if (!p || p.side !== bySide) continue;
    if (p.type === 'N') return true;
    if (p.type === 'H') {
      const legR = Math.abs(dr) === 2 ? sr - Math.sign(dr) : sr;
      const legC = Math.abs(dc) === 2 ? sc - Math.sign(dc) : sc;
      if (!board[legR][legC]) return true;
    }
  }

  return false;
}

export function isSideInCheck(state, side) {
  const royal = findRoyal(state.board, side);
  if (!royal) return false;
  return isSquareAttacked(state.board, royal.r, royal.c, 1 - side);
}

function generatePseudoMoves(state, r, c, includeMeta = false) {
  const board = state.board;
  const piece = board[r][c];
  if (!piece) return { moves: [], blockers: [] };

  const { side, type } = piece;
  const enemy = 1 - side;
  const dir = side === 0 ? 1 : -1;
  const moves = [];
  const blockers = [];

  const pushMove = (tr, tc, extra = {}) => {
    const target = board[tr][tc];
    moves.push({
      from: { r, c },
      to: { r: tr, c: tc },
      piece: { id: piece.id, type: piece.type, side: piece.side, faction: piece.faction },
      capture: target ? { id: target.id, type: target.type, side: target.side, faction: target.faction } : null,
      ...extra,
    });
  };

  if (type === 'P') {
    const promoRank = side === 0 ? 7 : 0;
    const startRank = side === 0 ? 1 : 6;
    const r1 = r + dir;
    if (inBounds(r1, c) && !board[r1][c]) {
      if (r1 === promoRank) {
        for (const promo of ['Q', 'R', 'B', 'N']) pushMove(r1, c, { promotion: promo });
      } else {
        pushMove(r1, c);
        const r2 = r + 2 * dir;
        if (r === startRank && inBounds(r2, c) && !board[r2][c]) {
          pushMove(r2, c, { doublePawnPush: true });
        }
      }
    }
    for (const dc of [-1, 1]) {
      const tc = c + dc;
      if (!inBounds(r1, tc)) continue;
      const target = board[r1][tc];
      if (target && target.side === enemy) {
        if (r1 === promoRank) {
          for (const promo of ['Q', 'R', 'B', 'N']) pushMove(r1, tc, { promotion: promo });
        } else {
          pushMove(r1, tc);
        }
      } else if (state.enPassant && state.enPassant.r === r1 && state.enPassant.c === tc && state.enPassant.side === enemy) {
        const epVictim = board[r][tc];
        if (epVictim && epVictim.side === enemy && epVictim.type === 'P') {
          moves.push({
            from: { r, c },
            to: { r: r1, c: tc },
            piece: { ...piece },
            capture: { ...epVictim },
            enPassantCapture: { r, c: tc },
          });
        }
      }
    }
  } else if (type === 'N') {
    for (const [dr, dc] of KNIGHT_STEPS) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc, { jump: true });
    }
  } else if (type === 'B' || type === 'R' || type === 'Q' || type === 'C') {
    const dirs = type === 'B' ? DIAG : type === 'Q' ? ALL_DIRS : ORTHO;
    for (const [dr, dc] of dirs) {
      for (let dist = 1; dist < BOARD_SIZE; dist++) {
        const tr = r + dr * dist;
        const tc = c + dc * dist;
        if (!inBounds(tr, tc)) break;
        const t = board[tr][tc];
        if (!t) {
          pushMove(tr, tc);
        } else {
          if (t.side === enemy) pushMove(tr, tc);
          break;
        }
      }
    }
  } else if (type === 'K') {
    for (const [dr, dc] of ALL_DIRS) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc);
    }
    const homeRank = side === 0 ? 0 : 7;
    if (r === homeRank && c === 4 && !isSquareAttacked(board, homeRank, 4, enemy)) {
      const rights = state.castling[side];
      if (rights.K) {
        const rook = board[homeRank][7];
        if (
          rook &&
          rook.side === side &&
          rook.type === 'R' &&
          !board[homeRank][5] &&
          !board[homeRank][6] &&
          !isSquareAttacked(board, homeRank, 5, enemy) &&
          !isSquareAttacked(board, homeRank, 6, enemy)
        ) {
          pushMove(homeRank, 6, { castle: 'K', rookFrom: { r: homeRank, c: 7 }, rookTo: { r: homeRank, c: 5 } });
        }
      }
      if (rights.Q) {
        const rook = board[homeRank][0];
        if (
          rook &&
          rook.side === side &&
          rook.type === 'R' &&
          !board[homeRank][1] &&
          !board[homeRank][2] &&
          !board[homeRank][3] &&
          !isSquareAttacked(board, homeRank, 3, enemy) &&
          !isSquareAttacked(board, homeRank, 2, enemy)
        ) {
          pushMove(homeRank, 2, { castle: 'Q', rookFrom: { r: homeRank, c: 0 }, rookTo: { r: homeRank, c: 3 } });
        }
      }
    }
  } else if (type === 'G') {
    for (const [dr, dc] of ORTHO) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inPalace(tr, tc, side)) continue;
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc);
    }
  } else if (type === 'A') {
    for (const [dr, dc] of DIAG) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inPalace(tr, tc, side)) continue;
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc);
    }
  } else if (type === 'E') {
    for (const [dr, dc, er, ec] of ELEPHANT_STEPS) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc) || !inOwnHalf(tr, side)) continue;
      const eyeR = r + er;
      const eyeC = c + ec;
      if (board[eyeR][eyeC]) {
        if (includeMeta) {
          blockers.push({
            r: eyeR,
            c: eyeC,
            kind: 'elephant_eye',
            label: 'Bị cản mắt Tượng',
            target: { r: tr, c: tc },
          });
        }
        continue;
      }
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc, { jump: true });
    }
  } else if (type === 'H') {
    const blockedLegs = new Map();
    for (const [dr, dc, lr, lc] of HORSE_STEPS) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const legR = r + lr;
      const legC = c + lc;
      if (board[legR][legC]) {
        if (includeMeta) {
          const k = `${legR},${legC}`;
          if (!blockedLegs.has(k)) {
            blockedLegs.set(k, {
              r: legR,
              c: legC,
              kind: 'horse_leg',
              label: 'Bị cản chân Mã',
              targets: [],
            });
          }
          blockedLegs.get(k).targets.push({ r: tr, c: tc });
        }
        continue;
      }
      const t = board[tr][tc];
      if (!t || t.side === enemy) pushMove(tr, tc, { jump: true });
    }
    if (includeMeta) {
      for (const entry of blockedLegs.values()) blockers.push(entry);
    }
  } else if (type === 'X') {
    for (const [dr, dc] of ORTHO) {
      let screen = null;
      for (let dist = 1; dist < BOARD_SIZE; dist++) {
        const tr = r + dr * dist;
        const tc = c + dc * dist;
        if (!inBounds(tr, tc)) break;
        const t = board[tr][tc];
        if (!screen) {
          if (!t) {
            pushMove(tr, tc);
          } else {
            screen = { r: tr, c: tc };
          }
        } else if (t) {
          if (t.side === enemy) {
            pushMove(tr, tc, { cannonCapture: true, screen: { ...screen } });
          }
          break;
        }
      }
    }
  } else if (type === 'S') {
    const fr = r + dir;
    if (inBounds(fr, c)) {
      const t = board[fr][c];
      if (!t || t.side === enemy) pushMove(fr, c);
    }
    if (hasCrossedRiver(r, side)) {
      for (const dc of [-1, 1]) {
        const tc = c + dc;
        if (!inBounds(r, tc)) continue;
        const t = board[r][tc];
        if (!t || t.side === enemy) pushMove(r, tc);
      }
    }
  }

  return { moves, blockers };
}

function testMoveLegality(board, move) {
  const { from, to, piece, castle, enPassantCapture, promotion } = move;
  const savedFrom = board[from.r][from.c];
  const savedTo = board[to.r][to.c];
  let savedEp = null;
  let savedRookFrom = null;
  let savedRookTo = null;

  board[from.r][from.c] = null;
  board[to.r][to.c] = promotion ? { ...savedFrom, type: promotion } : savedFrom;

  if (enPassantCapture) {
    savedEp = board[enPassantCapture.r][enPassantCapture.c];
    board[enPassantCapture.r][enPassantCapture.c] = null;
  }

  if (castle) {
    savedRookFrom = board[move.rookFrom.r][move.rookFrom.c];
    savedRookTo = board[move.rookTo.r][move.rookTo.c];
    board[move.rookFrom.r][move.rookFrom.c] = null;
    board[move.rookTo.r][move.rookTo.c] = savedRookFrom;
  }

  const flying = hasFlyingGeneral(board);
  let selfCheck = false;
  if (!flying) {
    const royal = findRoyal(board, piece.side);
    if (royal) selfCheck = isSquareAttacked(board, royal.r, royal.c, 1 - piece.side);
  }

  board[from.r][from.c] = savedFrom;
  board[to.r][to.c] = savedTo;
  if (enPassantCapture) board[enPassantCapture.r][enPassantCapture.c] = savedEp;
  if (castle) {
    board[move.rookFrom.r][move.rookFrom.c] = savedRookFrom;
    board[move.rookTo.r][move.rookTo.c] = savedRookTo;
  }

  if (flying) return { ok: false, reason: 'flying_general' };
  if (selfCheck) return { ok: false, reason: 'self_check' };
  return { ok: true, reason: null };
}

export function getLegalMovesForSquare(state, r, c) {
  const piece = state.board[r][c];
  if (!piece || piece.side !== state.turn || state.status !== 'playing') return [];
  const { moves } = generatePseudoMoves(state, r, c, false);
  const legal = [];
  for (const m of moves) {
    if (testMoveLegality(state.board, m).ok) legal.push(m);
  }
  return legal;
}

export function getPieceAnalysis(state, r, c) {
  const piece = state.board[r][c];
  if (!piece || piece.side !== state.turn || state.status !== 'playing') {
    return {
      legalMoves: [],
      blockers: [],
      cannonScreens: [],
      illegalReasons: new Map(),
    };
  }
  const { moves, blockers } = generatePseudoMoves(state, r, c, true);
  const legalMoves = [];
  const cannonScreens = [];
  const illegalReasons = new Map();

  for (const m of moves) {
    const res = testMoveLegality(state.board, m);
    if (res.ok) {
      legalMoves.push(m);
      if (m.screen) {
        cannonScreens.push({
          screen: m.screen,
          target: m.to,
        });
      }
    } else {
      illegalReasons.set(`${m.to.r},${m.to.c}`, res.reason);
    }
  }

  return { legalMoves, blockers, cannonScreens, illegalReasons };
}

export function getAllLegalMoves(state, side = state.turn) {
  if (state.status !== 'playing') return [];
  const savedTurn = state.turn;
  const all = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = state.board[r][c];
      if (!p || p.side !== side) continue;
      const { moves } = generatePseudoMoves(state, r, c, false);
      for (const m of moves) {
        if (testMoveLegality(state.board, m).ok) all.push(m);
      }
    }
  }
  state.turn = savedTurn;
  return all;
}

export function getDangerSquares(state, side) {
  const enemy = 1 - side;
  const danger = new Set();
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (isSquareAttacked(state.board, r, c, enemy)) {
        danger.add(`${r},${c}`);
      }
    }
  }
  return danger;
}

export function formatMoveNotation(move, isCheck, isCheckmate) {
  if (move.castle === 'K') return `O-O${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  if (move.castle === 'Q') return `O-O-O${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  const prefix = PIECE_NAMES_VI[move.piece.type];
  const sep = move.capture ? '×' : '→';
  const promo = move.promotion ? `=${PIECE_NAMES_VI[move.promotion]}` : '';
  const suffix = isCheckmate ? '#' : isCheck ? '+' : '';
  return `${prefix} ${sqName(move.from.r, move.from.c)}${sep}${sqName(move.to.r, move.to.c)}${promo}${suffix}`;
}

export function findMatchingLegalMove(state, from, to, promotion = null) {
  const legal = getLegalMovesForSquare(state, from.r, from.c);
  return (
    legal.find(
      (m) =>
        m.to.r === to.r &&
        m.to.c === to.c &&
        (!m.promotion || m.promotion === (promotion || 'Q'))
    ) || null
  );
}

export function applyMove(state, rawMove) {
  const move = findMatchingLegalMove(state, rawMove.from, rawMove.to, rawMove.promotion);
  if (!move) return null;

  const next = cloneState(state);
  const { from, to, piece, castle, enPassantCapture, promotion, doublePawnPush } = move;

  const moving = next.board[from.r][from.c];
  next.board[from.r][from.c] = null;

  let capturedPiece = next.board[to.r][to.c];
  if (enPassantCapture) {
    capturedPiece = next.board[enPassantCapture.r][enPassantCapture.c];
    next.board[enPassantCapture.r][enPassantCapture.c] = null;
  }

  if (promotion) {
    moving.type = promotion;
  }
  next.board[to.r][to.c] = moving;

  if (castle) {
    const rook = next.board[move.rookFrom.r][move.rookFrom.c];
    next.board[move.rookFrom.r][move.rookFrom.c] = null;
    next.board[move.rookTo.r][move.rookTo.c] = rook;
  }

  if (capturedPiece) {
    next.captured[piece.side].push({ ...capturedPiece });
  }

  if (piece.type === 'K') {
    next.castling[piece.side].K = false;
    next.castling[piece.side].Q = false;
  }
  if (from.r === 0 && from.c === 0) next.castling[0].Q = false;
  if (from.r === 0 && from.c === 7) next.castling[0].K = false;
  if (from.r === 7 && from.c === 0) next.castling[1].Q = false;
  if (from.r === 7 && from.c === 7) next.castling[1].K = false;
  if (to.r === 0 && to.c === 0) next.castling[0].Q = false;
  if (to.r === 0 && to.c === 7) next.castling[0].K = false;
  if (to.r === 7 && to.c === 0) next.castling[1].Q = false;
  if (to.r === 7 && to.c === 7) next.castling[1].K = false;

  if (doublePawnPush) {
    next.enPassant = {
      r: (from.r + to.r) / 2,
      c: from.c,
      side: piece.side,
    };
  } else {
    next.enPassant = null;
  }

  if (capturedPiece || piece.type === 'P' || piece.type === 'S') {
    next.halfMoveClock = 0;
  } else {
    next.halfMoveClock += 1;
  }

  if (state.turn === 1) next.fullMoveNumber += 1;
  next.turn = 1 - state.turn;

  next.inCheck = isSideInCheck(next, next.turn);
  const opponentMoves = getAllLegalMoves(next, next.turn);

  const key = positionKey(next);
  next.positionCounts[key] = (next.positionCounts[key] || 0) + 1;

  if (opponentMoves.length === 0) {
    if (next.inCheck) {
      next.status = 'checkmate';
      next.winner = state.turn;
      next.endReason = 'Chiếu hết (Checkmate)';
    } else {
      const rule = next.options.stalemateRule;
      if (rule === 'chess_draw' && next.sides[next.turn] === FACTION.CHESS) {
        next.status = 'stalemate_draw';
        next.winner = null;
        next.endReason = 'Hòa bí nước (Stalemate)';
      } else if (rule === 'always_draw') {
        next.status = 'stalemate_draw';
        next.winner = null;
        next.endReason = 'Hòa bí nước (Stalemate)';
      } else {
        next.status = 'stalemate_loss';
        next.winner = state.turn;
        next.endReason = 'Bí nước — Thua cuộc';
      }
    }
  } else if (next.positionCounts[key] >= 3) {
    next.status = 'threefold';
    next.winner = null;
    next.endReason = 'Hòa do lặp lại thế cờ 3 lần';
  } else if (next.halfMoveClock >= 100) {
    next.status = 'fifty_move';
    next.winner = null;
    next.endReason = 'Hòa theo luật 50 nước';
  }

  const notation = formatMoveNotation(move, next.inCheck, next.status === 'checkmate');
  const record = {
    ply: next.history.length + 1,
    side: state.turn,
    from: { ...from },
    to: { ...to },
    piece: { ...piece },
    capture: capturedPiece ? { ...capturedPiece } : null,
    promotion: promotion || null,
    castle: castle || null,
    rookFrom: move.rookFrom ? { ...move.rookFrom } : null,
    rookTo: move.rookTo ? { ...move.rookTo } : null,
    enPassantCapture: enPassantCapture ? { ...enPassantCapture } : null,
    cannonCapture: !!move.cannonCapture,
    screen: move.screen ? { ...move.screen } : null,
    jump: !!move.jump,
    inCheck: next.inCheck,
    isCheckmate: next.status === 'checkmate',
    notation,
    hash: stateHash(next),
  };

  next.lastMove = record;
  next.history.push(record);
  return next;
}

export function applyMoveFast(state, move) {
  const board = cloneBoard(state.board);
  const { from, to, piece, castle, enPassantCapture, promotion, doublePawnPush } = move;
  const moving = board[from.r][from.c];
  board[from.r][from.c] = null;
  if (enPassantCapture) board[enPassantCapture.r][enPassantCapture.c] = null;
  if (promotion) moving.type = promotion;
  board[to.r][to.c] = moving;
  if (castle) {
    const rook = board[move.rookFrom.r][move.rookFrom.c];
    board[move.rookFrom.r][move.rookFrom.c] = null;
    board[move.rookTo.r][move.rookTo.c] = rook;
  }

  const castling = [
    { K: state.castling[0].K, Q: state.castling[0].Q },
    { K: state.castling[1].K, Q: state.castling[1].Q },
  ];
  if (piece.type === 'K') {
    castling[piece.side].K = false;
    castling[piece.side].Q = false;
  }
  if ((from.r === 0 && from.c === 0) || (to.r === 0 && to.c === 0)) castling[0].Q = false;
  if ((from.r === 0 && from.c === 7) || (to.r === 0 && to.c === 7)) castling[0].K = false;
  if ((from.r === 7 && from.c === 0) || (to.r === 7 && to.c === 0)) castling[1].Q = false;
  if ((from.r === 7 && from.c === 7) || (to.r === 7 && to.c === 7)) castling[1].K = false;

  return {
    board,
    sides: state.sides,
    turn: 1 - state.turn,
    castling,
    enPassant: doublePawnPush ? { r: (from.r + to.r) / 2, c: from.c, side: piece.side } : null,
    status: 'playing',
    options: state.options,
  };
}

export function getMaterialScore(board) {
  let s0 = 0;
  let s1 = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.side === 0) s0 += MATERIAL_DISPLAY[p.type] || 0;
      else s1 += MATERIAL_DISPLAY[p.type] || 0;
    }
  }
  return [s0, s1];
}

export function isPromotionMove(state, from, to) {
  const p = state.board[from.r][from.c];
  if (!p || p.type !== 'P') return false;
  const promoRank = p.side === 0 ? 7 : 0;
  if (to.r !== promoRank) return false;
  return getLegalMovesForSquare(state, from.r, from.c).some((m) => m.to.r === to.r && m.to.c === to.c);
}

export function reconstructStateAtPly(initialOptions, history, ply) {
  let s = createInitialState(initialOptions);
  const limit = Math.max(0, Math.min(ply, history.length));
  for (let i = 0; i < limit; i++) {
    const h = history[i];
    const next = applyMove(s, { from: h.from, to: h.to, promotion: h.promotion });
    if (!next) break;
    s = next;
  }
  return s;
}

export { FILES };
