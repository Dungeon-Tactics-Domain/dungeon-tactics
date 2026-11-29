// How high a flyer's straight glide rises (scene/unit-moves.ts fly): pure, so the arc's clearance is tested without Three.

export interface Point3 {
  x: number;
  y: number;
  z: number;
}
// something under the line: its middle on the ground plane, the height to clear and how far from its middle it reaches
export interface Obstacle {
  x: number;
  z: number;
  top: number;
  r: number;
}

// The extra height at mid-glide so the arc a→b (y = line + 4·lift·t·(1−t), the same t moving x and z) passes over every
// obstacle whose reach the line crosses (Nov 29, coordinator: the bat never flies through a model or a ledge)
export function flyLift(a: Point3, b: Point3, obstacles: Obstacle[]): number {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    len2 = dx * dx + dz * dz || 1;
  let lift = 0;
  for (const o of obstacles) {
    const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / len2;
    if (t <= 0 || t >= 1 || Math.hypot(a.x + dx * t - o.x, a.z + dz * t - o.z) > o.r) continue;
    lift = Math.max(lift, (o.top - (a.y + (b.y - a.y) * t)) / (4 * t * (1 - t)));
  }
  return lift;
}
