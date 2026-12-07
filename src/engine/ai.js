import { BOARD_SIZE, PIECE_VALUES, hasCrossedRiver } from './constants.js';
import { getAllLegalMoves, applyMoveFast, isSideInCheck } from './rules.js';

const PST = {
  P: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [6, 10, 10, -14, -14, 10, 10, 6],
    [5, -4, -6, 6, 6, -6, -4, 5],
    [4, 4, 8, 22, 22, 8, 4, 4],
    [10, 10, 14, 28, 28, 14, 10, 10],
    [22, 22, 28, 36, 36, 28, 22, 22],
    [55, 55, 60, 65, 65, 60, 55, 55],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  N: [
    [-40, -28, -20, -20, -20, -20, -28, -40],
    [-28, -12, 0, 4, 4, 0, -12, -28],
    [-20, 4, 14, 18, 18, 14, 4, -20],
    [-20, 6, 18, 26, 26, 18, 6, -20],
    [-20, 6, 18, 26, 26, 18, 6, -20],
    [-20, 4, 16, 20, 20, 16, 4, -20],
    [-28, -12, 0, 4, 4, 0, -12, -28],
    [-40, -28, -20, -20, -20, -20, -28, -40],
  ],
  B: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 6, 0, 0, 0, 0, 6, -10],
    [-10, 10, 12, 14, 14, 12, 10, -10],
    [-10, 4, 14, 18, 18, 14, 4, -10],
    [-10, 6, 14, 18, 18, 14, 6, -10],
    [-10, 10, 12, 14, 14, 12, 10, -10],
    [-10, 4, 0, 0, 0, 0, 4, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  R: [
    [0, 4, 8, 12, 12, 8, 4, 0],
    [-4, 0, 4, 6, 6, 4, 0, -4],
    [-4, 0, 4, 6, 6, 4, 0, -4],
    [-4, 0, 6, 10, 10, 6, 0, -4],
    [4, 8, 10, 14, 14, 10, 8, 4],
    [8, 12, 14, 18, 18, 14, 12, 8],
    [14, 20, 22, 24, 24, 22, 20, 14],
    [6, 10, 12, 14, 14, 12, 10, 6],
  ],
  Q: [
    [-18, -10, -8, -4, -4, -8, -10, -18],
    [-10, 0, 4, 4, 4, 4, 0, -10],
    [-8, 4, 10, 12, 12, 10, 4, -8],
    [-4, 4, 12, 16, 16, 12, 4, -4],
    [-4, 4, 12, 16, 16, 12, 4, -4],
    [-8, 4, 10, 12, 12, 10, 4, -8],
    [-10, 0, 4, 4, 4, 4, 0, -10],
    [-18, -10, -8, -4, -4, -8, -10, -18],
  ],
  K: [
    [20, 28, 12, -4, 0, 12, 28, 20],
    [14, 16, -4, -10, -10, -4, 16, 14],
    [-12, -16, -20, -24, -24, -20, -16, -12],
    [-22, -26, -30, -34, -34, -30, -26, -22],
    [-28, -32, -36, -40, -40, -36, -32, -28],
    [-30, -36, -40, -44, -44, -40, -36, -30],
    [-30, -36, -40, -44, -44, -40, -36, -30],
    [-30, -36, -40, -44, -44, -40, -36, -30],
  ],
  G: [
    [0, 0, 0, 8, 16, 8, 0, 0],
    [0, 0, 0, 4, 10, 4, 0, 0],
    [0, 0, 0, -4, 0, -4, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  A: [
    [0, 0, 0, 8, 0, 8, 0, 0],
    [0, 0, 0, 0, 18, 0, 0, 0],
    [0, 0, 0, 8, 0, 8, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  E: [
    [0, 0, 8, 0, 0, 8, 0, 0],
    [0, 4, 0, 12, 12, 0, 4, 0],
    [6, 0, 10, 0, 14, 0, 10, 6],
    [0, 8, 0, 12, 12, 0, 8, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  H: [
    [-16, -6, 0, 4, 4, 0, -6, -16],
    [-8, 4, 10, 12, 12, 10, 4, -8],
    [-4, 10, 18, 20, 20, 18, 10, -4],
    [0, 12, 20, 24, 24, 20, 12, 0],
    [4, 14, 22, 28, 28, 22, 14, 4],
    [4, 16, 22, 26, 26, 22, 16, 4],
    [-4, 8, 14, 16, 16, 14, 8, -4],
    [-14, -4, 4, 6, 6, 4, -4, -14],
  ],
  C: [
    [0, 6, 8, 14, 14, 8, 6, 0],
    [4, 10, 10, 14, 14, 10, 10, 4],
    [4, 10, 12, 16, 16, 12, 10, 4],
    [6, 12, 16, 20, 20, 16, 12, 6],
    [10, 16, 18, 24, 24, 18, 16, 10],
    [12, 18, 20, 24, 24, 20, 18, 12],
    [14, 20, 22, 26, 26, 22, 20, 14],
    [8, 14, 16, 18, 18, 16, 14, 8],
  ],
  X: [
    [4, 8, 10, 14, 14, 10, 8, 4],
    [6, 14, 14, 22, 22, 14, 14, 6],
    [6, 12, 16, 24, 24, 16, 12, 6],
    [4, 10, 14, 20, 20, 14, 10, 4],
    [4, 10, 14, 20, 20, 14, 10, 4],
    [6, 12, 14, 18, 18, 14, 12, 6],
    [8, 14, 16, 20, 20, 16, 14, 8],
    [4, 8, 10, 12, 12, 10, 8, 4],
  ],
  S: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [4, 0, 8, 10, 10, 8, 0, 4],
    [8, 10, 14, 18, 18, 14, 10, 8],
    [22, 28, 34, 42, 42, 34, 28, 22],
    [28, 36, 44, 52, 52, 44, 36, 28],
    [32, 42, 50, 56, 56, 50, 42, 32],
    [18, 24, 28, 32, 32, 28, 24, 18],
  ],
};

function evaluateBoard(state) {
  const board = state.board;
  let score = 0;

  for (let r = 0; r < BOARD_SIZE; r++) {
    const row = board[r];
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = row[c];
      if (!p) continue;
      const base = PIECE_VALUES[p.type] || 0;
      const table = PST[p.type];
      const pr = p.side === 0 ? r : 7 - r;
      let bonus = table ? table[pr][c] : 0;

      if (p.type === 'S' && hasCrossedRiver(r, p.side)) {
        bonus += 45;
      }

      if (p.side === 0) score += base + bonus;
      else score -= base + bonus;
    }
  }

  return state.turn === 0 ? score : -score;
}

function scoreMove(m) {
  let s = 0;
  if (m.capture) {
    s += 10000 + (PIECE_VALUES[m.capture.type] || 100) * 10 - (PIECE_VALUES[m.piece.type] || 100);
  }
  if (m.promotion) {
    s += 8000 + (PIECE_VALUES[m.promotion] || 0);
  }
  if (m.castle) s += 450;
  if (m.cannonCapture) s += 200;
  const centerBonus = 3.5 - Math.abs(m.to.c - 3.5) + (3.5 - Math.abs(m.to.r - 3.5));
  s += centerBonus * 8;
  return s;
}

function orderMoves(moves) {
  moves.sort((a, b) => scoreMove(b) - scoreMove(a));
  return moves;
}

function quiescence(state, alpha, beta, qDepth, deadline, ctx) {
  if (ctx.aborted || (ctx.nodes++ & 1023) === 0 && performance.now() > deadline) {
    ctx.aborted = true;
    return 0;
  }

  const standPat = evaluateBoard(state);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const all = getAllLegalMoves(state, state.turn);
  const captures = all.filter((m) => m.capture || m.promotion);
  if (captures.length === 0) return alpha;
  orderMoves(captures);

  for (const m of captures) {
    const next = applyMoveFast(state, m);
    const val = -quiescence(next, -beta, -alpha, qDepth - 1, deadline, ctx);
    if (ctx.aborted) return 0;
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
  }
  return alpha;
}

function negamax(state, depth, alpha, beta, ply, deadline, ctx) {
  if (ctx.aborted || ((ctx.nodes++ & 1023) === 0 && performance.now() > deadline)) {
    ctx.aborted = true;
    return 0;
  }

  const moves = getAllLegalMoves(state, state.turn);
  if (moves.length === 0) {
    if (isSideInCheck(state, state.turn)) {
      return -100000 + ply * 10;
    }
    if (
      state.options.stalemateRule === 'always_draw' ||
      (state.options.stalemateRule === 'chess_draw' && state.sides[state.turn] === 'chess')
    ) {
      return 0;
    }
    return -95000 + ply * 10;
  }

  if (depth <= 0) {
    return ctx.useQuiescence ? quiescence(state, alpha, beta, ctx.qMax, deadline, ctx) : evaluateBoard(state);
  }

  orderMoves(moves);

  let best = -Infinity;
  for (const m of moves) {
    const next = applyMoveFast(state, m);
    const val = -negamax(next, depth - 1, -beta, -alpha, ply + 1, deadline, ctx);
    if (ctx.aborted) return 0;
    if (val > best) best = val;
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
  }
  return best;
}

export function computeBestMove(state, difficulty = 'medium') {
  const moves = getAllLegalMoves(state, state.turn);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  const cfg =
    difficulty === 'easy'
      ? { maxDepth: 2, budgetMs: 320, useQuiescence: false, qMax: 0, jitter: 65 }
      : difficulty === 'hard'
        ? { maxDepth: 4, budgetMs: 1450, useQuiescence: true, qMax: 3, jitter: 0 }
        : { maxDepth: 3, budgetMs: 750, useQuiescence: true, qMax: 2, jitter: 12 };

  const deadline = performance.now() + cfg.budgetMs;
  orderMoves(moves);

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    const ctx = { nodes: 0, aborted: false, useQuiescence: cfg.useQuiescence, qMax: cfg.qMax };
    let iterBest = moves[0];
    let iterScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (const m of moves) {
      const next = applyMoveFast(state, m);
      let score = -negamax(next, depth - 1, -beta, -alpha, 1, deadline, ctx);
      if (ctx.aborted) break;
      if (cfg.jitter > 0) {
        score += (Math.random() * 2 - 1) * cfg.jitter;
      }
      if (score > iterScore) {
        iterScore = score;
        iterBest = m;
      }
      if (score > alpha) alpha = score;
    }

    if (!ctx.aborted) {
      bestMove = iterBest;
      bestScore = iterScore;
      const idx = moves.indexOf(bestMove);
      if (idx > 0) {
        moves.splice(idx, 1);
        moves.unshift(bestMove);
      }
      if (Math.abs(bestScore) > 90000) break;
    } else {
      break;
    }
  }

  return bestMove;
}
