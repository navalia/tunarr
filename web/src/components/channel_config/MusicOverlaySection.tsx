import {
  FieldRow,
  FormSection,
  type FormStatus,
  firstError,
} from '@/components/ui/patterns/Form';
import { useThemeTokens } from '@/hooks/useTunarrTheme.ts';
import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import {
  Alert,
  Box,
  Button,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useStore } from '@tanstack/react-form';
import type { MusicOverlay, Resolution } from '@tunarr/types';
import { MusicOverlayFonts } from '@tunarr/types/schemas';
import type { ReactNode } from 'react';
import { MusicOverlayPresets } from '../../helpers/musicOverlay.ts';
import type { ChannelFormApi, ChannelFormTab } from './channelForm.ts';
import { DecimalField } from './DecimalField.tsx';
import { MusicOverlayPreview } from './MusicOverlayPreview.tsx';

type Option<T> = { value: T; label: MessageDescriptor | string };

const positionOptions: readonly Option<MusicOverlay['position']>[] = [
  { value: 'bottom-left', label: msg`Bottom Left` },
  { value: 'bottom-center', label: msg`Bottom Center` },
  { value: 'bottom-right', label: msg`Bottom Right` },
  { value: 'middle-left', label: msg`Middle Left` },
  { value: 'middle-center', label: msg`Center` },
  { value: 'middle-right', label: msg`Middle Right` },
  { value: 'top-left', label: msg`Top Left` },
  { value: 'top-center', label: msg`Top Center` },
  { value: 'top-right', label: msg`Top Right` },
];

const timingOptions: readonly Option<MusicOverlay['timing']>[] = [
  { value: 'duration', label: msg`For a fixed time` },
  { value: 'until_end', label: msg`Until before the end` },
];

const fontOptions: readonly Option<MusicOverlay['font']>[] =
  MusicOverlayFonts.map((font) => ({ value: font, label: font }));

const orderOptions: readonly Option<MusicOverlay['order']>[] = [
  { value: 'artist_first', label: msg`Artist, then title` },
  { value: 'title_first', label: msg`Title, then artist` },
];

const backdropOptions: readonly Option<MusicOverlay['backdrop']>[] = [
  { value: 'outline', label: msg`Outline and shadow` },
  { value: 'box', label: msg`Box behind the text` },
  { value: 'none', label: msg`None` },
];

const entranceOptions: readonly Option<MusicOverlay['entrance']>[] = [
  { value: 'auto', label: msg`Nearest side` },
  { value: 'left', label: msg`From the left` },
  { value: 'right', label: msg`From the right` },
  { value: 'top', label: msg`From the top` },
  { value: 'bottom', label: msg`From the bottom` },
  { value: 'fade', label: msg`Fade only` },
];

type SelectKey =
  | 'position'
  | 'timing'
  | 'font'
  | 'order'
  | 'backdrop'
  | 'entrance';

type ColorKey = 'artistColor' | 'titleColor' | 'backdropColor';

type NumberKey =
  | 'horizontalMargin'
  | 'verticalMargin'
  | 'startDelaySeconds'
  | 'durationSeconds'
  | 'endOffsetSeconds'
  | 'sizePercent'
  | 'backdropOpacity'
  | 'slideDistancePercent'
  | 'slideSeconds'
  | 'fadeSeconds'
  | 'artistOpacity'
  | 'titleOpacity'
  | 'secondLineScalePercent'
  | 'lineDelaySeconds';

type SwitchKey = 'repeatBeforeEnd' | 'uppercase' | 'secondLineBold';

export type MusicOverlaySectionProps = {
  form: ChannelFormApi;
  status: FormStatus<ChannelFormTab>;
  isNew: boolean;
  isDirectMode: boolean;
  routesThroughEtvNext: boolean;
  overlaysDisabled: boolean;
  resolution: Resolution;
  // Shown in the preview, so the labels can be placed around it.
  watermarkImage: ReactNode;
};

export const MusicOverlaySection = ({
  form,
  status,
  isNew,
  isDirectMode,
  routesThroughEtvNext,
  overlaysDisabled,
  resolution,
  watermarkImage,
}: MusicOverlaySectionProps) => {
  const { t } = useLingui();
  const { dense } = useThemeTokens();
  const overlay = useStore(form.store, (s) => s.values.musicOverlay);
  const enabled = !!overlay?.enabled;
  const unavailable = isDirectMode || routesThroughEtvNext;

  const renderSelect = <K extends SelectKey>(
    key: K,
    label: ReactNode,
    options: readonly Option<MusicOverlay[K]>[],
  ) => (
    <form.Field name={`musicOverlay.${key}`}>
      {(field) => (
        <FieldRow
          indent
          label={label}
          changed={!isNew && status.isChanged(`musicOverlay.${key}`)}
          labelFor={false}
        >
          {(ids) => (
            <Select<string>
              labelId={ids.labelId}
              fullWidth
              value={String(field.state.value ?? '')}
              onChange={(e) => {
                const option = options.find((o) => o.value === e.target.value);
                if (option) {
                  // A field name generic in K has no usable value type.
                  form.setFieldValue('musicOverlay', (current) =>
                    current ? { ...current, [key]: option.value } : current,
                  );
                }
              }}
            >
              {options.map((opt) => (
                <MenuItem key={String(opt.value)} value={String(opt.value)}>
                  {typeof opt.label === 'string' ? opt.label : t(opt.label)}
                </MenuItem>
              ))}
            </Select>
          )}
        </FieldRow>
      )}
    </form.Field>
  );

  const renderNumber = (key: NumberKey, label: ReactNode) => (
    <form.Field name={`musicOverlay.${key}`}>
      {(field) => {
        const error = firstError(field.state.meta.errors);
        return (
          <FieldRow
            indent
            label={label}
            changed={!isNew && status.isChanged(`musicOverlay.${key}`)}
            error={error}
          >
            {(ids) => (
              <DecimalField
                id={ids.controlId}
                value={field.state.value ?? NaN}
                onChange={field.handleChange}
                onBlur={field.handleBlur}
                invalid={!!error}
                describedBy={error ? ids.errorId : undefined}
              />
            )}
          </FieldRow>
        );
      }}
    </form.Field>
  );

  const renderColor = (key: ColorKey, label: ReactNode) => (
    <form.Field name={`musicOverlay.${key}`}>
      {(field) => (
        <FieldRow
          indent
          label={label}
          changed={!isNew && status.isChanged(`musicOverlay.${key}`)}
        >
          {(ids) => (
            <TextField
              id={ids.controlId}
              type="color"
              sx={{ width: 96 }}
              value={field.state.value ?? '#000000'}
              onChange={(e) => field.handleChange(e.target.value)}
            />
          )}
        </FieldRow>
      )}
    </form.Field>
  );

  const renderSwitch = (key: SwitchKey, label: ReactNode) => (
    <form.Field name={`musicOverlay.${key}`}>
      {(field) => (
        <FieldRow
          indent
          label={label}
          changed={!isNew && status.isChanged(`musicOverlay.${key}`)}
          width="inline"
        >
          {(ids) => (
            <Switch
              id={ids.controlId}
              checked={!!field.state.value}
              onChange={(e) => field.handleChange(e.target.checked)}
            />
          )}
        </FieldRow>
      )}
    </form.Field>
  );

  const applyPreset = (name: keyof typeof MusicOverlayPresets) =>
    form.setFieldValue('musicOverlay', (current) => ({
      ...MusicOverlayPresets[name],
      enabled: !!current?.enabled,
    }));

  const renderHeading = (title: ReactNode) => (
    <Typography
      variant="subtitle2"
      sx={{ px: `${dense ? 14 : 20}px`, pt: 2, pb: 0.5 }}
    >
      {title}
    </Typography>
  );
  return (
    <FormSection title={<Trans>Music Video Overlay</Trans>}>
      <form.Field name="musicOverlay.enabled">
        {(field) => (
          <FieldRow
            label={<Trans>Show Title and Artist</Trans>}
            help={
              unavailable ? (
                <Trans>
                  Unavailable in HLS Direct modes and with the ErsatzTV next
                  backend.
                </Trans>
              ) : (
                <Trans>
                  Slides the artist and title over music videos, then hides
                  them.
                </Trans>
              )
            }
            changed={!isNew && status.isChanged('musicOverlay.enabled')}
            width="inline"
          >
            {(ids) => (
              <Switch
                id={ids.controlId}
                checked={!!field.state.value}
                disabled={unavailable}
                onChange={(e) => field.handleChange(e.target.checked)}
                slotProps={{ input: { 'aria-describedby': ids.helpId } }}
              />
            )}
          </FieldRow>
        )}
      </form.Field>

      {overlay && enabled && !unavailable && (
        <>
          {overlaysDisabled && (
            <Box sx={{ px: `${dense ? 14 : 20}px`, py: 1.5 }}>
              <Alert severity="warning">
                <Trans>
                  "Disable Watermarks" in this channel's transcode config also
                  hides this overlay.
                </Trans>
              </Alert>
            </Box>
          )}

          {/* The preview stays in view while the settings scroll beside it,
              or below it when there is no room for two columns. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap' }}>
            <Box
              sx={{
                flex: '1 1 340px',
                minWidth: 0,
                px: `${dense ? 14 : 20}px`,
                py: `${dense ? 12 : 16}px`,
              }}
            >
              <MusicOverlayPreview overlay={overlay} resolution={resolution}>
                {watermarkImage}
              </MusicOverlayPreview>
            </Box>
            <Box
              role="group"
              aria-label={t`Overlay settings`}
              sx={{
                flex: '1 1 380px',
                minWidth: 0,
                maxHeight: 'min(560px, 60vh)',
                overflowY: 'auto',
                borderLeft: 1,
                borderColor: 'divider',
                '& > :last-child': { borderBottom: 0 },
              }}
            >
              <FieldRow indent label={<Trans>Style Preset</Trans>} width="auto">
                <Stack direction="row" spacing={1}>
                  <Button
                    variant="outlined"
                    onClick={() => applyPreset('classic')}
                  >
                    <Trans>Classic</Trans>
                  </Button>
                  <Button variant="outlined" onClick={() => applyPreset('mtv')}>
                    MTV
                  </Button>
                </Stack>
              </FieldRow>
              {renderSelect(
                'position',
                <Trans>Position</Trans>,
                positionOptions,
              )}
              {renderNumber(
                'horizontalMargin',
                <Trans>Horizontal Margin %</Trans>,
              )}
              {renderNumber('verticalMargin', <Trans>Vertical Margin %</Trans>)}

              {renderHeading(<Trans>Timing</Trans>)}
              {renderNumber(
                'startDelaySeconds',
                <Trans>Start Delay (seconds)</Trans>,
              )}
              {renderSelect(
                'timing',
                <Trans>Stays on Screen</Trans>,
                timingOptions,
              )}
              {overlay.timing === 'until_end' ? (
                renderNumber(
                  'endOffsetSeconds',
                  <Trans>Until N Seconds Before End</Trans>,
                )
              ) : (
                <>
                  {renderNumber(
                    'durationSeconds',
                    <Trans>Time on Screen (seconds)</Trans>,
                  )}
                  {renderSwitch(
                    'repeatBeforeEnd',
                    <Trans>Show Again Before the End</Trans>,
                  )}
                </>
              )}

              {renderHeading(<Trans>Text</Trans>)}
              {renderSelect('font', <Trans>Font</Trans>, fontOptions)}
              {renderNumber('sizePercent', <Trans>Text Size %</Trans>)}
              {renderSwitch('uppercase', <Trans>Upper Case</Trans>)}
              {renderNumber(
                'secondLineScalePercent',
                <Trans>Second Line Size %</Trans>,
              )}
              {renderSwitch('secondLineBold', <Trans>Second Line Bold</Trans>)}
              {renderSelect('order', <Trans>Line Order</Trans>, orderOptions)}
              {renderColor('artistColor', <Trans>Artist Color</Trans>)}
              {renderColor('titleColor', <Trans>Title Color</Trans>)}
              {renderNumber('artistOpacity', <Trans>Artist Opacity %</Trans>)}
              {renderNumber('titleOpacity', <Trans>Title Opacity %</Trans>)}
              {renderSelect(
                'backdrop',
                <Trans>Backdrop</Trans>,
                backdropOptions,
              )}
              {overlay.backdrop !== 'none' &&
                renderColor('backdropColor', <Trans>Backdrop Color</Trans>)}
              {overlay.backdrop === 'box' &&
                renderNumber('backdropOpacity', <Trans>Box Opacity %</Trans>)}

              {renderHeading(<Trans>Animation</Trans>)}
              {renderSelect(
                'entrance',
                <Trans>Entrance</Trans>,
                entranceOptions,
              )}
              {overlay.entrance !== 'fade' && (
                <>
                  {renderNumber(
                    'slideDistancePercent',
                    <Trans>Slide Distance %</Trans>,
                  )}
                  {renderNumber(
                    'slideSeconds',
                    <Trans>Slide Duration (seconds)</Trans>,
                  )}
                </>
              )}
              {renderNumber(
                'fadeSeconds',
                <Trans>Fade Duration (seconds)</Trans>,
              )}
              {renderNumber(
                'lineDelaySeconds',
                <Trans>Second Line Delay (seconds)</Trans>,
              )}
            </Box>
          </Box>
        </>
      )}
    </FormSection>
  );
};
