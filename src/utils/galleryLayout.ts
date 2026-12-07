import { Artwork } from '../types/gallery';

export interface WallSlot {
  x: number;
  z: number;
  rotY: number;
  nx: number;
  nz: number;
}

const ROOM_MAX_CAPACITY: Record<0 | 1 | 2, number> = {
  0: 18,
  1: 17,
  2: 16,
};

function distributeAcrossSpan(start: number, end: number, count: number): number[] {
  if (count <= 0) return [];
  const step = (end - start) / count;
  return Array.from({ length: count }, (_, i) => start + step * (i + 0.5));
}

/**
 * Splits `total` artworks symmetrically across `[North, sideWall, South]` for a 3-walled wing.
 */
function splitThreeWallsEvenly(
  total: number,
  maxSideWall: number,
  preferSideOnSingle: boolean
): [number, number, number] {
  if (total <= 0) return [0, 0, 0];
  if (total === 1) return preferSideOnSingle ? [0, 1, 0] : [1, 0, 0];
  if (total === 2) return [1, 0, 1];

  const base = Math.floor(total / 3);
  const rem = total % 3;
  let north = base;
  let side = base;
  let south = base;

  if (rem === 1) {
    if (side + 1 <= maxSideWall) {
      side += 1;
    } else {
      north += 1;
    }
  } else if (rem === 2) {
    north += 1;
    south += 1;
  }

  // Clamp side wall to its comfortable capacity and spill excess evenly to North/South
  if (side > maxSideWall) {
    const excess = side - maxSideWall;
    side = maxSideWall;
    north += Math.ceil(excess / 2);
    south += Math.floor(excess / 2);
  }

  return [north, side, south];
}

/**
 * Generates evenly-spaced wall slots within a single room based on the actual number of artworks
 * in that room, widening spacing automatically when fewer artworks are present so no wall looks half-empty.
 */
export function buildEvenRoomSlots(roomIndex: 0 | 1 | 2, rawCount: number): WallSlot[] {
  const count = Math.min(rawCount, ROOM_MAX_CAPACITY[roomIndex]);
  if (count <= 0) return [];

  const slots: WallSlot[] = [];

  if (roomIndex === 0) {
    // Sála 1 (Central Hall: x in [-5, 5], z in [-4, 4])
    // Long walls comfortably hold up to 6 each (12 total) before using the 4 portal piers;
    // above 16, long walls expand up to 7 each.
    const mainCapacity = count <= 16 ? 12 : 14;
    const mainCount = Math.min(count, mainCapacity);
    const pierCount = count - mainCount;
    const nNorth = Math.ceil(mainCount / 2);
    const nSouth = Math.floor(mainCount / 2);

    for (const x of distributeAcrossSpan(-4.5, 4.5, nNorth)) {
      slots.push({ x, z: -3.84, rotY: 0, nx: 0, nz: 1 });
    }
    for (const x of distributeAcrossSpan(4.5, -4.5, nSouth)) {
      slots.push({ x, z: 3.84, rotY: Math.PI, nx: 0, nz: -1 });
    }

    const pierOrder: WallSlot[] = [
      { x: 4.84, z: -2.65, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-North
      { x: -4.84, z: 2.65, rotY: Math.PI / 2, nx: 1, nz: 0 },   // West-South
      { x: 4.84, z: 2.65, rotY: -Math.PI / 2, nx: -1, nz: 0 },  // East-South
      { x: -4.84, z: -2.65, rotY: Math.PI / 2, nx: 1, nz: 0 },  // West-North
    ];
    for (let i = 0; i < pierCount; i++) {
      slots.push(pierOrder[i]);
    }
    return slots;
  }

  if (roomIndex === 1) {
    // Sála 2 (West Wing: x in [-12, -5], z in [-3.5, 3.5])
    const mainCount = Math.min(count, 15);
    const pierCount = count - mainCount;
    const [nNorth, nWest, nSouth] = splitThreeWallsEvenly(mainCount, 5, true);

    for (const x of distributeAcrossSpan(-11.625, -5.375, nNorth)) {
      slots.push({ x, z: -3.34, rotY: 0, nx: 0, nz: 1 });
    }
    for (const z of distributeAcrossSpan(3.0, -3.0, nWest)) {
      slots.push({ x: -11.84, z, rotY: Math.PI / 2, nx: 1, nz: 0 });
    }
    for (const x of distributeAcrossSpan(-5.375, -11.625, nSouth)) {
      slots.push({ x, z: 3.34, rotY: Math.PI, nx: 0, nz: -1 });
    }

    const pierOrder: WallSlot[] = [
      { x: -5.16, z: 2.4, rotY: -Math.PI / 2, nx: -1, nz: 0 },  // East-South
      { x: -5.16, z: -2.4, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-North
    ];
    for (let i = 0; i < pierCount; i++) {
      slots.push(pierOrder[i]);
    }
    return slots;
  }

  // Sála 3 (East Wing: x in [5, 14], z in [-3.25, 3.25])
  const mainCount = Math.min(count, 14);
  const pierCount = count - mainCount;
  const [nNorth, nEast, nSouth] = splitThreeWallsEvenly(mainCount, 4, true);

  for (const x of distributeAcrossSpan(5.5, 13.5, nNorth)) {
    slots.push({ x, z: -3.09, rotY: 0, nx: 0, nz: 1 });
  }
  for (const z of distributeAcrossSpan(-2.8, 2.8, nEast)) {
    slots.push({ x: 13.84, z, rotY: -Math.PI / 2, nx: -1, nz: 0 });
  }
  for (const x of distributeAcrossSpan(13.5, 5.5, nSouth)) {
    slots.push({ x, z: 3.09, rotY: Math.PI, nx: 0, nz: -1 });
  }

  const pierOrder: WallSlot[] = [
    { x: 5.16, z: -2.3, rotY: Math.PI / 2, nx: 1, nz: 0 }, // West-North
    { x: 5.16, z: 2.3, rotY: Math.PI / 2, nx: 1, nz: 0 },  // West-South
  ];
  for (let i = 0; i < pierCount; i++) {
    slots.push(pierOrder[i]);
  }
  return slots;
}

/**
 * Groups artworks by room (`0`, `1`, `2`), preserving explicit `artwork.roomIndex` when all rooms
 * are already populated within capacity. If there are fewer photos leaving one or more rooms empty
 * (with >= 3 artworks total) or a room overflows capacity, redistributes evenly across all 3 rooms.
 */
export function distributeArtworksByRoom(artworks: Artwork[]): Record<0 | 1 | 2, Artwork[]> {
  const buckets: Record<0 | 1 | 2, Artwork[]> = { 0: [], 1: [], 2: [] };
  for (const art of artworks) {
    const r = art.roomIndex === 1 || art.roomIndex === 2 ? art.roomIndex : 0;
    buckets[r].push(art);
  }

  const total = artworks.length;
  const counts = [buckets[0].length, buckets[1].length, buckets[2].length];
  const minCount = Math.min(...counts);
  const maxCount = Math.max(...counts);

  const anyEmptyWithEnoughTotal =
    (total >= 3 && minCount === 0) ||
    (total === 2 && maxCount === 2);

  const extremeImbalance =
    total >= 3 && maxCount - minCount > Math.max(3, Math.ceil(total * 0.25));

  const anyOverflow =
    buckets[0].length > ROOM_MAX_CAPACITY[0] ||
    buckets[1].length > ROOM_MAX_CAPACITY[1] ||
    buckets[2].length > ROOM_MAX_CAPACITY[2];

  if (!anyEmptyWithEnoughTotal && !extremeImbalance && !anyOverflow) {
    return buckets;
  }

  // Rebalance evenly across rooms while honoring original room preferences up to target quota
  const result: Record<0 | 1 | 2, Artwork[]> = { 0: [], 1: [], 2: [] };
  const targetMax: Record<0 | 1 | 2, number> = {
    0: Math.min(ROOM_MAX_CAPACITY[0], Math.ceil(total / 3)),
    1: Math.min(ROOM_MAX_CAPACITY[1], Math.ceil(total / 3)),
    2: Math.min(ROOM_MAX_CAPACITY[2], Math.ceil(total / 3)),
  };

  const overflow: Artwork[] = [];
  for (const r of [0, 1, 2] as const) {
    for (const art of buckets[r]) {
      if (result[r].length < targetMax[r]) {
        result[r].push(art);
      } else {
        overflow.push(art);
      }
    }
  }

  // Fill rooms with fewest artworks first so all 3 rooms are balanced evenly
  for (const art of overflow) {
    const candidateRooms = ([0, 1, 2] as const)
      .filter((r) => result[r].length < ROOM_MAX_CAPACITY[r])
      .sort((a, b) => result[a].length - result[b].length || a - b);
    if (candidateRooms.length > 0) {
      result[candidateRooms[0]].push(art);
    }
  }

  return result;
}

/**
 * Maps any placed artwork in the 3-room connected gallery to a strictly monotonic clockwise
 * perimeter coordinate `s` in `[0, 87)` (top-down view: +X East, +Z South):
 *
 *   Sála 1 North (W->E) -> East Portal -> Sála 3 North (W->E) -> Sála 3 East (N->S)
 *   -> Sála 3 South (E->W) -> East Portal -> Sála 1 South (E->W) -> West Portal
 *   -> Sála 2 South (E->W) -> Sála 2 West (S->N) -> Sála 2 North (W->E) -> West Portal -> Sála 1 North
 *
 * Walking in increasing `s` always advances in one continuous direction along the perimeter,
 * choosing the nearest adjacent artwork across every room portal without crossing rooms diagonally.
 */
export function getGalleryPerimeterProgress(
  roomIndex: 0 | 1 | 2,
  x: number,
  z: number,
  nx: number,
  nz: number
): number {
  if (roomIndex === 0) {
    if (nz > 0.5) return 0 + (x - -5); // 0..10: Sála 1 North (W->E)
    if (nx < -0.5 && z < 0) return 10 + (z - -4); // 10..12.7: Sála 1 EN pier (N->S)
    if (nx < -0.5 && z >= 0) return 42 + (z - 1.3); // 42..44.7: Sála 1 ES pier (N->S)
    if (nz < -0.5) return 45 + (5 - x); // 45..55: Sála 1 South (E->W)
    if (nx > 0.5 && z >= 0) return 55 + (4 - z); // 55..57.7: Sála 1 WS pier (S->N)
    if (nx > 0.5 && z < 0) return 84 + (-1.3 - z); // 84..86.7: Sála 1 WN pier (S->N)
  }

  if (roomIndex === 2) {
    if (nx > 0.5 && z < 0) return 13 + (-1.3 - z); // 13..14.95: Sála 3 WN pier (S->N)
    if (nz > 0.5) return 15 + (x - 5); // 15..24: Sála 3 North (W->E)
    if (nx < -0.5) return 24 + (z - -3.25); // 24..30.5: Sála 3 East (N->S)
    if (nz < -0.5) return 30.5 + (14 - x); // 30.5..39.5: Sála 3 South (E->W)
    if (nx > 0.5 && z >= 0) return 39.5 + (3.25 - z); // 39.5..41.45: Sála 3 WS pier (S->N)
  }

  // roomIndex === 1 (Sála 2)
  if (nx < -0.5 && z >= 0) return 58 + (z - 1.3); // 58..60.2: Sála 2 ES pier (N->S)
  if (nz < -0.5) return 60.5 + (-5 - x); // 60.5..67.5: Sála 2 South (E->W)
  if (nx > 0.5) return 67.5 + (3.5 - z); // 67.5..74.5: Sála 2 West (S->N)
  if (nz > 0.5) return 74.5 + (x - -12); // 74.5..81.5: Sála 2 North (W->E)
  return 81.5 + (z - -3.5); // 81.5..83.7: Sála 2 EN pier (N->S)
}
