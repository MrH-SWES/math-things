// Subtraction Machine: column subtraction, up to 3 digits, written by the pieces. See garden/algorithm-machine.js.
import { mountMachine } from '../algorithm-machine.js';

export function mount(ctx) {
  return mountMachine(ctx, 'sub');
}
