# Slot fillers picked at playback

> **Status (12/30/2026):** implemented, not yet tried on a real install. The lineup stores the list ids of each place, not a slot reference: saving slot settings rebuilds the schedule anyway.

Head, pre-roll, post-roll and tail stay configured on the slots. The schedule no
longer writes a video for them: it reserves their time inside the break, and
playback picks the clips. Programs and start times are fixed when the schedule is
built. Renamed, expired and new files then need no regeneration.

## A break

```
PROGRAM A | post | tail | channel filler ... | head | pre | PROGRAM B
```

- Head and tail open and close a slot, so they appear only in the break between
  two slots. Pre-roll and post-roll surround each program.
- The lineup holds one flex item per place, naming its position and lists.
  Consecutive flex makes one break.
- `post` and `tail` start with the break. `head` and `pre` end exactly on the
  next program. Channel filler plays in between.
- Each position takes, among the clips of its lists that fit, a dated one first,
  then the least recently played. Tuning in again gives the same clips.
- When not all positions fit: pre, post, head, tail.

## Reserved time

- Each position has a minimum on the slot. Unset, it is the longest clip in its
  lists when the schedule is built.
- A break is never stretched. A clip that does not fit is not aired there, and
  the filler list shows which channels and positions are too short for it.
- To make room: trim the clip in Fillarr, or raise the minimum and rebuild.

## Decisions

- The filler order of a slot (shuffle, uniform, weighting) no longer applies to
  these positions.
- Existing channels are converted in place: each written filler becomes a
  reserved place of the same length, and a run of flex counts as one break.
- This replaces the substitution of expired and undated slot fillers.
- Mid-roll and fallback stay as they are. Mid-roll can follow later.
- Stretching breaks automatically is left out until the case shows up.

## Tasks

- [x] Break items in the lineup, emitted by the slot schedulers
- [x] Playback places the clips
- [x] Minimum per position in the slot editor
- [x] Conversion of existing lineups
- [x] Channel programming and simulator show the positions
- [x] Warning for clips too long for a slot
- [x] Anything that merges flex keeps breaks apart
- [x] Unit tests, filler docs, infinite-schedules parity row
