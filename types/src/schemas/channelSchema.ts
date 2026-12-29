import z from 'zod/v4';
import type { TupleToUnion } from '../util.js';
import { ResolutionSchema } from './miscSchemas.js';
import {
  ChannelIconSchema,
  ContentProgramTypeSchema,
  StrictChannelIconSchema,
} from './utilSchemas.js';

export const WatermarkSchema = z.object({
  url: z.string().optional(),
  enabled: z.boolean(),
  position: z
    .union([
      z.literal('top-left'),
      z.literal('top-right'),
      z.literal('bottom-left'),
      z.literal('bottom-right'),
    ])
    .default('bottom-right'),
  width: z.number().positive(),
  verticalMargin: z.number().min(0).max(100),
  horizontalMargin: z.number().min(0).max(100),
  duration: z.number().min(0).default(0),
  fixedSize: z.boolean().optional(),
  animated: z.boolean().optional(),
  opacity: z.number().min(0).max(100).int().optional().catch(100).default(100),
  fadeConfig: z
    .array(
      z.object({
        programType: ContentProgramTypeSchema.optional().catch(undefined),
        // Encodes on/off period of displaying the watermark in mins.
        // e.g. a 5m period fades in the watermark every 5th min and displays it
        // for 5 mins.
        periodMins: z.number().positive().min(1),
        // If true, the watermark will fade in immediately on channel stream start.
        // If false, the watermark will start not visible and fade in after periodMins.
        leadingEdge: z.boolean().optional().catch(true),
      }),
    )
    .optional(),
});

/**
 * The watermark as accepted from a client.
 *
 * Same split as StrictChannelIconSchema: identical handling of a *missing*
 * field, validation failure instead of silent substitution for an *invalid*
 * one. The `.catch()` calls in WatermarkSchema above are kept because that
 * schema also sits on channel responses, which are serialized from an
 * unvalidated JSON column.
 *
 * What they were hiding:
 * - `opacity: 150`, `-10`, `50.5` or `"50"` was stored as 100, fully opaque.
 * - `fadeConfig[].programType: "movies"` (not a ContentProgramType) became
 *   undefined, which means "no restriction" — so a fade rule the user scoped
 *   to one program type silently applied to every program on the channel.
 * - `fadeConfig[].leadingEdge: "false"`, as a form serialiser would send it,
 *   became true, the opposite of what was asked for.
 */
export const StrictWatermarkSchema = WatermarkSchema.extend({
  opacity: z.number().min(0).max(100).int().optional().default(100),
  fadeConfig: z
    .array(
      z.object({
        programType: ContentProgramTypeSchema.optional(),
        periodMins: z.number().positive().min(1),
        leadingEdge: z.boolean().optional(),
      }),
    )
    .optional(),
});

export const MusicOverlayPositions = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;

// Fonts the Docker image installs.
export const MusicOverlayFonts = [
  'DejaVu Sans',
  'Liberation Sans',
  'Liberation Serif',
  'Lato',
  'Nunito',
  'Open Sans',
  'Roboto',
] as const;

export const MusicOverlayEntrances = [
  // The nearest side edge, or from below in the centre column.
  'auto',
  'left',
  'right',
  'top',
  'bottom',
  'fade',
] as const;

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/**
 * Title and artist drawn over music videos, sliding in and out.
 */
export const MusicOverlaySchema = z.object({
  enabled: z.boolean(),
  position: z.enum(MusicOverlayPositions),
  // Percentages of the frame width and height.
  horizontalMargin: z.number().min(0).max(100),
  verticalMargin: z.number().min(0).max(100),
  startDelaySeconds: z.number().min(0),
  // 'duration' keeps the labels up for durationSeconds; 'until_end' keeps them
  // up until endOffsetSeconds before the video ends.
  timing: z.enum(['duration', 'until_end']).default('duration'),
  durationSeconds: z.number().min(1),
  endOffsetSeconds: z.number().min(0).default(10),
  // Also shows the labels before the video ends. Only with 'duration'.
  repeatBeforeEnd: z.boolean(),

  font: z.enum(MusicOverlayFonts).default('DejaVu Sans'),
  // Height of the first line, as a percentage of the frame height.
  sizePercent: z.number().min(1).max(20).default(4.5),
  // The first line is bold and larger.
  order: z.enum(['artist_first', 'title_first']).default('artist_first'),
  artistColor: HexColorSchema.default('#ffffff'),
  titleColor: HexColorSchema.default('#ffffff'),
  backdrop: z.enum(['outline', 'box', 'none']).default('outline'),
  // Color of the outline or box.
  backdropColor: HexColorSchema.default('#000000'),
  // Opacity of the box.
  backdropOpacity: z.number().min(0).max(100).default(60),

  // The labels leave the way they came.
  entrance: z.enum(MusicOverlayEntrances).default('auto'),
  // Percentage of the frame width, or height for top and bottom.
  slideDistancePercent: z.number().min(0).max(100).default(15),
  slideSeconds: z.number().min(0).max(5).default(0.6),
  fadeSeconds: z.number().min(0).max(5).default(0.5),

  uppercase: z.boolean().default(false),
  artistOpacity: z.number().min(0).max(100).default(100),
  titleOpacity: z.number().min(0).max(100).default(100),
  // The second line, relative to the first.
  secondLineScalePercent: z.number().min(10).max(200).default(80),
  secondLineBold: z.boolean().default(false),
  // How long the second line trails the first, coming and going.
  lineDelaySeconds: z.number().min(0).max(2).default(0),
});

export const FillerCollectionSchema = z.object({
  id: z.string(),
  weight: z.number(),
  cooldownSeconds: z.number(),
});

export const ChannelOfflineSchema = z.object({
  picture: z.string().optional(),
  soundtrack: z.string().optional(),
  mode: z.union([z.literal('pic'), z.literal('clip')]),
});

export const ChannelTranscodingOptionsSchema = z.object({
  targetResolution: ResolutionSchema.optional(),
  videoBitrate: z.number().optional(),
  videoBufferSize: z.number().optional(),
});

export const HlsChannelStreamMode = 'hls';
export const HlsConcatChannelStreamMode = 'hls_concat';
export const HlsSlowerChannelStreamMode = 'hls_slower';
export const HlsSlowerConcatChannelStreamMode = 'hls_slower_concat';
export const MpegTsChannelStreamMode = 'mpegts';
export const MpegTsConcatChannelStreamMode = 'mpegts_concat';
export const HlsDirectStreamMode = 'hls_direct';
export const HlsDirectConcatStreamMode = 'hls_direct_concat';
export const HlsDirectV2StreamMode = 'hls_direct_v2';
export const HlsDirectV2ConcatStreamMode = 'hls_direct_v2_concat';
export const EtvNextStreamMode = 'etv_next';
export const EtvNextConcatStreamMode = 'etv_next_concat';

export const ChannelStreamMode = {
  Hls: HlsChannelStreamMode,
  HlsSlower: HlsSlowerChannelStreamMode,
  MpegTs: MpegTsChannelStreamMode,
  HlsDirect: HlsDirectStreamMode,
  HlsDirectV2: HlsDirectV2StreamMode,
} as const;

export const ChannelConcatStreamMode = {
  Hls: HlsConcatChannelStreamMode,
  HlsSlower: HlsSlowerConcatChannelStreamMode,
  MpegTs: MpegTsConcatChannelStreamMode,
  HlsDirect: HlsDirectConcatStreamMode,
  HlsDirectV2: HlsDirectV2ConcatStreamMode,
} as const;

export const ChannelStreamModes = [
  ChannelStreamMode.Hls,
  ChannelStreamMode.HlsSlower,
  ChannelStreamMode.MpegTs,
  ChannelStreamMode.HlsDirect,
  ChannelStreamMode.HlsDirectV2,
] as const;

export const ChannelConcatStreamModes = [
  ChannelConcatStreamMode.Hls,
  ChannelConcatStreamMode.HlsSlower,
  ChannelConcatStreamMode.MpegTs,
  ChannelConcatStreamMode.HlsDirect,
  ChannelConcatStreamMode.HlsDirectV2,
] as const;

export type ChannelStreamMode = TupleToUnion<typeof ChannelStreamModes>;
export const ChannelStreamModeSchema = z.enum(ChannelStreamModes);

export type ChannelConcatStreamMode = TupleToUnion<
  typeof ChannelConcatStreamModes
>;
export const ChannelConcatStreamModeSchema = z.enum(ChannelConcatStreamModes);

/**
 * Stream modes a running session can have, as opposed to the modes a channel
 * can be saved as. `etv_next` is a backend the feature flag routes to, not a
 * setting, so it appears in session keys and stream URLs but never on a
 * channel or in the database.
 */
export const SessionStreamModes = [
  ...ChannelStreamModes,
  EtvNextStreamMode,
] as const;

export const SessionConcatStreamModes = [
  ...ChannelConcatStreamModes,
  EtvNextConcatStreamMode,
] as const;

export type SessionStreamMode = TupleToUnion<typeof SessionStreamModes>;
export const SessionStreamModeSchema = z.enum(SessionStreamModes);

export type SessionConcatStreamMode = TupleToUnion<
  typeof SessionConcatStreamModes
>;
export const SessionConcatStreamModeSchema = z.enum(SessionConcatStreamModes);

export const StreamConnectionDetailsSchema = z.object({
  ip: z.ipv4().or(z.ipv6()),
  userAgent: z.string().optional(),
  lastHeartbeat: z.number().nonnegative().optional(),
  lastHeartbeatStr: z.iso.datetime({ offset: true }).optional(),
});

export const ChannelSessionSchema = z.object({
  type: z.enum([...SessionStreamModes, ...SessionConcatStreamModes]),
  state: z.string(),
  numConnections: z.number().nonnegative(),
  connections: z.array(StreamConnectionDetailsSchema),
});

export const ChannelSchema = z.object({
  disableFillerOverlay: z.boolean(),
  duration: z.number(),
  fillerCollections: z.array(FillerCollectionSchema).optional(),
  fillerRepeatCooldown: z.number().optional(),
  groupTitle: z.string(),
  guideFlexTitle: z.string().optional(),
  guideMinimumDuration: z.number(),
  icon: ChannelIconSchema,
  id: z.string(),
  name: z.string(),
  number: z.number(),
  offline: ChannelOfflineSchema,
  startTime: z.number(),
  stealth: z.boolean(),
  transcoding: ChannelTranscodingOptionsSchema.optional(),
  watermark: WatermarkSchema.optional(),
  musicOverlay: MusicOverlaySchema.optional(),
  onDemand: z.object({
    enabled: z.boolean(),
  }),
  programCount: z.number(),
  streamMode: ChannelStreamModeSchema,
  transcodeConfigId: z.uuid(),
  sessions: z.array(ChannelSessionSchema).optional(),

  /**
   * Routes this channel to the ErsatzTV next backend while the global feature
   * flag is off. The flag enrolls every channel on its own, so this only
   * decides anything when the flag is off. That is what lets a user move
   * channels over one at a time before flipping the flag for the rest.
   *
   * Defaulted rather than required so a client written before the field
   * existed can still save a channel.
   */
  useEtvNext: z.boolean().default(false),
  // The channel's stream selection profile. null means the default profile.
  streamSelectionProfileId: z.uuid().nullable(),

  // The program that plays during flex when the offline mode is 'clip' and no
  // filler is eligible. Only single-channel responses carry it. On save,
  // omitted leaves it unchanged and null clears it.
  fallbackProgramId: z.uuid().nullable().optional(),
});

// The write path validates strictly: a bad icon or watermark value is a 400,
// not a 200 that stored something else. The read path (ChannelSchema, used on
// channel responses) stays lenient so existing rows still serialize.
export const SaveableChannelSchema = ChannelSchema.omit({
  programCount: true,
  transcoding: true,
  sessions: true,
})
  .partial({
    onDemand: true,
    // Omitted leaves the assignment unchanged; null clears it.
    streamSelectionProfileId: true,
  })
  .extend({
    icon: StrictChannelIconSchema,
    watermark: StrictWatermarkSchema.optional(),
  });

// A missing startTime leaves the stored value unchanged. Server-computed
// rebases are exact and must survive saves of unrelated settings.
export const UpdateChannelRequestSchema = SaveableChannelSchema.partial({
  startTime: true,
});

export const NewChannelSaveRequestSchema = z.object({
  type: z.literal('new'),
  channel: SaveableChannelSchema,
});

export const CopyChannelSaveRequestSchema = z.object({
  type: z.literal('copy'),
  channelId: z.string().uuid(),
});

export const CreateChannelRequestSchema = z.discriminatedUnion('type', [
  NewChannelSaveRequestSchema,
  CopyChannelSaveRequestSchema,
]);
