import { airsAt, hasWindow } from './fillerWindow.ts';

type PriorityProgram = {
  uuid: string;
  externalKey: string;
  duration: number;
};

export type PriorityCandidate<T extends PriorityProgram> = {
  program: T;
  fillerListId: string;
  listCooldownMs: number;
};

export type FillerPlay = {
  programUuid: string;
  fillerListId: string | null;
  playedAt: Date;
};

export type PriorityRequest<T extends PriorityProgram> = {
  plays: readonly FillerPlay[];
  repeatCooldownMs: number;
  maxDurationMs: number;
  /** When the program would start if picked. */
  airTimeOf: (program: T) => number;
  seedMs: number;
};

/**
 * Picks a dated filler that goes ahead of the undated ones: inside its window,
 * short enough and off both cooldowns. The least recently played wins; ties
 * take turns by seed, so the same request always gets the same answer.
 */
export function pickPriority<T extends PriorityProgram>(
  candidates: readonly PriorityCandidate<T>[],
  request: PriorityRequest<T>,
): PriorityCandidate<T> | undefined {
  const programPlays = new Map<string, number>();
  const listPlays = new Map<string, number>();
  for (const play of request.plays) {
    const playedAt = play.playedAt.getTime();
    programPlays.set(
      play.programUuid,
      Math.max(playedAt, programPlays.get(play.programUuid) ?? 0),
    );
    if (play.fillerListId) {
      listPlays.set(
        play.fillerListId,
        Math.max(playedAt, listPlays.get(play.fillerListId) ?? 0),
      );
    }
  }

  const eligible = candidates.filter(
    ({ program, fillerListId, listCooldownMs }) => {
      if (!hasWindow(program) || program.duration > request.maxDurationMs) {
        return false;
      }
      const airTime = request.airTimeOf(program);
      return (
        airsAt(program, airTime) &&
        airTime - (programPlays.get(program.uuid) ?? 0) >=
          request.repeatCooldownMs &&
        airTime - (listPlays.get(fillerListId) ?? 0) >= listCooldownMs
      );
    },
  );

  const lastPlay = ({ program }: PriorityCandidate<T>) =>
    programPlays.get(program.uuid) ?? 0;
  const oldest = Math.min(...eligible.map(lastPlay));
  const tied = eligible
    .filter((candidate) => lastPlay(candidate) === oldest)
    .toSorted((a, b) => a.program.uuid.localeCompare(b.program.uuid));
  return tied[Math.floor(request.seedMs / 60_000) % tied.length];
}
