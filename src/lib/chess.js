/* A tiny puzzle board: real positions, one right answer per move. */
import { KNIGHT } from './halftone.js';

const base = 'M24 90h52v-8H24z';
const SHAPE = {
  p: 'M50 18a14 14 0 0 1 9 25c1 14 5 26 13 36H28c8-10 12-22 13-36a14 14 0 0 1 9-25zM24 90h52v-8H24z',
  r: `M28 16h11v9h6v-9h10v9h6v-9h11v24l-7 6 3 33H32l3-33-7-6z${base}`,
  n: KNIGHT,
  b: `M50 10a6 6 0 0 1 4 10c10 8 16 18 14 28-1 6-4 9-8 11 1 8 4 14 8 20H32c4-6 7-12 8-20-4-2-7-5-8-11-2-10 4-20 14-28a6 6 0 0 1 4-10z${base}`,
  q: `M20 26l14 16 5-24 11 22 11-22 5 24 14-16-10 53H30z${base}`,
  k: `M46 8h8v8h8v8h-8v9c12-6 28 0 26 16-1 12-9 18-12 30H32c-3-12-11-18-12-30-2-16 14-22 26-16v-9h-8v-8h8z${base}`,
};
const NAME = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };

const sq = (s) => (8 - +s[1]) * 8 + s.charCodeAt(0) - 97;
const label = (i) => String.fromCharCode(97 + (i % 8)) + (8 - (i >> 3));

export class Puzzle {
  constructor([fen, moves, rating]) { this.fen = fen; this.moves = moves.split(' '); this.rating = rating; this.reset(); }
  reset() {
    this.cells = [];
    for (const c of this.fen.split(' ')[0].replaceAll('/', '')) this.cells.push(...(/\d/.test(c) ? Array(+c).fill('') : [c]));
    this.white = this.fen.split(' ')[1] === 'b';
    this.at = 0; this.pick = -1; this.note = ''; this.done = false; this.hint = false;
    this.play(this.moves[this.at++]);
  }
  play(m) {
    const a = sq(m), b = sq(m.slice(2)); let p = this.cells[a];
    if (m[4]) p = p === 'P' ? m[4].toUpperCase() : m[4];
    this.cells[b] = p; this.cells[a] = ''; this.last = [a, b];
  }
  mine(i) { const p = this.cells[i]; return p && (p === p.toUpperCase()) === this.white; }
  tap(i) {
    if (this.done) return;
    this.note = '';
    if (this.mine(i)) { this.pick = this.pick === i ? -1 : i; return; }
    if (this.pick < 0) return;
    const want = this.moves[this.at];
    if (this.pick === sq(want) && i === sq(want.slice(2))) {
      this.play(want); this.at++; this.pick = -1; this.hint = false;
      if (this.at >= this.moves.length) { this.done = true; this.note = 'Checkmate.'; } else { this.play(this.moves[this.at++]); this.note = 'Good. Finish it.'; }
    } else { this.pick = -1; this.note = 'Not that one. Look again.'; }
  }
  get says() { return this.note || `${this.white ? 'White' : 'Black'} to move.`; }
  html() {
    const from = this.hint ? sq(this.moves[this.at] || 'a1') : -1;
    const order = [...Array(64).keys()]; if (!this.white) order.reverse();
    return `<div class="board" role="group" aria-label="Chess board">${order.map((i) => {
      const p = this.cells[i], k = p.toLowerCase(), dark = ((i >> 3) + i) % 2;
      const cls = [dark ? 'd' : '', i === this.pick ? 'pick' : '', this.last.includes(i) ? 'last' : '', i === from ? 'hint' : ''].join(' ');
      return `<button type="button" class="${cls}" data-sq="${i}" aria-label="${label(i)}${p ? `, ${p === k ? 'black' : 'white'} ${NAME[k]}` : ''}">${p ? `<svg viewBox="0 0 100 100" class="${p === k ? 'bk' : 'wh'}"><path d="${SHAPE[k]}"/></svg>` : ''}</button>`;
    }).join('')}</div>`;
  }
}
