// How sharply to draw the room. Pure numbers, no Three.js.
//
// The Garden only draws when something changes, so a still view can always be drawn at
// full sharpness: it is one picture. Moving is where a slow machine suffers. So the pace
// watches how long real frames take while the room moves, and gives up pixels until the
// room keeps up. Nothing leaves the scene and nothing changes size: the math, the zoom
// range and the shadows are the same on every machine, only softer while in motion.
//
// Ratios are drawing pixels per CSS pixel, as in renderer.setPixelRatio.
const SMOOTH = 18.5; // ms: a 60 Hz screen kept fed, with a little slack
const SLOW = 26; // ms: frames are being missed
const LEAST = 0.5;
const PATIENCE = 180; // ms a still picture may take to be sharper than the page around it
const CLEAR = 700; // ms it may take to be as sharp as the page: numerals must read cleanly
const START = 2.1e6; // pixels to begin moving with, before anything is known

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// The most pixels worth drawing at all. Past this, sharper is invisible, but the memory it
// takes (times four, for smooth edges) can make a tablet drop the page.
export function sharpest({ width, height, density = 1, memory = 8 }) {
  const budget = memory <= 4 ? 2.4e6 : 4.6e6;
  return Math.max(LEAST, Math.min(2, density, Math.sqrt(budget / Math.max(1, width * height))));
}

export function createPace(screen) {
  let most, moving, failed = Infinity, failedAt = 0, frame = 0;
  let gaps = [], work = [];
  let trial = null; // the last cut, until the next frames show whether it helped
  let beat = 1000 / 60; // the screen's own rhythm; battery savers halve it
  function resize(next) {
    const share = most ? moving / most : 1;
    most = sharpest(next);
    moving = Math.max(LEAST, Math.min(most * share, frame ? most : Math.sqrt(START / Math.max(1, next.width * next.height))));
    failed = Infinity;
    trial = null;
    beat = 1000 / 60;
    gaps = [];
    work = [];
  }
  resize(screen);
  return {
    resize,
    get moving() { return moving; },
    // One picture may take a moment. It comes once, after the hands have stopped.
    get still() {
      if (!frame) return most;
      const within = (ms) => moving * Math.sqrt(ms / frame);
      return Math.min(most, Math.max(moving, within(PATIENCE), Math.min(1, within(CLEAR))));
    },
    // Too slow to open a drag with. Begin at the moving sharpness instead.
    get heavy() { return frame * (this.still / moving) ** 2 > 60; },
    get frame() { return frame; },
    // `gap` is the time from one moving frame to the next, `busy` the part of it spent in script.
    sample(gap, busy, now) {
      // A tab left in the background makes one long gap; the middle of three ignores it.
      if (!(gap > 0 && gap < 10000)) return;
      gaps.push(gap);
      work.push(busy);
      const mid = median(gaps);
      const slow = Math.max(SLOW, beat * 1.3);
      if ((gaps.length >= 3 && mid > Math.max(60, slow)) || (gaps.length >= 8 && mid > slow)) {
        frame = mid;
        if (trial && mid > trial.mid * 0.85) {
          // Half the pixels gone and no quicker. Something else sets the pace, such as a
          // battery saver holding the screen to 30 frames, so give the pixels back.
          moving = trial.from;
          beat = mid;
          trial = null;
          failed = Infinity;
        } else if (median(work) < mid * 0.6 && moving > LEAST) {
          // Fewer pixels only help when the pixels are what is slow.
          trial = moving * 0.8 > LEAST ? { from: moving, mid } : null;
          failed = moving;
          failedAt = now;
          const before = moving;
          moving = Math.max(LEAST, moving * Math.max(0.55, Math.min(0.88, Math.sqrt(16.7 / mid))));
          frame = mid * (moving / before) ** 2;
        }
        gaps = [];
        work = [];
      } else if (gaps.length >= 40) {
        frame = mid;
        trial = null;
        if (mid < beat * 0.7) beat = 1000 / 60;
        // Room to spare: try a little sharper, but not straight back to what just failed.
        const next = Math.min(most, moving * 1.15);
        if (mid < Math.max(SMOOTH, beat * 1.1) && moving < most && (next < failed * 0.97 || now - failedAt > 20000)) moving = next;
        gaps = [];
        work = [];
      }
    },
  };
}
