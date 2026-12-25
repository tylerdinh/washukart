/**
 * @fileoverview The shape of the Mudd Ball pitch: a walled box with rounded
 * corners, a curve where its floor and ceiling meet its walls, and a goal let
 * into either end. Everything here is in the pitch's own coordinates, in
 * meters: x runs from goal to goal, y up from the floor and z across, with
 * the kickoff spot at the origin.
 *
 * It has no graphics in it, so a match can also be run outside a browser.
 */

/**
 * Half the pitch's length and width, its height, the radius of its corners
 * seen from above, and the radius of the curve up to its walls and ceiling.
 */
export const PITCH = {length: 66, width: 40, height: 20, corner: 13, curve: 4.5};
/** A goal's half width, its height, how deep it is, and the radius of the curves between its floor, sides, back and roof. */
export const GOAL = {width: 10.5, height: 7.5, depth: 7, curve: 3};
/** How far past a goalpost the curve at the foot of the end wall takes to rise to its full size, in meters. */
const CURVE_IN = 5;

/**
 * Boost pads as [x, z, big]. The big ones fill the tank: one at the back of
 * each quarter's side wall, a detour from anywhere. The small ones make two
 * long bends between the goals and a cross in the middle, so a player chasing
 * the ball picks some up and one waiting for it can circle for more.
 */
export const PADS = mirrored([
  [26, 34, true],
  [9, 0], [22, 7], [35, 14], [48, 9], [57, 0], [0, 12], [0, 25], [14, 20], [43, 27],
]);

/**
 * Where karts kick off from, for the side defending the -x goal, as [x, z].
 * Each kickoff draws from these, and the other side gets the same places
 * turned about the middle, so neither starts nearer the ball.
 */
export const KICKOFFS = [[-30, -24], [-30, 24], [-42, -4], [-42, 4], [-52, 0]];
/** Where a wrecked kart comes back, for the same side. */
export const RESPAWNS = [[-54, -24], [-54, 24], [-50, -29], [-50, 29]];

/** @return {number} How long a step that far each way is. Math.hypot rounds differently from browser to browser. */
export function distance(a, b, c = 0) {
  return Math.sqrt(a * a + b * b + c * c);
}

/** @return {!Array<!Array>} The pads given, with each one's reflections in both axes, once apiece. */
function mirrored(pads) {
  const all = new Map();
  for (const [x, z, big = false] of pads) {
    for (const [a, b] of [[x, z], [-x, z], [x, -z], [-x, -z]]) all.set(`${a + 0},${b + 0}`, [a + 0, b + 0, big]);
  }
  return [...all.values()];
}

/**
 * How big the curve at the foot of the wall is, z across the pitch on an end
 * wall: nothing across the goal's mouth, so a ball can roll in.
 * @param {number} z
 * @param {number} end How squarely the wall there faces along the pitch, 0 to 1.
 * @return {number} Meters.
 */
export function curveAt(z, end) {
  const u = Math.min(1, Math.max(0, (Math.abs(z) - GOAL.width) / CURVE_IN));
  const full = u * u * (3 - 2 * u);
  return PITCH.curve * (1 - end * (1 - full));
}

/**
 * How big the curves inside a goal are: nothing at its line, where they'd be
 * a step beside the posts, and full size a little way in.
 * @param {number} past How far past the goal line, in meters.
 * @return {number} Meters.
 */
export function goalCurveAt(past) {
  const u = Math.min(1, Math.max(0, past / GOAL.curve));
  return GOAL.curve * u * u * (3 - 2 * u);
}

/**
 * The nearest surface to a point in the pitch.
 * @typedef {{depth: number, x: number, y: number, z: number}} The distance to
 *     it, negative past it, and the way it faces, into the pitch.
 */
export let Surface;

/** @return {!Surface} */
export function noSurface() {
  return {depth: Infinity, x: 0, y: 1, z: 0};
}

/**
 * Finds the nearest surface to a point.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {!Surface} out Filled in and returned, to save making one each time.
 * @return {!Surface}
 */
export function nearest(x, y, z, out) {
  const {length, width, height, corner} = PITCH;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const sx = x < 0 ? -1 : 1;
  const sz = z < 0 ? -1 : 1;
  // How far inside the goal's opening, seen end on.
  const side = GOAL.width - az;
  const over = GOAL.height - y;
  const open = Math.min(side, over);
  if (ax > length && (open > 0 || ax > length + 2)) return inGoal(ax, y, sx, sz, side, over, out);
  if (open > 0 && ax > length - PITCH.curve * 2) return atMouth(length - ax, y, sx, sz, side, over, out);

  // Seen from above: the nearest wall, and the way in from it.
  const qx = ax - (length - corner);
  const qz = az - (width - corner);
  let wall;
  let nx = 0;
  let nz = 0;
  if (qx > 0 && qz > 0) {
    const d = distance(qx, qz) || 1;
    wall = corner - d;
    nx = -sx * qx / d;
    nz = -sz * qz / d;
  } else if (length - ax < width - az) {
    wall = length - ax;
    nx = -sx;
  } else {
    wall = width - az;
    nz = -sz;
  }
  // Then from the side: the wall against the floor or the ceiling, whichever is nearer.
  const low = y < height / 2;
  const level = low ? y : height - y;
  const up = low ? 1 : -1;
  const curve = low ? curveAt(z, nx * nx) : PITCH.curve;
  if (wall < curve && level < curve) {
    const a = curve - wall;
    const b = curve - level;
    const d = distance(a, b) || 1;
    return fill(out, curve - d, nx * a / d, up * b / d, nz * a / d);
  }
  return wall < level ? fill(out, wall, nx, 0, nz) : fill(out, level, 0, up, 0);
}

/** The nearest surface inside a goal: its floor, sides, roof or back. */
function inGoal(ax, y, sx, sz, side, over, out) {
  const back = PITCH.length + GOAL.depth - ax;
  const upper = over < y;
  // How far into the curve toward each it is; in more than one, it's the curve between them that's nearest.
  const curve = goalCurveAt(ax - PITCH.length);
  const cx = Math.max(0, curve - back);
  const cy = Math.max(0, curve - (upper ? over : y));
  const cz = Math.max(0, curve - side);
  if ((cx > 0) + (cy > 0) + (cz > 0) > 1) {
    const d = distance(cx, cy, cz);
    return fill(out, curve - d, -sx * cx / d, (upper ? -1 : 1) * cy / d, -sz * cz / d);
  }
  const least = Math.min(y, side, over, back);
  if (least === y) return fill(out, y, 0, 1, 0);
  if (least === back) return fill(out, back, -sx, 0, 0);
  if (least === side) return fill(out, side, 0, 0, -sz);
  return fill(out, over, 0, -1, 0);
}

/** The nearest surface in front of a goal's mouth: the floor, or the edge of a post or the crossbar. */
function atMouth(away, y, sx, sz, side, over, out) {
  const near = Math.min(side, over);
  const edge = distance(away, near);
  if (y <= edge || edge === 0) return fill(out, y, 0, 1, 0);
  const [nx, off] = [-sx * away / edge, near / edge];
  return side < over ? fill(out, edge, nx, 0, -sz * off) : fill(out, edge, nx, -off, 0);
}

function fill(out, depth, x, y, z) {
  out.depth = depth;
  out.x = x;
  out.y = y;
  out.z = z;
  return out;
}

/**
 * Which goal a ball is wholly inside.
 * @param {number} x The ball's middle, along the pitch.
 * @param {number} radius
 * @return {number} 1 for the one at +x, -1 for the one at -x, 0 for neither.
 */
export function goalAt(x, radius) {
  return x > PITCH.length + radius ? 1 : x < -PITCH.length - radius ? -1 : 0;
}

/**
 * The pitch's outline from above, for drawing its walls.
 * @param {number} step How far apart to place points, in meters.
 * @return {!Array<{x: number, z: number, nx: number, nz: number}>} Points
 *     round it, each with the way in from the wall there.
 */
export function outline(step) {
  const {length, width, corner} = PITCH;
  const points = [];
  const line = (x0, z0, x1, z1, nx, nz) => {
    const n = Math.ceil(distance(x1 - x0, z1 - z0) / step);
    for (let i = 0; i < n; i++) points.push({x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n, nx, nz});
  };
  const arc = (cx, cz, from) => {
    const n = Math.ceil(corner * Math.PI / 2 / step);
    for (let i = 0; i < n; i++) {
      const a = from + Math.PI / 2 * i / n;
      points.push({x: cx + Math.cos(a) * corner, z: cz + Math.sin(a) * corner, nx: -Math.cos(a), nz: -Math.sin(a)});
    }
  };
  const [l, w] = [length - corner, width - corner];
  line(length, -w, length, w, -1, 0);
  arc(l, w, 0);
  line(l, width, -l, width, 0, -1);
  arc(-l, w, Math.PI / 2);
  line(-length, w, -length, -w, 1, 0);
  arc(-l, -w, Math.PI);
  line(-l, -width, l, -width, 0, 1);
  arc(l, -w, Math.PI * 1.5);
  return points;
}
