import { Artwork } from '../types/gallery';

export interface WallSlot {
  x: number;
  z: number;
  rotY: number;
  nx: number;
  nz: number;
}

const ROOM_MAX_CAPACITY: Record<0 | 1 | 2, number> = {
  0: 40,
  1: 38,
  2: 40,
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
    // Sála 1 (Central Hall: x in [-10, 10], z in [-4.5, 4.5])
    const mainCapacity = count <= 34 ? Math.min(count, 30) : 34;
    const mainCount = Math.min(count, mainCapacity);
    const pierCount = count - mainCount;
    const nNorth = Math.ceil(mainCount / 2);
    const nSouth = Math.floor(mainCount / 2);

    for (const x of distributeAcrossSpan(-9.4, 9.4, nNorth)) {
      slots.push({ x, z: -4.34, rotY: 0, nx: 0, nz: 1 });
    }
    for (const x of distributeAcrossSpan(9.4, -9.4, nSouth)) {
      slots.push({ x, z: 4.34, rotY: Math.PI, nx: 0, nz: -1 });
    }

    const singlePierOrder: WallSlot[] = [
      { x: 9.84, z: -2.9, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-North
      { x: -9.84, z: 2.9, rotY: Math.PI / 2, nx: 1, nz: 0 }, // West-South
      { x: 9.84, z: 2.9, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-South
      { x: -9.84, z: -2.9, rotY: Math.PI / 2, nx: 1, nz: 0 }, // West-North
    ];
    const doublePierOrder: WallSlot[] = [
      { x: 9.84, z: -3.65, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: 9.84, z: -2.15, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: -9.84, z: 3.65, rotY: Math.PI / 2, nx: 1, nz: 0 },
      { x: -9.84, z: 2.15, rotY: Math.PI / 2, nx: 1, nz: 0 },
      { x: 9.84, z: 2.15, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: 9.84, z: 3.65, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: -9.84, z: -2.15, rotY: Math.PI / 2, nx: 1, nz: 0 },
      { x: -9.84, z: -3.65, rotY: Math.PI / 2, nx: 1, nz: 0 },
    ];
    const pierSource = pierCount <= 4 ? singlePierOrder : doublePierOrder;
    for (let i = 0; i < Math.min(pierCount, pierSource.length); i++) {
      slots.push(pierSource[i]);
    }
    return slots;
  }

  if (roomIndex === 1) {
    // Sála 2 (West Wing: x in [-26, -10], z in [-4.0, 4.0])
    const mainCount = Math.min(count, 34);
    const pierCount = count - mainCount;
    const [nNorth, nWest, nSouth] = splitThreeWallsEvenly(mainCount, 6, true);

    for (const x of distributeAcrossSpan(-25.35, -10.65, nNorth)) {
      slots.push({ x, z: -3.84, rotY: 0, nx: 0, nz: 1 });
    }
    for (const z of distributeAcrossSpan(3.35, -3.35, nWest)) {
      slots.push({ x: -25.84, z, rotY: Math.PI / 2, nx: 1, nz: 0 });
    }
    for (const x of distributeAcrossSpan(-10.65, -25.35, nSouth)) {
      slots.push({ x, z: 3.84, rotY: Math.PI, nx: 0, nz: -1 });
    }

    const singlePierOrder: WallSlot[] = [
      { x: -10.16, z: 2.65, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-South
      { x: -10.16, z: -2.65, rotY: -Math.PI / 2, nx: -1, nz: 0 }, // East-North
    ];
    const doublePierOrder: WallSlot[] = [
      { x: -10.16, z: 3.25, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: -10.16, z: 2.05, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: -10.16, z: -2.05, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      { x: -10.16, z: -3.25, rotY: -Math.PI / 2, nx: -1, nz: 0 },
    ];
    const pierSource = pierCount <= 2 ? singlePierOrder : doublePierOrder;
    for (let i = 0; i < Math.min(pierCount, pierSource.length); i++) {
      slots.push(pierSource[i]);
    }
    return slots;
  }

  // Sála 3 (East Wing: x in [10, 28], z in [-3.75, 3.75])
  const mainCount = Math.min(count, 36);
  const pierCount = count - mainCount;
  const [nNorth, nEast, nSouth] = splitThreeWallsEvenly(mainCount, 6, true);

  for (const x of distributeAcrossSpan(10.65, 27.35, nNorth)) {
    slots.push({ x, z: -3.59, rotY: 0, nx: 0, nz: 1 });
  }
  for (const z of distributeAcrossSpan(-3.1, 3.1, nEast)) {
    slots.push({ x: 27.84, z, rotY: -Math.PI / 2, nx: -1, nz: 0 });
  }
  for (const x of distributeAcrossSpan(27.35, 10.65, nSouth)) {
    slots.push({ x, z: 3.59, rotY: Math.PI, nx: 0, nz: -1 });
  }

  const singlePierOrder: WallSlot[] = [
    { x: 10.16, z: -2.52, rotY: Math.PI / 2, nx: 1, nz: 0 }, // West-North
    { x: 10.16, z: 2.52, rotY: Math.PI / 2, nx: 1, nz: 0 }, // West-South
  ];
  const doublePierOrder: WallSlot[] = [
    { x: 10.16, z: -1.95, rotY: Math.PI / 2, nx: 1, nz: 0 },
    { x: 10.16, z: -3.1, rotY: Math.PI / 2, nx: 1, nz: 0 },
    { x: 10.16, z: 3.1, rotY: Math.PI / 2, nx: 1, nz: 0 },
    { x: 10.16, z: 1.95, rotY: Math.PI / 2, nx: 1, nz: 0 },
  ];
  const pierSource = pierCount <= 2 ? singlePierOrder : doublePierOrder;
  for (let i = 0; i < Math.min(pierCount, pierSource.length); i++) {
    slots.push(pierSource[i]);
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
 * perimeter coordinate `s` (top-down view: +X East, +Z South):
 *
 *   Sála 1 North (W->E) -> East Portal -> Sála 3 North (W->E) -> Sála 3 East (N->S)
 *   -> Sála 3 South (E->W) -> East Portal -> Sála 1 South (E->W) -> West Portal
 *   -> Sála 2 South (E->W) -> Sála 2 West (S->N) -> Sála 2 North (W->E) -> West Portal -> Sála 1 North
 */
export function getGalleryPerimeterProgress(
  roomIndex: 0 | 1 | 2,
  x: number,
  z: number,
  nx: number,
  nz: number
): number {
  if (roomIndex === 0) {
    if (nz > 0.5) return 0 + (x - -10); // 0..20: Sála 1 North (W->E)
    if (nx < -0.5 && z < 0) return 20 + (z - -4.5); // 20..23.2: Sála 1 EN pier (N->S)
    if (nx < -0.5 && z >= 0) return 75 + (z - 1.3); // 75..78.2: Sála 1 ES pier (N->S)
    if (nz < -0.5) return 79 + (10 - x); // 79..99: Sála 1 South (E->W)
    if (nx > 0.5 && z >= 0) return 99 + (4.5 - z); // 99..102.2: Sála 1 WS pier (S->N)
    if (nx > 0.5 && z < 0) return 155 + (-1.3 - z); // 155..158.2: Sála 1 WN pier (S->N)
  }

  if (roomIndex === 2) {
    if (nx > 0.5 && z < 0) return 24 + (-1.3 - z); // 24..26.45: Sála 3 WN pier (S->N)
    if (nz > 0.5) return 27 + (x - 10); // 27..45: Sála 3 North (W->E)
    if (nx < -0.5) return 45 + (z - -3.75); // 45..52.5: Sála 3 East (N->S)
    if (nz < -0.5) return 52.5 + (28 - x); // 52.5..70.5: Sála 3 South (E->W)
    if (nx > 0.5 && z >= 0) return 70.5 + (3.75 - z); // 70.5..72.95: Sála 3 WS pier (S->N)
  }

  // roomIndex === 1 (Sála 2: x in [-26, -10], z in [-4, 4])
  if (nx < -0.5 && z >= 0) return 103 + (z - 1.3); // 103..105.7: Sála 2 ES pier (N->S)
  if (nz < -0.5) return 106 + (-10 - x); // 106..122: Sála 2 South (E->W)
  if (nx > 0.5) return 122 + (4.0 - z); // 122..130: Sála 2 West (S->N)
  if (nz > 0.5) return 130 + (x - -26); // 130..146: Sála 2 North (W->E)
  return 146 + (z - -4.0); // 146..148.7: Sála 2 EN pier (N->S)
}
