import { useThemeTokens } from '@/hooks/useTunarrTheme.ts';
import { TextField } from '@mui/material';
import { useState } from 'react';

// Preserves partial decimal input like "1." while converting to the stored
// numeric value on every change. Re-seeds only when the stored value changes
// from outside (such as on form reset).
export const DecimalField = ({
  id,
  value,
  onChange,
  onBlur,
  invalid,
  describedBy,
  toDisplay = (v: number) => v,
  fromInput = (raw: string) => (raw.trim() === '' ? NaN : Number(raw)),
}: {
  id?: string;
  value: number;
  onChange: (next: number) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
  toDisplay?: (stored: number) => number;
  fromInput?: (raw: string) => number;
}) => {
  const { theme } = useThemeTokens();
  const [text, setText] = useState(() =>
    Number.isFinite(value) ? String(toDisplay(value)) : '',
  );
  const [syncedValue, setSyncedValue] = useState(value);
  if (!Object.is(value, syncedValue)) {
    setSyncedValue(value);
    setText(Number.isFinite(value) ? String(toDisplay(value)) : '');
  }

  return (
    <TextField
      id={id}
      fullWidth
      error={invalid}
      value={text}
      sx={{ '& input': { fontFamily: theme.typography.mono.fontFamily } }}
      slotProps={{
        htmlInput: {
          inputMode: 'decimal',
          'aria-describedby': describedBy,
          'aria-invalid': invalid,
        },
      }}
      onChange={(e) => {
        const next = fromInput(e.target.value);
        setText(e.target.value);
        setSyncedValue(next);
        onChange(next);
      }}
      onBlur={onBlur}
    />
  );
};
