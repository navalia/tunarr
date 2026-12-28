import { useLingui } from '@lingui/react/macro';
import type { FillerList } from '@tunarr/types';
import { SectionTabs } from '../ui/patterns/Form/SectionTabs.tsx';
import { FillerKinds, fillerKindOf, type FillerKind } from './fillerKinds.ts';

type Props = {
  fillers: readonly FillerList[];
  value: FillerKind;
  onChange: (kind: FillerKind) => void;
  idPrefix: string;
};

/** One tab per kind of filler list, each with how many lists it holds. */
export const FillerKindTabs = ({
  fillers,
  value,
  onChange,
  idPrefix,
}: Props) => {
  const { t } = useLingui();
  const labels: Record<FillerKind, string> = {
    commercials: t`Commercials`,
    idents: t`Idents`,
    trailers: t`Trailers`,
    manual: t`Manual`,
  };

  return (
    <SectionTabs
      idPrefix={idPrefix}
      value={value}
      onChange={onChange}
      aria-label={t`Kind of filler`}
      tabs={FillerKinds.map((kind) => ({
        id: kind,
        label: `${labels[kind]} (${fillers.filter((filler) => fillerKindOf(filler) === kind).length})`,
      }))}
    />
  );
};
