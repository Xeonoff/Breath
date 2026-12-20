// Short cues live on the simulation clock, outside saves and item state.
const cues = new WeakMap();
export function gesture(g, type, item, slow = false) {
  const { p } = g;
  const left = item
    ? item === p.bag[p.left]
    : !!p.bag[p.slot] && !p.bag[p.left];
  cues.set(g, { type, left, start: g.t, speed: slow ? 0.68 : 1 });
}
export function cue(g, left) {
  const event = cues.get(g);
  return event?.left === left ? event : null;
}
