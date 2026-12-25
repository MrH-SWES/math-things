// Finished games that are not in the room. Cribbage hides each hand from the other player, which doesn't work for two
// people at one screen (Will, 25 December 2026). Add ?stored to the address to see them; the tests do.
export const stored = [{ id: 'cribbage', name: 'Cribbage', load: () => import('./cribbage.js'), seats: ['two'] }];
