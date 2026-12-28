import { Plural, Trans, useLingui } from '@lingui/react/macro';
import { ExpandMore } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { useState } from 'react';
import {
  getChannelPaddingOptions,
  setChannelPaddingMutation,
} from '../../generated/@tanstack/react-query.gen.ts';
import { getApiErrorMessage } from '../../helpers/apiError.ts';
import { padOptions } from '../../helpers/slotSchedulerUtil.ts';

/** The pad of each channel, which decides how much room commercials get. */
export function ChannelPaddingPanel() {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState<Record<string, number>>({});
  const channels = useQuery({
    ...getChannelPaddingOptions(),
    enabled: open,
  });
  const mutation = useMutation({
    ...setChannelPaddingMutation(),
    onSuccess: ({ channels: changed, failedChannels }) => {
      snackbar.enqueueSnackbar({
        message: (
          <Plural
            value={changed}
            one="Padding set on # channel."
            other="Padding set on # channels."
          />
        ),
        variant: 'success',
      });
      for (const { name, error } of failedChannels) {
        snackbar.enqueueSnackbar({
          message: t`Could not set the padding of ${name}: ${error}`,
          variant: 'error',
          persist: true,
        });
      }
      setEdited({});
      // Rebuilt schedules change the programming and guide of the channels.
      queryClient.invalidateQueries().catch(console.error);
    },
    onError: (error) => {
      const reason = getApiErrorMessage(error);
      snackbar.enqueueSnackbar({
        message: t`Could not set the padding: ${reason}`,
        variant: 'error',
      });
    },
  });

  const changes = (channels.data ?? []).flatMap(({ channelId, padMs }) => {
    const next = edited[channelId];
    return next !== undefined && next !== padMs
      ? [{ channelId, padMs: next }]
      : [];
  });

  return (
    <Accordion
      expanded={open}
      onChange={(_, expanded) => setOpen(expanded)}
      sx={{ mb: 2 }}
    >
      <AccordionSummary expandIcon={<ExpandMore />}>
        <Trans>Channel padding</Trans>
      </AccordionSummary>
      <AccordionDetails>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          <Trans>
            Programs start only at these times, and commercials fill the flex
            left before them. Saving rebuilds the schedule, so what is planned
            moves.
          </Trans>
        </Typography>
        {channels.isError && (
          <Alert severity="error">
            <Trans>Failed to load channels.</Trans>
          </Alert>
        )}
        <Stack sx={{ gap: 1 }}>
          {channels.data?.map(({ channelId, number, name, padMs }) => {
            const value = edited[channelId] ?? padMs;
            // A pad set elsewhere may not be among the usual ones.
            const custom =
              value !== null && !padOptions.some((o) => o.value === value);
            const minutes = custom ? value / 60_000 : 0;
            return (
              <Stack
                key={channelId}
                direction="row"
                sx={{ alignItems: 'center', gap: 2 }}
              >
                <Box sx={{ flex: 1 }}>
                  {number}. {name}
                </Box>
                {value === null ? (
                  <Typography variant="body2" color="text.secondary">
                    <Trans>No time or random slots</Trans>
                  </Typography>
                ) : (
                  <TextField
                    select
                    size="small"
                    value={value}
                    onChange={(event) =>
                      setEdited((current) => ({
                        ...current,
                        [channelId]: Number(event.target.value),
                      }))
                    }
                    slotProps={{
                      htmlInput: { 'aria-label': t`Padding of ${name}` },
                    }}
                    sx={{ width: 280 }}
                  >
                    {padOptions.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {t(option.description)}
                      </MenuItem>
                    ))}
                    {custom && (
                      <MenuItem value={value}>
                        <Trans>Every {minutes} minutes</Trans>
                      </MenuItem>
                    )}
                  </TextField>
                )}
              </Stack>
            );
          })}
        </Stack>
        <Button
          variant="contained"
          sx={{ mt: 2 }}
          disabled={changes.length === 0 || mutation.isPending}
          onClick={() => mutation.mutate({ body: { changes } })}
        >
          <Trans>Save padding</Trans>
        </Button>
      </AccordionDetails>
    </Accordion>
  );
}
