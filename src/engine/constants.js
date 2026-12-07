export const BOARD_SIZE = 8;

export const FILES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const FACTION = {
  CHESS: 'chess',
  XIANGQI: 'xiangqi',
};

export const MATCHUPS = {
  chess_vs_xiangqi: { label: 'Cờ Vua vs Cờ Tướng', sides: [FACTION.CHESS, FACTION.XIANGQI] },
  xiangqi_vs_chess: { label: 'Cờ Tướng vs Cờ Vua (Đảo)', sides: [FACTION.XIANGQI, FACTION.CHESS] },
  chess_vs_chess: { label: 'Cờ Vua vs Cờ Vua', sides: [FACTION.CHESS, FACTION.CHESS] },
  xiangqi_vs_xiangqi: { label: 'Cờ Tướng vs Cờ Tướng', sides: [FACTION.XIANGQI, FACTION.XIANGQI] },
};

export const PIECE_VALUES = {
  K: 20000,
  Q: 900,
  R: 500,
  B: 330,
  N: 320,
  P: 100,
  G: 20000,
  C: 500,
  X: 460,
  H: 300,
  E: 210,
  A: 200,
  S: 100,
};

export const MATERIAL_DISPLAY = {
  K: 0,
  Q: 9,
  R: 5,
  B: 3,
  N: 3,
  P: 1,
  G: 0,
  C: 5,
  X: 4.5,
  H: 3,
  E: 2,
  A: 2,
  S: 1,
};

export const PIECE_NAMES_VI = {
  K: 'Vua',
  Q: 'Hậu',
  R: 'Xe',
  B: 'Tượng',
  N: 'Mã',
  P: 'Tốt',
  G: 'Tướng',
  A: 'Sĩ',
  E: 'Tượng',
  H: 'Mã',
  C: 'Xe',
  X: 'Pháo',
  S: 'Tốt',
};

export const XIANGQI_GLYPHS_BLACK = {
  G: '將',
  A: '士',
  E: '象',
  H: '馬',
  C: '車',
  X: '炮',
  S: '卒',
};

export const XIANGQI_GLYPHS_RED = {
  G: '帥',
  A: '仕',
  E: '相',
  H: '傌',
  C: '俥',
  X: '砲',
  S: '兵',
};

export const CHESS_SYMBOLS = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
};

export const CHESS_SYMBOLS_DARK = {
  K: '♚',
  Q: '♛',
  R: '♜',
  B: '♝',
  N: '♞',
  P: '♟',
};

export function sqName(r, c) {
  return `${FILES[c]}${r + 1}`;
}

export function isRoyal(type) {
  return type === 'K' || type === 'G';
}

export function getPieceGlyph(piece) {
  if (piece.faction === FACTION.XIANGQI) {
    return piece.side === 0 ? XIANGQI_GLYPHS_RED[piece.type] : XIANGQI_GLYPHS_BLACK[piece.type];
  }
  return piece.side === 0 ? CHESS_SYMBOLS[piece.type] : CHESS_SYMBOLS_DARK[piece.type];
}

export function inBounds(r, c) {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function inPalace(r, c, side) {
  if (c < 3 || c > 5) return false;
  return side === 0 ? r >= 0 && r <= 2 : r >= 5 && r <= 7;
}

export function inOwnHalf(r, side) {
  return side === 0 ? r <= 3 : r >= 4;
}

export function hasCrossedRiver(r, side) {
  return side === 0 ? r >= 4 : r <= 3;
}
