import { field, type Link, type Point } from "@/lib/practice/flight/fixtures/localLesson";

// Keep shared tangent points once, including bends at the ends of a link.
export function pathOf(link: Link): Point[] {
  const path: Point[] = [field.points[link.from]];
  const append = (point: Point) => {
    const last = path[path.length - 1];
    if (point[0] !== last[0] || point[1] !== last[1]) path.push(point);
  };
  for (const [start, [x, y], end] of link.turns) {
    const a = Math.atan2(start[1] - y, start[0] - x);
    const b = Math.atan2(end[1] - y, end[0] - x);
    const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    append(start);
    for (let i = 1; i < 32; i++) {
      const angle = a + turn * i / 32;
      path.push([x + field.turnRadiusM * Math.cos(angle), y + field.turnRadiusM * Math.sin(angle)]);
    }
    append(end);
  }
  append(field.points[link.to]);
  return path;
}
