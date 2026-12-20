# Market Day

A two-player shopping game made of the Tool Garden's Money pieces (2.MD.C.8, i-Ready grade 2 Lesson 10). Open it from the shop button on the Garden's Money tool, from the app list, or at `apps/market-day/`.

## How a round plays

- Two players (Star on the left, Heart on the right) or one player against the owl share one screen. Both start with the same money.
- The shelf holds eight things, each with a price tag. Tap a tag to hear the price. Tap a thing to carry it to the counter (it says its name and price).
- Pay by tapping your coins and bills: each tap moves one piece to the counter. Tap a piece on the counter to take it back. Ring the bell.
- The shopkeeper takes the money only if it is **enough and nothing is extra**. Too little: the board shows `35¢ < 45¢`, the money comes back and the turn passes. One piece you didn't need (a dime on top of two quarters for 45¢): that piece hops, the board shows `60¢ − 10¢ = 50¢` and `50¢ > 45¢`, and the turn passes. So dumping the whole wallet never works, and careful counting is what wins, not speed.
- Overpay with pieces you needed (two quarters for 45¢) and the shopkeeper counts the change up from the price, one piece at a time: `45¢ … 50¢`.
- A player who can't afford anything left is skipped. When nobody can buy, the baskets are counted up, `$1.85 > $1.60`, and whoever spent the most of the same money wins.
- Every game deals a new shelf, and the other player goes first next time.

## Settings (top-left menu, for the teacher)

- **Players, money:** on the start screen. Quarters, dimes and nickels ($1 each, prices in 5¢ steps); all the coins ($1 each, any cents); bills and coins ($10 each, prices to $8).
- **Coin values:** prints 25¢, 10¢, 5¢, 1¢ on the coins. Off by default, so the coins are told apart the real way: size, color, edge and their words.
- **Count on over the counter:** a running total over each piece a player puts down. The owl always counts out loud.
- **Players count their own change:** the drawer opens for the buyer, who takes the change and rings again. A wrong count: the shopkeeper counts it right, and the buyer sits out their next turn.
- **Sounds, read prices aloud.**

## Files

- `market.js`: the rules, money and the owl, with no page. `node tests/market-day.test.mjs` checks them, including that the coin and bill sizes still match `garden/tools/money.js`.
- `index.html`: the shop. Coins and bills are drawn at their real US sizes on one scale, so a dime is smaller than a nickel and a bill is a bill.
