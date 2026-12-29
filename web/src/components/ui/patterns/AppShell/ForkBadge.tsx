import { useLingui } from '@lingui/react/macro';
import { Box } from '@mui/material';

/** Marks this install as the DK fork rather than an official Tunarr build. */
export const ForkBadge = () => {
  const { t } = useLingui();

  return (
    <Box
      component="span"
      title={t`Custom build, not an official Tunarr release`}
      sx={(theme) => ({
        flex: 'none',
        px: '6px',
        fontSize: 11,
        fontWeight: 700,
        lineHeight: '18px',
        borderRadius: '4px',
        color: theme.palette.tokens.accent,
        border: `1px solid ${theme.palette.tokens.accent}`,
      })}
    >
      DK
    </Box>
  );
};
