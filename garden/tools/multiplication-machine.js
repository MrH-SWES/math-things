// Multiplication Machine: up to 3 digits × 2, an open area model written by the pieces.
// The Garden successor to apps/multiplication-machine/index.html (2 digits × 2, flat); see garden/multiplication-machine.js.
import { mountMultiplication } from '../multiplication-machine.js';

export function mount(ctx) {
  return mountMultiplication(ctx);
}
