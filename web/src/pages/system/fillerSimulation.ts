import type { GetChannelFillerSimulationResponse } from '@/generated/types.gen.ts';

export type SimulationEntry = GetChannelFillerSimulationResponse[number];

/**
 * The part of a timeline a simulated clock has reached, and the position of the
 * entry on air, if any.
 */
export function revealedEntries(
  entries: readonly SimulationEntry[],
  clockMs: number,
) {
  const revealed = entries.filter((entry) => entry.startMs <= clockMs);
  const last = revealed.at(-1);
  const onAir = last && clockMs < last.startMs + last.durationMs;
  return { revealed, onAirIndex: onAir ? revealed.length - 1 : undefined };
}
