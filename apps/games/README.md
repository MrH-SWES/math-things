# Games

Quick games that stand in the Tool Garden's room. Open `apps/games/`. Nothing links to it yet.

It is the Garden's own room, light and floor ([garden/room.js](../../garden/room.js)), and hands move the view exactly as they do everywhere in the Garden ([garden/moves.js](../../garden/moves.js)): one finger slides the floor, two fingers together turn and tilt, a pinch zooms. There are no docks and nothing here is in the Garden's menu. Tap a game to lean in and **Done** to stand back up in the same spot.

No words and no directions. What you can do is always the thing that is lit, raised or loose. Our own names, rules text, boards and pieces throughout.

| | Players | About |
|---|---|---|
| **Five Dice** | 1 to 6 | Push the button, or scoop up the felt and fling it. Tap a die to keep it. Every open place on the card shows what the dice are worth there; tap one to take it. Thirteen turns each, counted down beside the beads; 63 on the left is 35 more, and every five the same after the first is 100 more. The beads button makes it a short game of six, or long again, without losing anything. |
| **Four in a Row** | 2 | Tap a column, or put a finger on the rack and slide the disc along, then let go. A ring shows where it will land. The button under the rack lets them all fall and starts again. |
| **Cribbage** (stored, not in the room) | 2 | Two hands on one screen can't stay hidden well enough, so this one waits in `stored.js`; `?stored` shows it. Both hands lie face down. The shelf that is lit is whose turn it is: tap it and those cards turn up, so the other player looks away; tap one to play it and the rest turn down again. Tap two for the crib, then the crib. Tap the pack to turn one up or to deal. Every point is shown as the sum it comes from and walked along the board. First to 121, twice round; the loop button makes it 61, once round. |
| **Prime Race** | 1 to 4 | Sixty steps, ten to a stair, so ten more is straight up. Roll two dice; every step a die can reach by adding, taking away, multiplying or dividing rises with a sign on it. Tap one to go. Adding is counted out step by step, multiplying goes in equal leaps, and the whole sum is written underneath. Primes are alight: finish a turn on one and its light is yours for another roll. Land on somebody (not on a prime) and they tumble down one stair, which is ten. Exactly 60 rings the bell. About ten rolls for two players. |
| **Puzzle Cube** | nobody has to win | The Garden's own cube ([garden/tools/puzzle-cube.js](../../garden/tools/puzzle-cube.js)), just to mess with. |

## Files

- `index.html`, `games.css`: the page. It uses the Garden's stylesheet first.
- `place.js`: the room, getting in and out, whose finger is whose, who is playing.
- `roster.js`: what stands there, and in what order. **Add a game here.** A row with `door` opens a page of its own, which is how chess can join.
- `players.js`: red, blue, yellow, green, orange and purple, in that order. `sound.js`: every sound, worked out on the spot. `parts.js`: dice, prints, the round button, confetti, and a clock for things that happen one after another.
- `five-dice.js` is what you see and touch, `five-dice-rules.js` the scoring, `dice-physics.js` the tumbling.
- `four-in-a-row.js` is what you see and touch, `four-rules.js` the rules.
- `prime-race.js` is what you see and touch, `race-rules.js` the rules. `dice-tray.js` is its two dice in their tray, for any other game that needs some.

## Making another game

A game is a module that exports `mount(ctx)`, like a Garden tool, and gets the same `ctx` (`group`, `on`, `controls`, `localRay`, `hits`, `refuse`, `requestRender`). A plain Garden tool stands here unchanged. A game with players also returns:

- `seat(people)`: they have sat down, so start. Each is `{ id, name, color, deep, ink }`.
- `directTap(x, y)`: would a press here do something? `holds()`: is a finger holding a piece now? A drag that holds nothing slides the view, so sliding across a scorecard never marks it.
- `corners()` and `view()`: the points to keep on the screen and the angle to look from. `arrange('wide' | 'tall')` when the screen changes shape.
- `choices()`: every move there is now, as `[{ id, label, act }]`. They become real buttons, out of sight, for the Tab key and screen readers.
- `tick(now)`: true while anything moves. Rest when nothing does: a room that never rests is drawn roughly and wears out batteries.

## Checks

`five-dice.test.mjs`, `four.test.mjs` and `race.test.mjs` in `apps/games/tests/` need no browser: the rules, whole games, and that thrown dice stay in the tray, land flat and are fair. `browser.mjs`, `hands.mjs`, `four-browser.mjs` and `race-browser.mjs` play whole games and try real gestures at five screen sizes; they need Playwright and Chromium (see [stage.mjs](tests/stage.mjs)). `REDUCED=1` tries the last two as somebody who has asked their device for less motion.
