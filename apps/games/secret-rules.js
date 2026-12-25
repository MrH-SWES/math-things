// Secret Rule: what can be built, what a rule can say, and how a guess is checked. No drawing here.
//
// It is played the way Looney Labs' Zendo is played, from its makers' rules, with our own pieces, tiles and name.
// Somebody holds a secret rule about how things are built: the Garden does, or a person. Two things stand there to
// begin with, one that follows it and one that doesn't. On your turn you build something and it is marked. Whoever
// said beforehand which way it would go, and was right, earns a token; a token buys a try at naming the rule. A
// wrong try is answered with something new that shows why it's wrong. The first to name the rule wins.
//
// A piece is { m, s, up }: what it's made of, its shape, and whether it stands. A thing built is a list of stacks,
// each a list of pieces from the bottom up.
export const MADE = ['white', 'wood', 'black'],
  SHAPES = ['brick', 'can', 'cone'],
  POSES = ['stand', 'lie', 'top'], // 'top': resting on another piece, whichever way it lies
  MOST = 5, // pieces in one thing
  HIGH = 3; // and in one stack
export const HOWMANY = ['all', 'some', 'none', 1, 2, 3];

// Only something flat holds another up: a brick either way, a can standing.
export const holds = (p) => p.s === 'brick' || (p.s === 'can' && p.up);
export const canStack = (stack) => stack.length > 0 && stack.length < HIGH && holds(stack.at(-1));
export const pieces = (built) => built.flatMap((stack) => stack.map((p, i) => ({ ...p, on: i > 0 })));
export const size = (built) => built.reduce((n, s) => n + s.length, 0);

// A rule: { q, m, s, p }. q is one of HOWMANY; m, s and p are what the pieces have to be, or null for any.
// 'all' of the pieces are like that, 'some' (one or more) are, 'none' are, or exactly that many.
export const like = (r, x) => (!r.m || x.m === r.m) && (!r.s || x.s === r.s) && (!r.p || (r.p === 'top' ? x.on : x.up === (r.p === 'stand')));
export function says(q, k, n) {
  return q === 'all' ? k === n : q === 'some' ? k > 0 : q === 'none' ? k === 0 : k === q;
}
export function follows(rule, built) {
  const l = pieces(built);
  return says(rule.q, l.filter((x) => like(rule, x)).length, l.length);
}
export const traits = (r) => [r.m, r.s, r.p].filter(Boolean).length;
export const sameRule = (a, b) => a.q === b.q && a.m === b.m && a.s === b.s && a.p === b.p;

// ── TWO RULES AT ONCE ── Everything that can be built, boiled down to what two rules could notice: how many pieces, how
// many the first is about and how many the second is. For every such trio, the stacks that make it.
const KINDS = MADE.flatMap((m) => SHAPES.flatMap((s) => [true, false].map((up) => ({ m, s, up }))));
function reach(a, b) {
  // kinds of piece that look the same to both rules
  const sort = (on) => {
    const out = new Map();
    for (const k of KINDS) {
      const x = { ...k, on },
        key = `${+like(a, x)}${+like(b, x)}${+holds(k)}`;
      if (!out.has(key)) out.set(key, { a: +like(a, x), b: +like(b, x), holds: holds(k), all: [] });
      out.get(key).all.push(k);
    }
    return [...out.values()];
  };
  const low = sort(false),
    high = sort(true),
    stacks = [];
  const grow = (stack) => {
    stacks.push({ n: stack.length, a: stack.reduce((t, x) => t + x.a, 0), b: stack.reduce((t, x) => t + x.b, 0), stack });
    if (stack.length < HIGH && stack.at(-1).holds) for (const x of high) grow([...stack, x]);
  };
  for (const x of low) grow([x]);
  const shapes = new Map(); // one stack of each sort is enough to know what can be reached; keep them all to choose from
  for (const s of stacks) {
    const key = `${s.n},${s.a},${s.b}`;
    shapes.has(key) ? shapes.get(key).push(s) : shapes.set(key, [s]);
  }
  const kinds = [...shapes.values()].map((l) => ({ n: l[0].n, a: l[0].a, b: l[0].b, l }));
  const at = new Map([['0,0,0', []]]);
  for (let n = 1; n <= MOST; n++)
    for (const k of kinds) {
      if (k.n > n) continue;
      for (let x = 0; x <= n - k.n; x++)
        for (let y = 0; y <= n - k.n; y++)
          if (at.has(`${n - k.n},${x},${y}`)) {
            const key = `${n},${x + k.a},${y + k.b}`;
            at.has(key) ? at.get(key).push(k) : at.set(key, [k]);
          }
    }
  return at;
}
const pick = (l, random) => l[Math.floor(random() * l.length)];
function make(at, n, a, b, random) {
  const built = [];
  while (n) {
    const k = pick(at.get(`${n},${a},${b}`), random);
    built.push(pick(k.l, random).stack.map((x) => ({ ...pick(x.all, random) })));
    (n -= k.n), (a -= k.a), (b -= k.b);
  }
  return built;
}
// Something that one of two rules is true of and the other isn't, as small as can be. Null: they mean the same.
export function difference(rule, guess, random = Math.random) {
  const at = reach(rule, guess);
  for (let n = 1; n <= MOST; n++) {
    const list = [];
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) if (at.has(`${n},${a},${b}`) && says(rule.q, a, n) !== says(guess.q, b, n)) list.push([a, b]);
    if (list.length) return make(at, n, ...pick(list, random), random);
  }
  return null;
}
// Something with about this many pieces that follows a rule, or that doesn't.
export function example(rule, yes, many, random = Math.random) {
  const at = reach(rule, rule);
  const list = [];
  for (let n = 1; n <= 4; n++) for (let a = 0; a <= n; a++) if (at.has(`${n},${a},${a}`) && says(rule.q, a, n) === yes) list.push([Math.abs(n - many), n, a]);
  if (!list.length) return null;
  const near = Math.min(...list.map((x) => x[0])),
    [, n, a] = pick(list.filter((x) => x[0] === near), random);
  return make(at, n, a, a, random);
}
// Can it be followed, and can it be broken?
export const fair = (rule) => !!example(rule, true, 2) && !!example(rule, false, 2);

// ── THE RULES THERE ARE ── three steps of difficulty
const ONE = [...MADE.map((m) => ({ m })), ...SHAPES.map((s) => ({ s })), ...POSES.map((p) => ({ p }))];
const TWO = ONE.flatMap((a, i) => ONE.slice(i + 1).map((b) => ({ ...a, ...b }))).filter((x) => Object.keys(x).length === 2);
const full = (q, x) => ({ q, m: null, s: null, p: null, ...x });
export const LEVELS = [
  // 1: all, some or none of one thing: all wood, a cone somewhere, nothing lying down
  ['all', 'some', 'none'].flatMap((q) => ONE.map((x) => full(q, x))),
  // 2: exactly so many: two pieces, one black, three standing
  [1, 2, 3].flatMap((q) => [{}, ...ONE].map((x) => full(q, x))),
  // 3: two things at once: a wooden cone, no black piece on top of another
  ['all', 'some', 'none', 1, 2].flatMap((q) => TWO.map((x) => full(q, x))),
].map((l) => l.filter(fair));
export const secret = (level, random = Math.random) => ({ ...pick(LEVELS[level - 1], random) });

// The tiles a guess can be made of at each step.
export const TILES = {
  q: { 1: ['all', 'some', 'none'], 2: [1, 2, 3], 3: ['all', 'some', 'none', 1, 2] },
  most: { 1: 1, 2: 1, 3: 2 }, // how many traits a rule has there
};

export class Secret {
  // `alone`: one player, no tokens. `leader`: a person holds the rule, and marks.
  constructor({ players = 2, first = 0, level = 1, leader = false, random = Math.random, rule = null } = {}) {
    Object.assign(this, { players, level, leader, random, now: first, alone: players === 1 });
    this.rule = leader ? null : (rule ?? secret(level, random));
    this.shown = []; // { built, yes, by }: by is a player, or null for the one who holds the rule
    this.tokens = Array(players).fill(0);
    this.said = Array(players).fill(null); // which way each thinks it will go, before it's marked
    this.winner = null;
    this.tries = 0;
    this.phase = leader ? 'first' : 'build'; // first (a leader's two) · build · guess · answer (a leader's reply) · over
    if (!leader) for (const yes of random() < 0.5 ? [true, false] : [false, true]) this.shown.push({ built: example(this.rule, yes, 2 + Math.floor(random() * 2), random), yes, by: null });
  }
  get over() {
    return this.phase === 'over';
  }
  // Which way do you think it will go? Anybody may say, and change their mind, until it's marked.
  say(p, yes) {
    if (this.phase !== 'build' || this.alone) return false;
    this.said[p] = this.said[p] === yes ? null : yes;
    return true;
  }
  // Mark what's been built. A leader says which way; the Garden knows.
  mark(built, yes = null) {
    if (!['build', 'first', 'answer'].includes(this.phase) || !size(built) || (this.leader && yes === null)) return null;
    const was = this.phase,
      ok = this.leader ? yes : follows(this.rule, built),
      by = was === 'build' ? this.now : null;
    this.shown.push({ built, yes: ok, by });
    const right = was === 'build' ? this.said.flatMap((s, p) => (s === ok ? [p] : [])) : [];
    right.forEach((p) => this.tokens[p]++);
    this.said.fill(null);
    if (was === 'first') this.phase = this.shown.some((x) => x.yes) && this.shown.some((x) => !x.yes) ? 'build' : 'first';
    else if (this.alone && !this.leader) this.phase = 'build';
    else if (this.tokens[this.now] || this.alone) this.phase = 'guess';
    else this.next();
    return { yes: ok, by, right };
  }
  get mayGuess() {
    return !this.leader && (this.phase === 'guess' || (this.alone && this.phase === 'build'));
  }
  // Try to name the rule. Answers { against } if something already standing there shows it's wrong, which costs nothing;
  // { won }; or { reply }, something new that shows it.
  guess(g) {
    if (!this.mayGuess) return null;
    const against = this.shown.findIndex((x) => follows(g, x.built) !== x.yes);
    if (against >= 0) return { against };
    if (!this.alone) this.tokens[this.now]--;
    this.tries++;
    const built = difference(this.rule, g, this.random);
    if (!built) return (this.winner = this.now), (this.phase = 'over'), { won: true };
    const reply = { built, yes: follows(this.rule, built), by: null };
    this.shown.push(reply);
    if (!this.alone && !this.tokens[this.now]) this.next();
    return { reply };
  }
  // With a leader the guess is spoken: it costs a token, and then the leader answers.
  ask() {
    if (!this.leader || this.phase !== 'guess' || (!this.alone && !this.tokens[this.now])) return false;
    if (!this.alone) this.tokens[this.now]--;
    this.tries++;
    this.phase = 'answer';
    return true;
  }
  right() {
    if (this.phase !== 'answer') return false;
    this.winner = this.now;
    this.phase = 'over';
    return true;
  }
  pass() {
    if (this.phase !== 'guess') return false;
    this.next();
    return true;
  }
  giveUp() {
    if (this.over) return false;
    this.phase = 'over';
    return true;
  }
  next() {
    this.now = (this.now + 1) % this.players;
    this.phase = 'build';
  }
}
