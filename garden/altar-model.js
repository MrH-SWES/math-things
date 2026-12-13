// Arithmetic from apps/prime-altar/index.html. Keep these functions synchronized with that source.
export const isPrime = (n) => {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
};
export const allFactors = (n) => {
  const f = [1];
  for (let i = 2; i <= n; i++) if (n % i === 0) f.push(i);
  return f;
};
export const properFactors = (n) => {
  const f = [];
  for (let i = 2; i < n; i++) if (n % i === 0) f.push(i);
  return f;
};
export const getPrimeFactors = (n) => {
  const f = [];
  let x = n;
  for (let p = 2; p * p <= x; p++) {
    while (x % p === 0) {
      f.push(p);
      x /= p;
    }
  }
  if (x > 1) f.push(x);
  return f;
};
export const GRID_MAX = 144; /* the grid and the dex run 1–144 (12 × 12) */

export const primeDex = Array.from({ length: GRID_MAX }, (_, i) => i + 1).filter(isPrime);

// The altar keeps the same discovery sets, product stack and ceiling rule as
// the source. The only new operand is a composite already built by the learner.
// Keep its actual prime recipe, including the order, separate from the Dex.
export class Altar {
  mode = 'build';
  n = 10;
  fDiscMap = {};
  folded = 0;
  bProduct = 0;
  bStack = [];
  shelf = [];
  page = 0;
  shelfIndex = 0;

  enter(mode, n) {
    if (!['build', 'factor'].includes(mode) || !Number.isInteger(n) || n > GRID_MAX || n < (mode === 'build' ? 2 : 1))
      return false;
    if (n !== this.n) {
      this.bStack = [];
      this.bProduct = 0;
      this.folded = 0;
    }
    this.mode = mode;
    this.n = n;
    if (mode === 'factor') this.fDiscMap[n] ??= n === 1 ? [1] : [1, n];
    return true;
  }

  get solved() {
    if (this.mode === 'build') return this.bProduct === this.n;
    return this.fDiscMap[this.n].length === allFactors(this.n).length;
  }
  get recipe() {
    return this.bStack.flatMap((e) => e.recipe);
  }
  get saved() {
    return this.shelf[this.shelfIndex];
  }
  get ledger() {
    if (this.mode === 'factor') return this.folded ? this.n / this.folded + ' × ' + this.folded + ' = ' + this.n : '';
    if (this.bStack.length < 2) return '';
    return this.bStack.map((e) => e.p).join(' × ') + ' = ' + this.bProduct;
  }

  doFold(f) {
    if (this.mode !== 'factor' || this.folded || !properFactors(this.n).includes(f)) return false;
    this.folded = f;
    const found = this.fDiscMap[this.n];
    if (!found.includes(f)) {
      found.push(f);
      found.sort((a, b) => a - b);
    }
    return true;
  }

  place(p, reuse = false) {
    if (this.mode !== 'build' || (reuse ? this.saved?.value !== p || this.bProduct !== 0 : !primeDex.includes(p)))
      return;
    const prevProduct = this.bProduct;
    const newProduct = prevProduct === 0 ? p : prevProduct * p;
    // A non-divisor is legal. Only crossing the ceiling shatters the attempt.
    if (newProduct > this.n) return { overshoot: true, prevProduct, p, newProduct };
    const entry = { p, prevProduct, recipe: reuse ? [...this.saved.recipe] : [p] };
    this.bStack.push(entry);
    this.bProduct = newProduct;
    if (this.solved && !isPrime(newProduct) && !reuse) {
      this.shelf = this.shelf.filter((c) => c.value !== newProduct);
      this.shelf.push({ value: newProduct, recipe: this.recipe });
      this.shelfIndex = this.shelf.length - 1;
    }
    return { overshoot: false, prevProduct, p, newProduct };
  }

  undoBuild() {
    const entry = this.bStack.pop();
    if (entry) this.bProduct = entry.prevProduct;
    return entry;
  }
  save() {
    return { ...this, solved: this.solved, ledger: this.ledger, recipe: this.recipe };
  }
}
