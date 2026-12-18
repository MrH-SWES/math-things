# Prime Altar v2

Serve this directory as a static site. The entry point loads the pinned Three.js module and Lexend over the network. There is no build step.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the app](http://127.0.0.1:8000/) in a WebGL browser. A new save opens Factor 12. The green dot returns to the room grid. The two icons switch between Factor and Build.

## A short playthrough

1. In **Factor 12**, swipe right across the 2 seam. Six groups of 2 give you both 2 and 6. Drag the green handle up to raise the tower, then swipe the 3 seam to collect 3 and 4. The two primes now appear in the Dex.
2. In **Factor 9**, the 3 seam is exactly on the gold ring. It produces three 3s and a single 3 trinket. The seam at 1 and seams past the ring cannot be cut.
3. In **Factor 11**, try 3. Three groups of 3 and two loose mirrors stay on the floor until you lift. The scratch on the rebuilt tower records the miss. Trying 2 finishes the proof. Rooms 2 and 3 have no trials and finish as soon as they grow. Room 1 has only the mirror.
4. In **Build 6**, drag a 3 up from the Dex. Try the mirror to see ×1. Place another 3 to make three copies of the first one. The 9 stays above the red line. Drag the last 3 from the bench down to the Dex, then place a 2 to reach 6.

Factor opens in rows of 12. Build rooms open when all their prime factors have been collected. The browser keeps discoveries, attempts and completed rooms under `math-things-prime-altar-v2`. A Build attempt starts from the mirror when you enter a room.

## Checks

Run from this directory with a recent Node.js version.

```sh
node tests/syntax-check.mjs
node tests/logic.test.mjs
node tests/smoke-node.mjs
node tests/smoke.mjs
node tests/play.mjs http://127.0.0.1:8000/
```

The two smoke tests exercise the scene with a Three.js stub. The second uses a local `chromium` executable. The last command uses Playwright and real Three.js in Chromium with software WebGL, first with touch input and then with a mouse. It uses fresh browser contexts. An offline preview's `file://` URL also works. Append `touch` or `mouse` for a single profile. Set `PLAYWRIGHT` and `CHROME` to select local installations and `OUTPUT` to capture frames.
