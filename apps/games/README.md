# Games

Quick games that stand in the Tool Garden's room. Open `apps/games/`. Nothing links to it yet.

It is the Garden's own room, light and floor ([garden/room.js](../../garden/room.js)), and hands move the view exactly as they do everywhere in the Garden ([garden/moves.js](../../garden/moves.js)): one finger slides the floor, two fingers together turn and tilt, a pinch zooms. There are no docks and nothing here is in the Garden's menu. Tap a game to lean in and **Done** to stand back up in the same spot.

No words and no directions. What you can do is always the thing that is lit, raised or loose. Our own names, rules text, boards and pieces throughout.

| | Players | About |
|---|---|---|
| **Five Dice** | 1 to 6 | Push the button, or scoop up the felt and fling it. Tap a die to keep it. Every open place on the card shows what the dice are worth there; tap one to take it. Thirteen turns each, counted down beside the beads; 63 on the left is 35 more, and every five the same after the first is 100 more. The beads button makes it a short game of six, or long again, without losing anything. |
| **Four in a Row** | 2 | Tap a column, or put a finger on the rack and slide the disc along, then let go. A ring shows where it will land. The button under the rack lets them all fall and starts again. |
| **Cribbage** (stored, not in the room) | 2 | Two hands on one screen can't stay hidden well enough, so this one waits in `stored.js`; `?stored` shows it. Both hands lie face down. The shelf that is lit is whose turn it is: tap it and those cards turn up, so the other player looks away; tap one to play it and the rest turn down again. Tap two for the crib, then the crib. Tap the pack to turn one up or to deal. Every point is shown as the sum it comes from and walked along the board. First to 121, twice round; the loop button makes it 61, once round. |
| **Prime Race** | 2 to 4 | Played by the rules of Math for Love's Prime Climb, with our own board, cards and name (see the top of `race-rules.js`). Roll two ten-sided dice, tap one of your two runners, and tap a lit step: its sign says which number takes you there and how. Every number has to be used; a double is used four times. Finish on somebody and they go back to 0. Finish on a burning step and a card comes up: tap it. Grey-edged cards stay on your rack, face up; tap one on a later turn to use it. Both runners to exactly 101 wins. The runner button makes it a short game: the first one home. |
| **Secret Rule** | 1 to 4 | A find-the-rule game that follows Looney Labs' Zendo closely, with our own pieces and tiles (see the top of `secret-rules.js`). The game holds a secret rule about what is built. Build something with up to five pieces, everybody taps the tick or the cross for which way they think it goes, and the round button marks it and stands it on the right shelf. A right call earns a key. A key tries the four tiles as the rule: a wrong try is answered with something new that shows why. The bars in the strip pick how hard; the person with a tick lets a person hold the rule and do the marking; the eye gives up and shows it. Alone there are no keys to earn. |
| **Go** | 2 | Go on a nine by nine board, by the American Go Association's beginners' handouts (see the top of `go-rules.js`). To begin with, the first to take a stone wins. The button at the top changes that to five stones, or to the whole game: pass with the round button, and two passes count the board. Tap a crossing, or slide and let go. A gold ring means one breath left. |
| **Product Game** | 2 | The Product Game from Connected Mathematics and NCTM (see the top of `product-rules.js`). Slide one of the two markers to another number from 1 to 9 and take the square where the two multiply. A product that's gone spends the turn. Four in a row wins. |
| **Shut the Box** | 1 to 6 | Roll, then push flaps that add up to the roll. Stuck: what's still up is your score, and the lowest wins. Shut all nine and you win on the spot. Once 7, 8 and 9 are down a die can wait in the little dish. The bars at the top make it five rounds, added up. |
| **Mancala** | 2 | The mancala most American children know (Kalah; see the top of `mancala-rules.js`): four in each pit, one stone to each pit going round, your own store but never the other's. Last stone in your store, go again. Last stone in your own empty pit takes it and what's across. The dots at the top make it two in each, a short game. On a phone held upright the board stands on end. |
| **Four Alike** | 2 | Plays by the rules of Gigamic's Quarto, with our own board, pieces and name (see the top of `alike-rules.js`). Sixteen pieces, each white or wood, round or square, tall or short, with a ball or without. You pick the piece the other player has to place. Four in a row that share something wins for whoever sees it and presses the button. The dots at the top count squares of four too. |
| **Nim** | 2 | Tap stones, or run a finger along a row, then press the button to take them: any number, all from one row. The tile shows whether the last stone wins or loses. Until one is taken you can flip it, change the rows at the top, or tap an empty dimple to make a row longer. |
| **Puzzle Cube** | nobody has to win | The Garden's own cube ([garden/tools/puzzle-cube.js](../../garden/tools/puzzle-cube.js)), just to mess with. |

## Files

- `index.html`, `games.css`: the page. It uses the Garden's stylesheet first.
- `place.js`: the room, getting in and out, whose finger is whose, who is playing.
- `roster.js`: what stands there, and in what order. **Add a game here.** A row with `door` opens a page of its own, which is how chess can join.
- `players.js`: red, blue, yellow, green, orange and purple, in that order. `sound.js`: every sound, worked out on the spot. `parts.js`: dice, prints, the round button, confetti, and a clock for things that happen one after another.
- `five-dice.js` is what you see and touch, `five-dice-rules.js` the scoring, `dice-physics.js` the tumbling.
- `four-in-a-row.js` is what you see and touch, `four-rules.js` the rules.
- `prime-race.js` is what you see and touch, `race-rules.js` the rules. `dice-tray.js` is its two dice in their tray, for any other game that needs some.
- `secret-rule.js` is what you see and touch, `secret-rules.js` the rules, the list of secrets, and the finding of the smallest thing that shows a guess is wrong.
- `table.js` is what the small board games share: the console with a plaque for each player and one round button, whose turn it is, winning, the strip, and `flock` for many small things drawn at once. `go.js`, `product.js`, `box.js`, `mancala.js`, `alike.js` and `nim.js` are built on it, each with its rules in the `-rules.js` beside it.

## Making another game

A game is a module that exports `mount(ctx)`, like a Garden tool, and gets the same `ctx` (`group`, `on`, `controls`, `localRay`, `hits`, `refuse`, `requestRender`). A plain Garden tool stands here unchanged. A game with players also returns:

- `seat(people)`: they have sat down, so start. Each is `{ id, name, color, deep, ink }`.
- `directTap(x, y)`: would a press here do something? `holds()`: is a finger holding a piece now? A drag that holds nothing slides the view, so sliding across a scorecard never marks it.
- `corners()` and `view()`: the points to keep on the screen and the angle to look from. `arrange('wide' | 'tall')` when the screen changes shape.
- `choices()`: every move there is now, as `[{ id, label, act }]`. They become real buttons, out of sight, for the Tab key and screen readers.
- `tick(now)`: true while anything moves. Rest when nothing does: a room that never rests is drawn roughly and wears out batteries.

## Checks

`five-dice.test.mjs`, `four.test.mjs`, `race.test.mjs`, `ten.test.mjs`, `secret.test.mjs`, `go.test.mjs`, `product.test.mjs`, `box.test.mjs`, `mancala.test.mjs`, `alike.test.mjs`, `nim.test.mjs` and `cribbage.test.mjs` in `apps/games/tests/` need no browser: the rules, whole games, and that thrown dice stay in the tray, land flat and are fair. `browser.mjs`, `hands.mjs`, `four-browser.mjs`, `race-browser.mjs`, `secret-browser.mjs`, `go-browser.mjs`, `product-browser.mjs`, `box-browser.mjs`, `mancala-browser.mjs`, `alike-browser.mjs` and `nim-browser.mjs` play whole games and try real gestures at five screen sizes; they need Playwright and Chromium (see [stage.mjs](tests/stage.mjs)). `REDUCED=1` tries all but the first two as somebody who has asked their device for less motion.
