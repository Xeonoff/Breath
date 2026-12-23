// Type is the stable dossier index. Speeds in m/s, times in seconds.
function profile(
  floor,
  patrol,
  investigate,
  hunt,
  channel,
  threshold,
  weight,
  reactionDelay,
  loseTime,
  searchTime,
  attackRange,
  scan,
  radius,
) {
  return {
    floor,
    patrol,
    investigate,
    hunt,
    channel,
    threshold,
    weight,
    reactionDelay,
    loseTime,
    searchTime,
    attackRange,
    scan,
    radius,
  };
}
export const monsters = [
  profile(1, 0.8, 1.6, 3.2, "SOUND", 12, 3, 0.5, 4, 10, 1.2, 5, 6),
  profile(2, 1, 2, 3.6, "SCENT", 8, 1, 0.8, 6, 12, 1.5, 6, 6),
  profile(2, 0.6, 1.4, 2.8, "SOUND", 0, 1, 0.3, 5, 8, 1.1, 6, 8),
  profile(3, 0.5, 0.9, 1.4, "HEAT", 10, 1, 1.2, 8, 14, 1.3, 4, 4),
  profile(1, 0, 5, 5, "VIBRATION", 25, 1, 0.25, 3, 4, 1.4, 3, 1.4),
  profile(5, 1.2, 2.2, 3, "EM", 6, 1, 0.4, 5, 8, 1, 5, 1),
  profile(3, 0, 4, 4, "AIR", 15, 1, 0.2, 1.5, 0, 1, 1.5, 4),
  profile(3, 1.8, 1.8, 3.4, "SOUND", 40, 1, 0.6, 6, 10, 1.2, 8, 4),
  profile(2, 1, 1.4, 2.4, "SOUND", 20, 1, 1, 6, 10, 1.3, 5, 6),
  profile(4, 1.2, 1.2, 3.8, "SOUND", 0.7, 1, 0.3, 5, 10, 0.9, 4, 5),
];
export const playerSpeed = { crouch: 0.9, walk: 2.2, run: 4.5 };
export const channels = ["SOUND", "SCENT", "HEAT", "EM", "VIBRATION", "AIR"];
export const devices = { 4: 68, 5: 35, 8: 90, 11: 35 };

// Acceleration, braking, degrees/s, capsule radius and height, stride per foot,
// lateral wander, soft margin. Index matches the dossier and perception tables.
export const gait = [
  [2.2, 3, 90, 0.45, 2.1, 0.69, 0.36, 0.19],
  [3.5, 4.5, 140, 0.5, 1.05, 0.65, 0.32, 0.15],
  [1.8, 2.5, 70, 0.45, 2.25, 0.51, 0.18, 0.17],
  [0.8, 1.2, 35, 0.8, 2.08, 0.56, 0.15, 0.13],
  [8, 6, 200, 0.9, 0.48, 0.48, 0.15, 0.06],
  [4, 3, 180, 0.5, 1.28, 0, 0.4, 0.15],
  [6, 6, 180, 0.6, 2.34, 0, 0, 0.1],
  [2.5, 3, 110, 0.45, 1.98, 0.67, 0.2, 0.16],
  [1.5, 2, 60, 0.6, 2.03, 0.44, 0.28, 0.18],
  [5, 5, 220, 0.25, 0.58, 0.3, 0.45, 0.12],
].map(([accel, decel, deg, radius, height, stride, wander, margin], k) => ({
  accel,
  decel,
  turn: (deg * Math.PI) / 180,
  radius,
  height,
  stride,
  wander,
  margin,
  canVent: [4, 5, 9].includes(k),
  drag: k === 4 ? 2 : 4,
  cornerSlow: k === 3 ? 0.34 : k === 8 ? 0.55 : 0.78,
}));
