import type { FrameSize } from '@/ffmpeg/builder/types.js';
import type { MusicOverlay } from '@tunarr/types';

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

type Entrance = Exclude<MusicOverlay['entrance'], 'auto'>;

/** The side the labels come from when left to the position. */
function resolveEntrance(config: MusicOverlay): Entrance {
  if (config.entrance !== 'auto') {
    return config.entrance;
  }

  const [, column] = config.position.split('-');
  return column === 'left' ? 'left' : column === 'right' ? 'right' : 'bottom';
}

/** Where the labels rest, and where they slide from. */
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

  const share = config.slideDistancePercent / 100;
  const slideX = Math.round(share * frame.width);
  const slideY = Math.round(share * frame.height);
  const offsets: Record<Entrance, [number, number]> = {
    left: [-slideX, 0],
    right: [slideX, 0],
    top: [0, -slideY],
    bottom: [0, slideY],
    fade: [0, 0],
  };
  const [dx, dy] = offsets[resolveEntrance(config)];

  // Numpad layout: 1-3 is the bottom row, 7-9 the top one.
  const rowBase = row === 'bottom' ? 0 : row === 'middle' ? 3 : 6;
  const columnOffset = column === 'left' ? 1 : column === 'center' ? 2 : 3;

  return {
    x,
    y,
    fromX: x + dx,
    fromY: y + dy,
    alignment: rowBase + columnOffset,
  };
}

type LinePosition = Pick<
  ReturnType<typeof placement>,
  'x' | 'y' | 'fromX' | 'fromY'
>;

/**
 * Each line is placed on its own, so the second can trail the first. A line is
 * as tall as its font size, and the pair keeps the anchor of the position.
 */
function linePositions(
  config: MusicOverlay,
  position: LinePosition,
  [firstSize, secondSize]: [number, number],
): [LinePosition, LinePosition] {
  const [row] = config.position.split('-');
  const [firstShift, secondShift] =
    row === 'top'
      ? [0, firstSize]
      : row === 'bottom'
        ? [-secondSize, 0]
        : [-Math.round(secondSize / 2), Math.round(firstSize / 2)];
  const shifted = (dy: number): LinePosition => ({
    ...position,
    y: position.y + dy,
    fromY: position.fromY + dy,
  });

  return [shifted(firstShift), shifted(secondShift)];
}

/**
 * One appearance takes three events, because an ASS event holds a single
 * `\move`: enter, rest, leave.
 */
function events(
  config: MusicOverlay,
  { startMs, endMs }: Window,
  { x, y, fromX, fromY }: LinePosition,
  text: string,
) {
  const half = Math.floor((endMs - startMs) / 2);
  const moves = fromX !== x || fromY !== y;
  const slide = moves ? Math.min(config.slideSeconds * 1000, half) : 0;
  const fade = Math.min(config.fadeSeconds * 1000, half);
  const transition = Math.max(slide, fade);
  const line = (from: number, to: number, tags: string) =>
    `Dialogue: 0,${timestamp(from)},${timestamp(to)},Label,,0,0,0,,{${tags}}${text}`;

  const rest = `\\pos(${x},${y})`;
  const enter =
    slide > 0 ? `\\move(${fromX},${fromY},${x},${y},0,${slide})` : rest;
  const leave =
    slide > 0
      ? `\\move(${x},${y},${fromX},${fromY},${transition - slide},${transition})`
      : rest;

  return [
    ...(transition > 0
      ? [line(startMs, startMs + transition, `${enter}\\fad(${fade},0)`)]
      : []),
    line(startMs + transition, endMs - transition, rest),
    ...(transition > 0
      ? [line(endMs - transition, endMs, `${leave}\\fad(0,${fade})`)]
      : []),
  ];
}

// ASS colours read &HAABBGGRR, where an alpha of 00 is opaque.
function assColor(hex: string, opacity: number = 100) {
  const alpha = Math.round(255 * (1 - opacity / 100))
    .toString(16)
    .padStart(2, '0');
  const [, red, green, blue] = /^#(..)(..)(..)$/.exec(hex) ?? [];
  return `&H${alpha}${blue ?? 'ff'}${green ?? 'ff'}${red ?? 'ff'}`.toUpperCase();
}

/** The style fields that depend on the backdrop, and its per-event tags. */
function backdrop(config: MusicOverlay, size: number) {
  switch (config.backdrop) {
    case 'outline': {
      const width = Math.max(1, Math.round(size / 18));
      return {
        color: assColor(config.backdropColor),
        borderStyle: 1,
        outline: width,
        shadow: width,
        tags: '',
      };
    }
    case 'box': {
      // Horizontal padding only: vertical padding would overlap the boxes of
      // the two lines and darken the seam.
      const padding = Math.round(size / 4);
      return {
        color: assColor(config.backdropColor, config.backdropOpacity),
        borderStyle: 3,
        outline: padding,
        shadow: 0,
        tags: `{\\xbord${padding}\\ybord0}`,
      };
    }
    case 'none':
      return {
        color: assColor(config.backdropColor),
        borderStyle: 1,
        outline: 0,
        shadow: 0,
        tags: '',
      };
  }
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
  const clean = (raw: string) =>
    config.uppercase ? sanitize(raw).toLocaleUpperCase() : sanitize(raw);
  const artistLine = {
    text: clean(artist),
    color: config.artistColor,
    opacity: config.artistOpacity,
  };
  const titleLine = {
    text: clean(title),
    color: config.titleColor,
    opacity: config.titleOpacity,
  };
  const lines = (
    config.order === 'title_first'
      ? [titleLine, artistLine]
      : [artistLine, titleLine]
  ).filter((line) => !!line.text);
  const windows = overlayWindows(config, programDurationMs);
  if (lines.length === 0 || windows.length === 0) {
    return;
  }

  const size = Math.round((config.sizePercent / 100) * frame.height);
  const secondSize = Math.round((size * config.secondLineScalePercent) / 100);
  const box = backdrop(config, size);
  const position = placement(config, frame);
  const positions =
    lines.length > 1
      ? linePositions(config, position, [size, secondSize])
      : [position];

  const dialogues = lines.flatMap((line, index) => {
    const second = index > 0;
    // A box keeps its own opacity, so only the text of the line fades with it.
    const alpha =
      line.opacity < 100
        ? `\\${config.backdrop === 'box' ? '1a' : 'alpha'}&H${assColor('#ffffff', line.opacity).slice(2, 4)}&`
        : '';
    const style = second
      ? `\\b${config.secondLineBold ? 1 : 0}\\fs${secondSize}`
      : '';
    const color = `\\c&H${assColor(line.color).slice(4)}&`;
    const text = `${box.tags}{${style}${color}${alpha}}${line.text}`;
    const delayMs = second ? config.lineDelaySeconds * 1000 : 0;

    return windows.flatMap(({ startMs, endMs }) => {
      const delay = Math.min(delayMs, Math.floor((endMs - startMs) / 2));
      const window = {
        startMs: startMs + delay,
        endMs: Math.min(endMs + delay, programDurationMs),
      };
      return events(config, window, positions[index] ?? position, text);
    });
  });

  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${frame.width}`,
    `PlayResY: ${frame.height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment',
    `Style: Label,${config.font},${size},&H00FFFFFF,${box.color},&H80000000,-1,${box.borderStyle},${box.outline},${box.shadow},${position.alignment}`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...dialogues,
    '',
  ].join('\n');
}
