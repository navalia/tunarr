import type { FrameSize } from '@/ffmpeg/builder/types.js';
import type { MusicOverlay } from '@tunarr/types';

const FontName = 'DejaVu Sans';
const FadeMs = 500;
const SlideMs = 600;
const MaxLineLength = 80;

export type MusicOverlayText = {
  title: string;
  artist: string;
};

type Window = { startMs: number; endMs: number };

/**
 * When the labels are on screen, in program time. The closing appearance is
 * left out when it would overlap the opening one.
 */
export function overlayWindows(
  config: MusicOverlay,
  programDurationMs: number,
): Window[] {
  const startMs = config.startDelaySeconds * 1000;
  const lengthMs = config.durationSeconds * 1000;
  if (startMs >= programDurationMs) {
    return [];
  }

  if (config.timing === 'until_end') {
    const endMs = programDurationMs - config.endOffsetSeconds * 1000;
    return endMs > startMs ? [{ startMs, endMs }] : [];
  }

  const opening = {
    startMs,
    endMs: Math.min(startMs + lengthMs, programDurationMs),
  };

  const closingStart = programDurationMs - startMs - lengthMs;
  if (!config.repeatBeforeEnd || closingStart <= opening.endMs) {
    return [opening];
  }

  return [opening, { startMs: closingStart, endMs: closingStart + lengthMs }];
}

// ASS reads `{...}` as override tags and `\` as the start of an escape.
function sanitize(raw: string) {
  return raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/[{}\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MaxLineLength);
}

function timestamp(ms: number) {
  const centis = Math.round(ms / 10);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const seconds = Math.floor(centis / 100);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}.${pad(centis % 100)}`;
}

/**
 * Where the labels rest, and where they slide from: the nearest side edge, or
 * the bottom for the centre column.
 */
function placement(config: MusicOverlay, frame: FrameSize) {
  const marginX = Math.round((config.horizontalMargin / 100) * frame.width);
  const marginY = Math.round((config.verticalMargin / 100) * frame.height);
  const [row, column] = config.position.split('-');

  const x =
    column === 'left'
      ? marginX
      : column === 'right'
        ? frame.width - marginX
        : Math.round(frame.width / 2);
  const y =
    row === 'top'
      ? marginY
      : row === 'bottom'
        ? frame.height - marginY
        : Math.round(frame.height / 2);

  const slide = Math.round(frame.width / 6);
  const fromX =
    column === 'left' ? x - slide : column === 'right' ? x + slide : x;
  const fromY = column === 'center' ? y + Math.round(frame.height / 10) : y;

  // Numpad layout: 1-3 is the bottom row, 7-9 the top one.
  const rowBase = row === 'bottom' ? 0 : row === 'middle' ? 3 : 6;
  const columnOffset = column === 'left' ? 1 : column === 'center' ? 2 : 3;

  return { x, y, fromX, fromY, alignment: rowBase + columnOffset };
}

/**
 * One appearance takes three events, because an ASS event holds a single
 * `\move`: slide and fade in, rest, slide and fade out.
 */
function events(
  { startMs, endMs }: Window,
  position: ReturnType<typeof placement>,
  text: string,
) {
  const { x, y, fromX, fromY } = position;
  const transition = Math.min(SlideMs, Math.floor((endMs - startMs) / 2));
  const fade = Math.min(FadeMs, transition);
  const line = (from: number, to: number, tags: string) =>
    `Dialogue: 0,${timestamp(from)},${timestamp(to)},Label,,0,0,0,,{${tags}}${text}`;

  return [
    line(
      startMs,
      startMs + transition,
      `\\move(${fromX},${fromY},${x},${y})\\fad(${fade},0)`,
    ),
    line(startMs + transition, endMs - transition, `\\pos(${x},${y})`),
    line(
      endMs - transition,
      endMs,
      `\\move(${x},${y},${fromX},${fromY})\\fad(0,${fade})`,
    ),
  ];
}

/**
 * Builds the subtitle script for one program. Timestamps are program time, so
 * the script does not depend on where playback starts.
 *
 * @returns undefined when there is nothing to show.
 */
export function musicOverlayAss(
  config: MusicOverlay,
  { title, artist }: MusicOverlayText,
  frame: FrameSize,
  programDurationMs: number,
): string | undefined {
  const lines = [sanitize(artist), sanitize(title)];
  const windows = overlayWindows(config, programDurationMs);
  if ((!lines[0] && !lines[1]) || windows.length === 0) {
    return;
  }

  const size = Math.round(frame.height / 22);
  const titleSize = Math.round(size * 0.8);
  const [artistLine, titleLine] = lines;
  const text = [
    artistLine,
    titleLine ? `{\\b0\\fs${titleSize}}${titleLine}` : '',
  ]
    .filter((line) => !!line)
    .join('\\N');
  const position = placement(config, frame);
  const outline = Math.max(1, Math.round(size / 18));

  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${frame.width}`,
    `PlayResY: ${frame.height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment',
    `Style: Label,${FontName},${size},&H00FFFFFF,&H00000000,&H80000000,-1,1,${outline},${outline},${position.alignment}`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...windows.flatMap((window) => events(window, position, text)),
    '',
  ].join('\n');
}
