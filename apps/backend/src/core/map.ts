import type { Hall, HallBooth } from "./types.js";

// Booths sit on a grid. Distances are estimates from the grid, not surveyed measurements.
export const CELL_METERS = 4;
export const ROW_METERS = 10;
export const HALL_METERS = 60;

export function defaultHalls(): Hall[] {
  return ["1", "2", "3"].map((id, index) => {
    const letter = "ABC"[index];
    const booths: HallBooth[] = Array.from({ length: 21 }, (_, i) => ({
      code: `${letter}${String(i + 1).padStart(2, "0")}`,
      row: Math.floor(i / 7),
      col: i % 7,
    }));
    return { id, version: 1, booths, draft: booths };
  });
}

export type Spot = { hall: string; code: string };

/** Walking estimate along aisles. `from` of null means the hall entrance. */
export function distance(halls: Hall[], from: Spot | null, to: Spot): number {
  const locate = (spot: Spot) => halls.find((h) => h.id === spot.hall)?.booths.find((b) => b.code === spot.code);
  const target = locate(to);
  if (!target) return Number.MAX_SAFE_INTEGER;
  const rows = halls.find((h) => h.id === to.hall)!.booths.reduce((max, b) => Math.max(max, b.row), 0);
  const entrance = { row: rows + 1, col: -1 };
  const start = from && locate(from);
  const sameHall = start && from!.hall === to.hall;
  const origin = sameHall ? start : entrance;
  if (sameHall && start.row === target.row) return Math.abs(start.col - target.col) * CELL_METERS;
  // Leave the row through the side aisle, then walk along the target row.
  const walk =
    (origin.col + 1) * CELL_METERS + Math.abs(origin.row - target.row) * ROW_METERS + (target.col + 1) * CELL_METERS;
  if (sameHall || !from) return walk;
  const fromHall = halls.findIndex((h) => h.id === from.hall);
  const toHall = halls.findIndex((h) => h.id === to.hall);
  return walk + Math.abs(fromHall - toHall) * HALL_METERS;
}
