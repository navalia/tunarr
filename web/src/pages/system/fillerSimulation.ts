import type { GetChannelFillerSimulationResponse } from '@/generated/types.gen.ts';
import dayjs from 'dayjs';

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

export type SimulationLogHeader = {
  channel: string;
  from: number;
  hours: number;
  /** How far the simulated clock had got when the log was taken. */
  clockMs: number;
};

const KindMeanings: Record<SimulationEntry['kind'], string> = {
  program: 'scheduled program',
  scheduled: 'filler placed in the lineup by the schedule',
  replaced:
    'filler swapped in because the scheduled one was outside its window',
  priority: 'dated filler given precedence over undated ones',
  flex: 'filler picked at random during a flex break',
  post: 'post-roll, picked when the break aired',
  tail: 'slot tail, picked when the break aired',
  head: 'slot head, picked when the break aired',
  pre: 'pre-roll, picked when the break aired',
  fallback: 'channel fallback clip',
  offline: 'offline screen, nothing to play',
  error: 'the item could not be resolved',
};

/**
 * The timeline as a Markdown document that reads well and that an AI agent can
 * parse: what was run, what each kind means, then one row per event, oldest
 * first. It stays in English whatever the interface language is.
 */
export function formatSimulationLog(
  header: SimulationLogHeader,
  entries: readonly SimulationEntry[],
) {
  const moment = (ms: number | undefined) =>
    ms === undefined ? '' : dayjs(ms).format('YYYY-MM-DDTHH:mm:ssZ');
  const cell = (value: string | undefined) =>
    (value ?? '').replace(/\s+/g, ' ').replaceAll('|', '\\|');
  const row = (values: readonly string[]) => `| ${values.join(' | ')} |`;
  const columns = [
    '#',
    'start',
    'duration_s',
    'kind',
    'title',
    'filler_list',
    'valid_from',
    'valid_until',
    'dropped_as_outside_window',
  ];
  const kinds = [...new Set(entries.map((entry) => entry.kind))];

  return [
    '# Tunarr filler simulation',
    '',
    `- channel: ${header.channel}`,
    `- simulated_from: ${moment(header.from)}`,
    `- requested_hours: ${header.hours}`,
    `- log_reaches: ${moment(header.clockMs)}`,
    `- events: ${entries.length}`,
    '',
    '## Kinds',
    '',
    ...kinds.map((kind) => `- ${kind}: ${KindMeanings[kind]}`),
    '',
    '## Events',
    '',
    row(columns),
    row(columns.map(() => '---')),
    ...entries.map((entry, index) =>
      row([
        String(index + 1),
        moment(entry.startMs),
        String(Math.round(entry.durationMs / 100) / 10),
        entry.kind,
        cell(entry.title),
        cell(entry.fillerListName),
        moment(entry.validFrom),
        moment(entry.validUntil),
        cell(entry.expiredTitle),
      ]),
    ),
    '',
  ].join('\n');
}
