import { computeBestMove } from '../engine/ai.js';

self.onmessage = (e) => {
  const { id, state, difficulty } = e.data;
  try {
    const move = computeBestMove(state, difficulty);
    self.postMessage({ id, move });
  } catch (err) {
    self.postMessage({ id, move: null, error: String(err) });
  }
};
