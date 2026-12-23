/**
 * useInteractionGuard
 *
 * Guards any action that puts a dose on the timeline (starting a timer now,
 * scheduling one for later, or moving a scheduled one) with two independent
 * checks, each with its own warning UI. Both can apply at once; when they do,
 * they're shown sequentially, redose first:
 *
 * 1. Redose check: another instance of the same type is too close in time.
 *    Either an earlier dose won't have peaked yet when this one starts, or a
 *    later (scheduled) dose would start before this one peaks. Surfaces
 *    RedoseWarningModal via `redosePendingType` / `redoseInfo`.
 * 2. Interaction check: the type is a substance with interactions against
 *    other tracked substances. Surfaces InteractionWarningModal via
 *    `pendingType` / `warningPairs`. Two doses count as overlapping when
 *    their interaction windows overlap: each window runs from the dose's
 *    start to interactionWindowEnd() (later of curve end and peak + 3
 *    half-lives). Same rule for starting now, scheduling and Start now.
 *    So whichever substance is taken first decides how long the pair warns.
 *
 * If both apply: the redose warning shows first. Confirming it then reveals
 * the interaction warning (the action is NOT run yet). Confirming that
 * finally runs the action. Canceling either warning aborts the whole flow.
 *
 * handleStart / guardDose return true if a warning was triggered (action
 * held), false if the action ran immediately.
 *
 * onConfirm returns true once the action has actually run (the whole chain
 * is resolved), false if it just advanced to the next warning in the chain.
 * Callers that auto-close a wrapping sheet on confirm should only do so when
 * onConfirm returns true (see AddStopwatchModal).
 */

import { useCallback, useState } from 'react';
import { getActiveInteractions } from '@/constants/interactions';
import { useStopwatch, effectiveElapsed, type AppState } from '@/store/StopwatchContext';
import { type WarningPair } from '@/components/InteractionWarningModal';
import { interactionWindowEnd, totalDuration } from '@/engine/curveEngine';
import type { StopwatchType } from '@/types/models';

/** Details of the closest same-type dose that triggers a redose warning. */
export interface RedoseConflict {
  /**
   * If the other dose is earlier: time from this dose's start until the other
   * peaks. If later: how long before this dose's peak the other one starts.
   */
  remainingMs: number;
  /** Effective start time (ms) of the conflicting dose. */
  otherStart: number;
  /** True when the conflicting dose starts after this one. */
  otherIsLater: boolean;
  /** Start time of the dose being checked (ms). */
  startTime: number;
  /** True when the dose being checked is in the future (scheduling). */
  isScheduled: boolean;
}

export interface DoseConflicts {
  interactionPairs: WarningPair[] | null;
  redose: RedoseConflict | null;
}

/**
 * Pure check: what would conflict if a dose of `typeId` started at
 * `startTime`? `excludeId` skips the stopwatch being rescheduled.
 */
export function computeDoseConflicts(
  state: AppState,
  typeId: string,
  startTime: number,
  now: number,
  excludeId?: string,
): DoseConflicts {
  const type = state.types.find(t => t.id === typeId);
  if (!type) return { interactionPairs: null, redose: null };

  const isScheduled = startTime > now;
  const newWindowEnd = interactionWindowEnd(type, startTime);
  const others = state.activeStopwatches
    .filter(sw => sw.id !== excludeId)
    .flatMap(sw => {
      const t = state.types.find(tp => tp.id === sw.typeId);
      if (!t) return [];
      const start = now - effectiveElapsed(sw, now);
      return [{
        sw, type: t, start,
        effectEnd: start + totalDuration(t),
        windowEnd: interactionWindowEnd(t, start),
      }];
    });

  // ── Interactions ──────────────────────────────────────────────────────
  let interactionPairs: WarningPair[] | null = null;
  if (type.isSubstance && state.showInteractionWarnings) {
    const overlapping = others
      .filter(o => o.type.isSubstance && o.type.id !== typeId)
      .filter(o => startTime < o.windowEnd && o.start < newWindowEnd);
    const relevantIds = [...new Set(overlapping.map(o => o.type.id))];

    // Per other type: if every overlapping dose's effects are already over
    // by the new start time, it only overlaps through its residual window.
    // Record how much of that window is left so the dialog can say so.
    const residualMs = new Map<string, number>();
    for (const id of relevantIds) {
      const doses = overlapping.filter(o => o.type.id === id);
      if (doses.every(o => o.effectEnd <= startTime)) {
        residualMs.set(id, Math.max(...doses.map(o => o.windowEnd - startTime)));
      }
    }

    if (relevantIds.length > 0) {
      const rawPairs = getActiveInteractions([type, ...state.types.filter(t => relevantIds.includes(t.id))])
        .filter(p => p.idA === typeId || p.idB === typeId)
        .filter(p => !p.interaction.status.startsWith('Low Risk'));

      if (rawPairs.length > 0) {
        const seen = new Set<string>();
        const pairs: WarningPair[] = [];
        for (const p of rawPairs) {
          const key = [p.idA, p.idB].sort().join('+');
          if (!seen.has(key)) {
            seen.add(key);
            const otherId = p.idA === typeId ? p.idB : p.idA;
            const lingerMs = residualMs.get(otherId);
            pairs.push({
              nameA: state.types.find(t => t.id === p.idA)?.name ?? p.idA,
              nameB: state.types.find(t => t.id === p.idB)?.name ?? p.idB,
              interaction: p.interaction,
              residual: lingerMs !== undefined
                ? { name: state.types.find(t => t.id === otherId)?.name ?? otherId, msLeft: lingerMs }
                : undefined,
            });
          }
        }
        interactionPairs = pairs;
      }
    }
  }

  // ── Redose ────────────────────────────────────────────────────────────
  // Two doses of the same type closer together than time-to-peak. Applies
  // to any type, not just substances.
  let redose: RedoseConflict | null = null;
  if (state.showRedoseWarnings) {
    const toPeak = type.onsetDuration + type.comeupDuration;
    let closestGap = Infinity;
    for (const o of others) {
      if (o.type.id !== typeId) continue;
      const gap = Math.abs(startTime - o.start);
      if (gap >= toPeak || gap >= closestGap) continue;
      closestGap = gap;
      redose = {
        remainingMs: toPeak - gap,
        otherStart: o.start,
        otherIsLater: o.start > startTime,
        startTime,
        isScheduled,
      };
    }
  }

  return { interactionPairs, redose };
}

interface GuardResult {
  /** Start a new timer now. Returns true if a warning was shown (held). */
  handleStart: (typeId: string) => boolean;
  /** Start a new timer at `startTime` (past or future). Returns true if held. */
  handleStartAt: (typeId: string, startTime: number) => boolean;
  /**
   * Generic guard: check a dose of `typeId` at `startTime` (skipping
   * `excludeId`), then run `action` immediately or after confirmation.
   * Returns true if a warning was shown (action held).
   */
  guardDose: (typeId: string, startTime: number, excludeId: string | undefined, action: () => void) => boolean;
  // Interaction warning (InteractionWarningModal)
  pendingType: StopwatchType | null;
  warningPairs: WarningPair[];
  // Redose warning (RedoseWarningModal)
  redosePendingType: StopwatchType | null;
  redoseRemainingMs: number;
  redoseInfo: RedoseConflict | null;
  /** True while the held action schedules a dose in the future. */
  isScheduling: boolean;
  /**
   * Call when user confirms. Returns true if the action ran (flow fully
   * resolved), false if a chained warning is now pending.
   */
  onConfirm: () => boolean;
  /** Call when user cancels the warning. Aborts the entire chain. */
  onCancel: () => void;
}

export function useInteractionGuard(): GuardResult {
  const { state, startStopwatch } = useStopwatch();

  const [pendingType, setPendingType]     = useState<StopwatchType | null>(null);
  const [warningPairs, setWarningPairs]   = useState<WarningPair[]>([]);
  const [redosePendingType, setRedosePendingType] = useState<StopwatchType | null>(null);
  const [redoseInfo, setRedoseInfo] = useState<RedoseConflict | null>(null);
  // Interaction pairs computed alongside a redose warning, held until the
  // redose warning is confirmed (redose takes precedence in display order).
  const [deferredPairs, setDeferredPairs] = useState<WarningPair[] | null>(null);
  // The action to run once every warning is confirmed. Wrapped in an object
  // so useState doesn't treat the function as an updater.
  const [pendingAction, setPendingAction] = useState<{ run: () => void } | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);

  const guardDose = useCallback((
    typeId: string,
    startTime: number,
    excludeId: string | undefined,
    action: () => void,
  ): boolean => {
    const type = state.types.find(t => t.id === typeId);
    if (!type) return false;
    const now = Date.now();
    const { interactionPairs, redose } = computeDoseConflicts(state, typeId, startTime, now, excludeId);

    if (!redose && !interactionPairs) {
      action();
      return false;
    }

    setPendingAction({ run: action });
    setIsScheduling(startTime > now);
    if (redose) {
      setRedosePendingType(type);
      setRedoseInfo(redose);
      setDeferredPairs(interactionPairs);
    } else {
      setPendingType(type);
      setWarningPairs(interactionPairs ?? []);
    }
    return true;
  }, [state]);

  const handleStart = useCallback(
    (typeId: string) => guardDose(typeId, Date.now(), undefined, () => startStopwatch(typeId)),
    [guardDose, startStopwatch],
  );

  const handleStartAt = useCallback(
    (typeId: string, startTime: number) =>
      guardDose(typeId, startTime, undefined, () =>
        // A future start time is a plan the user has yet to confirm taking;
        // a past one is a dose they are logging after the fact.
        startStopwatch(typeId, undefined, startTime, startTime > Date.now())),
    [guardDose, startStopwatch],
  );

  const reset = useCallback(() => {
    setPendingType(null);
    setWarningPairs([]);
    setRedosePendingType(null);
    setRedoseInfo(null);
    setDeferredPairs(null);
    setPendingAction(null);
    setIsScheduling(false);
  }, []);

  const onConfirm = useCallback((): boolean => {
    if (redosePendingType && deferredPairs) {
      // Chain into the interaction warning instead of running yet.
      const type = redosePendingType;
      setRedosePendingType(null);
      setRedoseInfo(null);
      setPendingType(type);
      setWarningPairs(deferredPairs);
      setDeferredPairs(null);
      return false;
    }
    pendingAction?.run();
    reset();
    return true;
  }, [redosePendingType, deferredPairs, pendingAction, reset]);

  return {
    handleStart, handleStartAt, guardDose,
    pendingType, warningPairs,
    redosePendingType, redoseRemainingMs: redoseInfo?.remainingMs ?? 0, redoseInfo,
    isScheduling,
    onConfirm, onCancel: reset,
  };
}
