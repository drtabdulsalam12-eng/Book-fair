import { useRef, useState } from "react";
import { distance } from "../../../backend/src/core/map";
import type { Hall } from "../../../backend/src/core/types";
import type { Spot } from "../lib/app";
import { num, tr } from "../lib/i18n";

const CELL = 40,
  ROW = 70,
  PAD = 30;

/** Grid coordinates to screen: flat plan, or an isometric view that can be turned by dragging. */
function projector(cols: number, rows: number, angle: number | null) {
  const width = PAD * 2 + cols * CELL;
  const height = PAD * 2 + (rows + 1) * ROW;
  if (angle === null) return { width, height, at: (x: number, y: number) => [x, y] as const, lift: 0 };
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const radius = Math.hypot(width, height) / 2;
  return {
    width: radius * 2,
    height: radius * 1.3,
    lift: 16,
    at: (x: number, y: number) => {
      const dx = x - width / 2,
        dy = y - height / 2;
      return [radius + dx * cos - dy * sin, radius * 0.65 + (dx * sin + dy * cos) * 0.55] as const;
    },
  };
}

export function HallMap({
  hall,
  from,
  to,
  wished = [],
  free = [],
  onPick,
  three = false,
  visitor = true,
}: {
  hall: Hall;
  from?: Spot;
  to?: string;
  wished?: string[];
  free?: string[];
  onPick?(code: string): void;
  three?: boolean;
  visitor?: boolean;
}) {
  const [angle, setAngle] = useState(0.6);
  const drag = useRef<number | null>(null);
  const cols = Math.max(7, ...hall.booths.map((b) => b.col + 1));
  const rows = Math.max(1, ...hall.booths.map((b) => b.row + 1));
  const view = projector(cols, rows, three ? angle : null);
  const centre = (row: number, col: number) => [PAD + col * CELL + CELL / 2, PAD + row * ROW + 20] as const;
  const points = (list: (readonly [number, number])[], lift = 0) =>
    list
      .map(([x, y]) => {
        const [a, b] = view.at(x, y);
        return `${a},${b - lift}`;
      })
      .join(" ");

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
  // Far booths are drawn first so near ones overlap them correctly.
  const ordered = [...hall.booths].sort(
    (a, b) => view.at(...centre(a.row, a.col))[1] - view.at(...centre(b.row, b.col))[1],
  );

  return (
    <svg
      className="map"
      viewBox={`0 0 ${view.width} ${view.height}`}
      role="img"
      aria-label={tr("خريطة الصالة", "Hall map")}
      onPointerDown={(e) => three && (drag.current = e.clientX)}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
      onPointerMove={(e) => {
        if (drag.current !== null) {
          setAngle((a) => a + (e.clientX - drag.current!) / 150);
          drag.current = e.clientX;
        }
      }}
    >
      {path.length > 0 && <polyline className="path" points={points(path)} />}
      {ordered.map((b) => {
        const [x, y] = centre(b.row, b.col);
        const corners: (readonly [number, number])[] = [
          [x - 17, y - 20],
          [x + 17, y - 20],
          [x + 17, y + 20],
          [x - 17, y + 20],
        ];
        const isTo = b.code === to;
        const state = isTo ? "to" : wished.includes(b.code) ? "wish" : free.includes(b.code) ? "free" : "";
        const [cx, cy] = view.at(x, y);
        return (
          <g key={b.code} onClick={() => onPick?.(b.code)}>
            <title>{b.code}</title>
            {three &&
              corners
                .map((c, i) => (
                  <polygon
                    key={i}
                    className={`side ${isTo ? "to" : ""}`}
                    points={`${points([c, corners[(i + 1) % 4]])} ${points([corners[(i + 1) % 4], c], view.lift)}`}
                  />
                ))
                .sort()}
            <polygon className={`stall ${state}`} points={points(corners, view.lift)} />
            <text className={isTo ? "to" : ""} x={cx} y={cy + 4 - view.lift}>
              {b.code}
            </text>
          </g>
        );
      })}
      {visitor &&
        (() => {
          const [x, y] = view.at(...origin);
          return (
            <g>
              <circle cx={x} cy={y} r="8" fill="#2e2016" />
              <text x={x} y={y + 22}>
                {tr("أنت هنا", "You")}
              </text>
            </g>
          );
        })()}
    </svg>
  );
}

export function meters(halls: Hall[], from: Spot, to: { hall: string; code: string }) {
  const value = Math.round(distance(halls, from, to));
  if (value === 0) return tr("أنت هنا", "You are here");
  return value > 1e6 ? "" : tr(`حوالي ${num(value)} متر`, `about ${value} m`);
}
