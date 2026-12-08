/** Formatting helpers shared by the HUD, level select and result screen. */

/** `83456` -> `1:23.45`. Negative or invalid input reads as `0:00.00`. */
export function formatTime(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalCentis = Math.floor(safe / 10);
  const centis = totalCentis % 100;
  const totalSeconds = Math.floor(totalCentis / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/** Lay `count` items out in rows of at most `perRow`, centred on `centerX`. */
export function gridPositions(
  count: number,
  perRow: number,
  cellW: number,
  cellH: number,
  gap: number,
  centerX: number,
  top: number,
): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const columns = Math.max(1, Math.floor(perRow));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns);
    const col = i % columns;
    const inRow = Math.min(columns, count - row * columns);
    const rowWidth = inRow * cellW + (inRow - 1) * gap;
    out.push({
      x: centerX - rowWidth / 2 + cellW / 2 + col * (cellW + gap),
      y: top + cellH / 2 + row * (cellH + gap),
    });
  }
  return out;
}
