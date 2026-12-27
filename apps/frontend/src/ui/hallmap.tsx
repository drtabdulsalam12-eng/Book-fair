import { distance } from "../../../backend/src/core/map";
import type { Hall } from "../../../backend/src/core/types";
import type { Spot } from "../lib/app";
import { num, tr } from "../lib/i18n";

const CELL = 40,
  ROW = 70,
  PAD = 30;

export function HallMap({
  hall,
  from,
  to,
  wished = [],
  free = [],
  onPick,
  visitor = true,
}: {
  hall: Hall;
  from?: Spot;
  to?: string;
  wished?: string[];
  free?: string[];
  onPick?(code: string): void;
  visitor?: boolean;
}) {
  const cols = Math.max(7, ...hall.booths.map((b) => b.col + 1));
  const rows = Math.max(1, ...hall.booths.map((b) => b.row + 1));
  const width = PAD * 2 + cols * CELL;
  const height = PAD * 2 + (rows + 1) * ROW;
  const centre = (row: number, col: number) => [PAD + col * CELL + CELL / 2, PAD + row * ROW + 20] as const;
  const points = (list: (readonly [number, number])[]) => list.map(([x, y]) => `${x},${y}`).join(" ");

  const start = from && from.hall === hall.id ? hall.booths.find((b) => b.code === from.code) : undefined;
  const origin = start
    ? ([centre(start.row, start.col)[0], centre(start.row, start.col)[1] + 32] as const)
    : ([PAD / 2, PAD + rows * ROW + 20] as const);
  const target = hall.booths.find((b) => b.code === to);
  let path: (readonly [number, number])[] = [];
  if (target) {
    const [tx, ty] = centre(target.row, target.col);
    const aisle = ty + 32;
    path =
      start && start.row === target.row
        ? [origin, [tx, aisle], [tx, ty + 20]]
        : [origin, [PAD / 2, origin[1]], [PAD / 2, aisle], [tx, aisle], [tx, ty + 20]];
  }
  return (
    <svg className="map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={tr("خريطة الصالة", "Hall map")}>
      {path.length > 0 && <polyline className="path" points={points(path)} />}
      {hall.booths.map((b) => {
        const [x, y] = centre(b.row, b.col);
        const isTo = b.code === to;
        const state = isTo ? "to" : wished.includes(b.code) ? "wish" : free.includes(b.code) ? "free" : "";
        return (
          <g key={b.code} onClick={() => onPick?.(b.code)}>
            <title>{b.code}</title>
            <rect className={`stall ${state}`} x={x - 17} y={y - 20} width={34} height={40} />
            <text className={isTo ? "to" : ""} x={x} y={y + 4}>
              {b.code}
            </text>
          </g>
        );
      })}
      {visitor && (
        <g>
          <circle cx={origin[0]} cy={origin[1]} r="8" fill="#2e2016" />
          <text x={origin[0]} y={origin[1] + 22}>
            {tr("أنت هنا", "You")}
          </text>
        </g>
      )}
    </svg>
  );
}

export function meters(halls: Hall[], from: Spot, to: { hall: string; code: string }) {
  const value = Math.round(distance(halls, from, to));
  if (value === 0) return tr("أنت هنا", "You are here");
  return value > 1e6 ? "" : tr(`حوالي ${num(value)} متر`, `about ${value} m`);
}
