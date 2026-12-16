// Addition Machine: column addition, up to 3 digits, written by the pieces. See garden/algorithm-machine.js.
import { mountMachine } from '../algorithm-machine.js';

export function mount(ctx) {
  return mountMachine(ctx, 'add');
}
