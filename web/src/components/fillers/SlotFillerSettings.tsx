import { useLingui } from '@lingui/react/macro';
import { MenuItem, Stack, TextField } from '@mui/material';
import {
  SlotFillerPositionSchema,
  SlotProgrammingFillerOrder,
  type SlotFillerPosition,
} from '@tunarr/types/api';
import type { z } from 'zod';

export type SlotFillerChoice = {
  position: SlotFillerPosition;
  fillerOrder: z.infer<typeof SlotProgrammingFillerOrder>;
};

type Props = {
  value: SlotFillerChoice;
  onChange: (change: Partial<SlotFillerChoice>) => void;
};

/** Where an ident or trailer plays around a program, and how it is picked. */
export const SlotFillerSettings = ({ value, onChange }: Props) => {
  const { t } = useLingui();
  const positions: Record<SlotFillerPosition, string> = {
    head: t`Head`,
    pre: t`Pre-roll`,
    post: t`Post-roll`,
    tail: t`Tail`,
  };
  const orders: Record<SlotFillerChoice['fillerOrder'], string> = {
    shuffle_prefer_short: t`Prefer short`,
    shuffle_prefer_long: t`Prefer long`,
    uniform: t`Uniform`,
  };

  return (
    <Stack direction="row" sx={{ gap: 2, my: 1 }}>
      <TextField
        select
        fullWidth
        size="small"
        label={t`Position`}
        value={value.position}
        onChange={(event) =>
          onChange({
            position: SlotFillerPositionSchema.parse(event.target.value),
          })
        }
      >
        {SlotFillerPositionSchema.options.map((position) => (
          <MenuItem key={position} value={position}>
            {positions[position]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        fullWidth
        size="small"
        label={t`Shuffle`}
        value={value.fillerOrder}
        onChange={(event) =>
          onChange({
            fillerOrder: SlotProgrammingFillerOrder.parse(event.target.value),
          })
        }
      >
        {SlotProgrammingFillerOrder.options.map((order) => (
          <MenuItem key={order} value={order}>
            {orders[order]}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
};
