import { FillerWindowChip } from '@/components/fillers/FillerWindowChip.tsx';
import { Segmented } from '@/components/ui/Segmented.tsx';
import { DataTable } from '@/components/ui/table/DataTable.tsx';
import {
  createAppColumnHelper,
  useTunarrTable,
} from '@/components/ui/table/tunarrTable.ts';
import { getChannelFillerSimulationOptions } from '@/generated/@tanstack/react-query.gen.ts';
import { useChannelsSuspense } from '@/hooks/useChannels.ts';
import { useDownload } from '@/hooks/useDownload.ts';
import { Trans, useLingui } from '@lingui/react/macro';
import { Download, Pause, PlayArrow, Replay } from '@mui/icons-material';
import { stripFillerWindowTags } from '@tunarr/shared/util';
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers';
import { useQuery } from '@tanstack/react-query';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { sortBy } from 'lodash-es';
import { useMemo, useState } from 'react';
import { useInterval } from 'usehooks-ts';
import {
  formatSimulationLog,
  revealedEntries,
  type SimulationEntry,
} from './fillerSimulation.ts';

const columnHelper = createAppColumnHelper<SimulationEntry>();
const TickMs = 200;
const Speeds = ['60', '600', '3600'] as const;
type Speed = (typeof Speeds)[number];

type Run = { channelId: string; from: number; hours: number };

export const FillerSimulatorPage = () => {
  const { t } = useLingui();
  const { data: channels } = useChannelsSuspense();
  const [channelId, setChannelId] = useState('');
  const [start, setStart] = useState<Dayjs | null>(() => dayjs());
  const [hours, setHours] = useState(3);
  const [run, setRun] = useState<Run>();
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>('600');
  const download = useDownload();

  const simulation = useQuery({
    ...getChannelFillerSimulationOptions({
      path: { id: run?.channelId ?? '' },
      query: { from: run?.from ?? 0, hours: run?.hours ?? 1 },
    }),
    enabled: run !== undefined,
    staleTime: 0,
  });

  const end = run ? run.from + run.hours * 60 * 60 * 1000 : 0;

  useInterval(
    () => {
      const next = Math.min(end, clock + TickMs * Number(speed));
      setClock(next);
      if (next >= end) {
        setPlaying(false);
      }
    },
    playing && simulation.data ? TickMs : null,
  );

  const simulate = () => {
    if (!channelId || !start?.isValid()) {
      return;
    }
    const next = { channelId, from: start.valueOf(), hours };
    setRun(next);
    setClock(next.from);
    setPlaying(true);
    // The same request again must pick up files changed since the last run.
    if (
      run?.channelId === next.channelId &&
      run.from === next.from &&
      run.hours === next.hours
    ) {
      simulation.refetch().catch(console.error);
    }
  };

  const { revealed, onAirIndex } = revealedEntries(
    simulation.data ?? [],
    clock,
  );

  const exportLog = () => {
    if (!run) {
      return;
    }
    const channel = channels.find((c) => c.id === run.channelId);
    download(
      formatSimulationLog(
        {
          channel: channel ? `${channel.number} - ${channel.name}` : '',
          from: run.from,
          hours: run.hours,
          clockMs: clock,
        },
        revealed,
      ),
      `filler-simulation-${channel?.number ?? 'channel'}-${dayjs(run.from).format('YYYYMMDD-HHmm')}.md`,
      'text/markdown',
    );
  };

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        <Trans>
          Plays a channel's timeline without streaming it, to check which
          fillers air and when. Nothing is written to the play history. Flex
          picks are random, so each run is one possible outcome.
        </Trans>
      </Typography>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <TextField
          select
          label={t`Channel`}
          value={channelId}
          onChange={(e) => setChannelId(e.target.value)}
          sx={{ minWidth: 240 }}
        >
          {sortBy(channels, 'number').map((channel) => (
            <MenuItem key={channel.id} value={channel.id}>
              {channel.number} - {channel.name}
            </MenuItem>
          ))}
        </TextField>
        <DateTimePicker label={t`Start`} value={start} onChange={setStart} />
        <TextField
          type="number"
          label={t`Hours`}
          value={hours}
          onChange={(e) =>
            setHours(Math.min(24, Math.max(1, Number(e.target.value) || 1)))
          }
          slotProps={{ htmlInput: { min: 1, max: 24 } }}
          sx={{ width: 100 }}
        />
        <Button variant="contained" onClick={simulate} disabled={!channelId}>
          <Trans>Simulate</Trans>
        </Button>
      </Stack>

      {simulation.isFetching && <LinearProgress />}
      {simulation.isError && (
        <Alert severity="error">
          <Trans>Could not simulate this channel. Check the server logs.</Trans>
        </Alert>
      )}

      {run && simulation.data && (
        <>
          <Stack
            direction="row"
            spacing={2}
            alignItems="center"
            flexWrap="wrap"
          >
            <Typography
              variant="h5"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {dayjs(clock).format('ddd D MMM, HH:mm:ss')}
            </Typography>
            <Button
              startIcon={playing ? <Pause /> : <PlayArrow />}
              onClick={() => setPlaying(!playing)}
              disabled={clock >= end}
            >
              {playing ? <Trans>Pause</Trans> : <Trans>Play</Trans>}
            </Button>
            <Button
              startIcon={<Replay />}
              onClick={() => {
                setClock(run.from);
                setPlaying(true);
              }}
            >
              <Trans>Restart</Trans>
            </Button>
            <Button startIcon={<Download />} onClick={exportLog}>
              <Trans>Export Log</Trans>
            </Button>
            <Segmented
              aria-label={t`Speed`}
              value={speed}
              onChange={setSpeed}
              options={Speeds.map((value) => ({ value, label: `${value}×` }))}
            />
          </Stack>
          <LinearProgress
            variant="determinate"
            value={((clock - run.from) / (end - run.from)) * 100}
          />
          <SimulationTable
            entries={revealed}
            onAirStartMs={
              onAirIndex === undefined
                ? undefined
                : revealed[onAirIndex]?.startMs
            }
          />
        </>
      )}
    </Stack>
  );
};

type SimulationTableProps = {
  entries: SimulationEntry[];
  onAirStartMs?: number;
};

const SimulationTable = ({ entries, onAirStartMs }: SimulationTableProps) => {
  const { t } = useLingui();
  // Newest first, so what is on air stays in sight
  const newestFirst = useMemo(() => [...entries].reverse(), [entries]);

  const columns = useMemo(() => {
    const reasons: Record<SimulationEntry['kind'], string> = {
      program: t`Program`,
      scheduled: t`Scheduled filler`,
      replaced: t`Replaced filler`,
      priority: t`Priority filler`,
      flex: t`Flex filler`,
      post: t`Post-roll`,
      tail: t`Tail`,
      head: t`Head`,
      pre: t`Pre-roll`,
      fallback: t`Fallback`,
      offline: t`Offline`,
      error: t`Error`,
    };
    return columnHelper.columns([
      columnHelper.accessor('startMs', {
        header: t`Time`,
        cell: ({ row }) => dayjs(row.original.startMs).format('HH:mm:ss'),
      }),
      columnHelper.accessor('durationMs', {
        header: t`Length`,
        cell: ({ row }) =>
          dayjs.duration(row.original.durationMs).format('H:mm:ss'),
      }),
      columnHelper.accessor('title', {
        header: t`Title`,
        cell: ({ row: { original: entry } }) => (
          <>
            {entry.title ? stripFillerWindowTags(entry.title) : '—'}
            {entry.fillerListName && (
              <Box sx={{ typography: 'caption' }}>{entry.fillerListName}</Box>
            )}
            {entry.expiredTitle && (
              <Box sx={{ typography: 'caption', color: 'warning.main' }}>
                <Trans>
                  Outside its window:{' '}
                  {stripFillerWindowTags(entry.expiredTitle)}
                </Trans>
              </Box>
            )}
          </>
        ),
      }),
      columnHelper.accessor('validUntil', {
        header: t`Valid`,
        cell: ({ row: { original: entry } }) =>
          (entry.validFrom !== undefined || entry.validUntil !== undefined) && (
            <FillerWindowChip
              from={entry.validFrom}
              until={entry.validUntil}
              atMs={entry.startMs}
            />
          ),
      }),
      columnHelper.accessor('kind', {
        header: t`Why`,
        cell: ({ row }) => reasons[row.original.kind],
      }),
    ]);
  }, [t]);

  const table = useTunarrTable({
    columns,
    data: newestFirst,
    enableSorting: false,
    enableColumnFilters: false,
    enableGlobalFilter: false,
    initialState: { pagination: { pageIndex: 0, pageSize: 100 } },
  });

  return (
    <DataTable
      table={table}
      aria-label={t`Simulated timeline`}
      getRowProps={(row) => ({
        selected: row.original.startMs === onAirStartMs,
      })}
    />
  );
};
