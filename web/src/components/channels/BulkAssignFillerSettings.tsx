import { Trans, useLingui } from '@lingui/react/macro';
import { Slider, TextField, Typography } from '@mui/material';

export type FillerSettings = {
  weight: number;
  cooldownSeconds: number;
};

type Props = {
  value: FillerSettings;
  onChange: (change: Partial<FillerSettings>) => void;
};

/** Weight and cooldown of one assignment, or of several at once. */
export function BulkAssignFillerSettings({ value, onChange }: Props) {
  const { t } = useLingui();

  return (
    <>
      <Typography variant="caption" color="text.secondary">
        <Trans>Relative weight</Trans>
      </Typography>
      <Slider
        value={value.weight}
        onChange={(_, weight) => onChange({ weight })}
        min={1}
        max={100}
        valueLabelDisplay="auto"
        size="small"
      />
      <TextField
        label={t`Cooldown (s)`}
        type="number"
        size="small"
        fullWidth
        value={value.cooldownSeconds}
        onChange={(e) =>
          onChange({
            cooldownSeconds: Math.max(0, parseInt(e.target.value, 10) || 0),
          })
        }
        slotProps={{
          htmlInput: { min: 0 },
        }}
        sx={{ mt: 1 }}
      />
    </>
  );
}
