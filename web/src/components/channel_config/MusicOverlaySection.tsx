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
import { Alert, Box, MenuItem, Select, Switch } from '@mui/material';
import { useStore } from '@tanstack/react-form';
import type { MusicOverlay, Resolution } from '@tunarr/types';
import type { ReactNode } from 'react';
import type { ChannelFormApi, ChannelFormTab } from './channelForm.ts';
import { DecimalField } from './DecimalField.tsx';
import { MusicOverlayPreview } from './MusicOverlayPreview.tsx';

const positionOptions: readonly {
  value: MusicOverlay['position'];
  label: MessageDescriptor;
}[] = [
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

type NumberKey =
  | 'horizontalMargin'
  | 'verticalMargin'
  | 'startDelaySeconds'
  | 'durationSeconds'
  | 'endOffsetSeconds';

const timingOptions: readonly {
  value: MusicOverlay['timing'];
  label: MessageDescriptor;
}[] = [
  { value: 'duration', label: msg`For a fixed time` },
  { value: 'until_end', label: msg`Until before the end` },
];

type NumberField = { key: NumberKey; label: ReactNode };

const placementFields: readonly NumberField[] = [
  { key: 'horizontalMargin', label: <Trans>Horizontal Margin %</Trans> },
  { key: 'verticalMargin', label: <Trans>Vertical Margin %</Trans> },
  { key: 'startDelaySeconds', label: <Trans>Start Delay (seconds)</Trans> },
];

const timingFields: Record<MusicOverlay['timing'], NumberField> = {
  duration: {
    key: 'durationSeconds',
    label: <Trans>Time on Screen (seconds)</Trans>,
  },
  until_end: {
    key: 'endOffsetSeconds',
    label: <Trans>Until N Seconds Before End</Trans>,
  },
};

export type MusicOverlaySectionProps = {
  form: ChannelFormApi;
  status: FormStatus<ChannelFormTab>;
  isNew: boolean;
  isDirectMode: boolean;
  routesThroughEtvNext: boolean;
  overlaysDisabled: boolean;
  resolution: Resolution;
};

export const MusicOverlaySection = ({
  form,
  status,
  isNew,
  isDirectMode,
  routesThroughEtvNext,
  overlaysDisabled,
  resolution,
}: MusicOverlaySectionProps) => {
  const { t } = useLingui();
  const { dense } = useThemeTokens();
  const overlay = useStore(form.store, (s) => s.values.musicOverlay);
  const enabled = !!overlay?.enabled;
  const timing = useStore(
    form.store,
    (s) => s.values.musicOverlay?.timing ?? 'duration',
  );
  const unavailable = isDirectMode || routesThroughEtvNext;

  const renderNumberField = ({ key, label }: NumberField) => (
    <form.Field key={key} name={`musicOverlay.${key}`}>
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

          <Box
            sx={{
              px: `${dense ? 14 : 20}px`,
              py: `${dense ? 12 : 16}px`,
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <MusicOverlayPreview overlay={overlay} resolution={resolution} />
          </Box>

          <form.Field name="musicOverlay.position">
            {(field) => (
              <FieldRow
                indent
                label={<Trans>Position</Trans>}
                changed={!isNew && status.isChanged('musicOverlay.position')}
                labelFor={false}
              >
                {(ids) => (
                  <Select<MusicOverlay['position']>
                    labelId={ids.labelId}
                    fullWidth
                    value={field.state.value}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value as MusicOverlay['position'],
                      )
                    }
                  >
                    {positionOptions.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {t(opt.label)}
                      </MenuItem>
                    ))}
                  </Select>
                )}
              </FieldRow>
            )}
          </form.Field>

          {placementFields.map(renderNumberField)}

          <form.Field name="musicOverlay.timing">
            {(field) => (
              <FieldRow
                indent
                label={<Trans>Stays on Screen</Trans>}
                changed={!isNew && status.isChanged('musicOverlay.timing')}
                labelFor={false}
              >
                {(ids) => (
                  <Select<MusicOverlay['timing']>
                    labelId={ids.labelId}
                    fullWidth
                    value={field.state.value ?? 'duration'}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value as MusicOverlay['timing'],
                      )
                    }
                  >
                    {timingOptions.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {t(opt.label)}
                      </MenuItem>
                    ))}
                  </Select>
                )}
              </FieldRow>
            )}
          </form.Field>

          {renderNumberField(timingFields[timing])}

          {timing === 'duration' && (
            <form.Field name="musicOverlay.repeatBeforeEnd">
              {(field) => (
                <FieldRow
                  indent
                  label={<Trans>Show Again Before the End</Trans>}
                  changed={
                    !isNew && status.isChanged('musicOverlay.repeatBeforeEnd')
                  }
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
          )}
        </>
      )}
    </FormSection>
  );
};
