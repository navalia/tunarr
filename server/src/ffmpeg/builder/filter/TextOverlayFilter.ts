import type { Duration } from 'dayjs/plugin/duration.js';
import type { FrameState } from '../state/FrameState.ts';
import { FrameDataLocation } from '../types.ts';
import { FilterOption } from './FilterOption.ts';
import { escapeFilterPath } from './filterPath.ts';

/**
 * Burns a script timed in program time. After an input seek the frames are
 * timed from zero, so they are shifted to program time around the burn.
 */
export class TextOverlayFilter extends FilterOption {
  constructor(
    private scriptPath: string,
    private seek: Duration | null,
  ) {
    super();
  }

  get filter(): string {
    const burn = `subtitles=${escapeFilterPath(this.scriptPath)}`;
    const seconds = this.seek ? this.seek.asMilliseconds() / 1000 : 0;
    return seconds > 0
      ? `setpts=PTS+${seconds}/TB,${burn},setpts=PTS-${seconds}/TB`
      : burn;
  }

  nextState(currentState: FrameState): FrameState {
    return currentState.updateFrameLocation(FrameDataLocation.Software);
  }
}
