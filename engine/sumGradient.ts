import { evaluate, totalDuration } from '@/engine/curveEngine';
import type { StopwatchType } from '@/types/models';

/**
 * Colouring for the combined (sum) curve.
 *
 * The line is painted with a horizontal gradient that cycles through the
 * colours of the doses contributing to the sum at each moment, so it is
 * always made of real curve colours rather than one averaged colour that
 * could be mistaken for a different substance.
 *
 * A dose only lends its colour while its own curve is above zero: nothing
 * before it starts, nothing once it is done.
 */

export interface SumContributor {
  type: StopwatchType;
  startTime: number;
}

export interface GradientStop {
  /** Position across the visible window, 0..1, non-decreasing. */
  offset: number;
  color: string;
}

interface Band {
  from: number;
  to: number;
  color: string;
}

/** Smallest part of a cycle a contributing colour gets, so weak ones stay visible. */
const MIN_SHARE = 0.18;
/** Part of each band, at either end, spent blending into its neighbour. */
const BLEND = 0.2;

/** Colours adding to the sum at `t`, with normalised shares, in entry order. */
export function contributingColors(
  entries: SumContributor[],
  t: number,
): { color: string; share: number }[] {
  // Several doses of one substance share a colour, so they share a band.
  const byColor = new Map<string, number>();
  for (const e of entries) {
    const v = evaluate(e.type, t - e.startTime);
    if (v > 0) byColor.set(e.type.color, (byColor.get(e.type.color) ?? 0) + v);
  }
  const total = [...byColor.values()].reduce((s, v) => s + v, 0);
  if (total <= 0) return [];
  const floored = [...byColor].map(([color, v]) => ({ color, share: Math.max(v / total, MIN_SHARE) }));
  const sum = floored.reduce((s, c) => s + c.share, 0);
  return floored.map(c => ({ color: c.color, share: c.share / sum }));
}

/**
 * Gradient stops for the sum curve over [wStart, wEnd].
 *
 * `cycleMs` is how much time one full run through the colours covers. Cycles
 * are counted from `now` rather than from the window edge so the bands stay
 * put on the curve while panning and as the clock ticks.
 */
export function sumGradientStops(
  entries: SumContributor[],
  wStart: number,
  wEnd: number,
  now: number,
  cycleMs: number,
  idleColor: string,
): GradientStop[] {
  const wDur = wEnd - wStart;
  if (wDur <= 0 || cycleMs <= 0) return [];

  // Cut the window at every cycle edge and at every dose start/end, so the
  // set of contributors is constant within each slice.
  const cuts = new Set<number>([wStart, wEnd]);
  for (let k = Math.ceil((wStart - now) / cycleMs); now + k * cycleMs < wEnd; k++) {
    cuts.add(now + k * cycleMs);
  }
  for (const e of entries) {
    cuts.add(e.startTime);
    cuts.add(e.startTime + totalDuration(e.type));
  }
  const edges = [...cuts].filter(t => t >= wStart && t <= wEnd).sort((a, b) => a - b);

  const bands: Band[] = [];
  const push = (from: number, to: number, color: string) => {
    const last = bands[bands.length - 1];
    if (last && last.color === color) last.to = to;
    else bands.push({ from, to, color });
  };
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const colors = contributingColors(entries, (a + b) / 2);
    if (colors.length === 0) {
      push(a, b, idleColor);
      continue;
    }
    let from = a;
    for (const c of colors) {
      const to = from + c.share * (b - a);
      push(from, to, c.color);
      from = to;
    }
  }

  // Blend width is capped by the cycle so a long single-colour stretch does
  // not fade over hours.
  const at = (t: number) => Math.min(1, Math.max(0, (t - wStart) / wDur));
  return bands.flatMap(({ from, to, color }) => {
    const blend = Math.min((to - from) * BLEND, cycleMs * 0.08);
    return [
      { offset: at(from + blend), color },
      { offset: at(to - blend), color },
    ];
  });
}
