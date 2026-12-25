// Four in a Row with no browser: the rules.
//   node apps/games/tests/four.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const { COLS, ROWS, LINES, Four, cell } = await import('../four-rules.js');
const play = (cols, o) => cols.reduce((g, c) => (g.drop(c), g), new Four(o));

await check('there are 69 ways to make four', () => assert.equal(LINES.length, 69));
await check('every one of them wins, and nothing less does', () => {
  for (const l of LINES) {
    const g = new Four();
    // stand the other player's discs under and round it, never four together, then fill the line
    l.slice(0, 3).forEach((i) => (g.cells[i] = 0));
    const last = l[3],
      col = last % COLS;
    for (let r = 0; r < Math.floor(last / COLS); r++) if (g.cells[cell(col, r)] === null) g.cells[cell(col, r)] = 9; // propped up
    const d = g.drop(col);
    assert.equal(d.at, last);
    assert.equal(g.winner, 0);
    assert.deepEqual([...g.four].sort((a, b) => a - b), [...l].sort((a, b) => a - b));
    assert.equal(g.drop(0), null, 'nothing drops once it is won');
  }
  assert.equal(play([0, 1, 0, 1, 0]).winner, null);
  assert.equal(play([0, 1, 0, 1, 0, 1, 0]).winner, 0);
});
await check('no wrapping round the edges', () => {
  const g = new Four();
  [cell(5, 0), cell(6, 0), cell(0, 1)].forEach((i) => (g.cells[i] = 0));
  g.cells[cell(0, 0)] = 9;
  g.cells[cell(1, 0)] = 9;
  g.drop(1);
  assert.equal(g.winner, null);
});
await check('a full column takes no more; a full rack is over', () => {
  const g = play([0, 0, 0, 0, 0, 0]);
  assert.equal(g.drop(0), null);
  assert.ok(!g.open.includes(0));
  assert.equal(g.now, 0, 'and it is still the same turn');
  let ties = 0;
  const random = seeded(3);
  for (let n = 0; n < 3000; n++) {
    const h = new Four({ first: n % 2 });
    while (!h.over) h.drop(h.open[Math.floor(random() * h.open.length)]);
    if (h.winner === null) assert.equal(h.moves.length, COLS * ROWS), ties++;
  }
  assert.ok(ties > 0);
});
done();
