# Filler validity windows

> **Status (12/29/2026):** windows committed; priority for dated fillers implemented, not committed. Web build, typecheck and lint pass; tests written, not run; not tried on a real server.

## Goal

A filler whose file name carries a date window is only aired inside it.

## Decisions

- **Window in the file name:** `Name [from 2027-01-01 00.00] [until 2027-01-02 15.00].mp4`. Both tags are optional, times are in the server's time zone. No migration.
- **Checked at air time**, against the start of the filler, not when the schedule is built. Lineups repeat, so a build-time check goes stale.
- **Replacement is deterministic** (seeded by the item's start time), so a viewer tuning in mid-item gets the same clip. It comes from the same list, is the longest that fits, and ignores cooldowns.
- **A shorter replacement does not loop.** The rest of the slot goes to flex, then the channel fallback.

## Tasks

1. Parse the window from a program's path (pure function).
2. Flex: drop filler outside its window before picking.
3. Head, pre, post, tail: replace an expired lineup item, else flex.
4. Simulator endpoint: channel, start time and span in, timeline out. Same code as playback, no play history written, cooldowns tracked in memory.
5. Page under System: timeline that builds up with a simulated clock (play, pause, speed). Each row shows time, title, window and why it was chosen (scheduled, replaced, flex, fallback).
6. Unit tests, filler docs, e2e route, regenerated API client.

## Limits

- Flex picks are random, so a simulation is one plausible run, not a forecast.
- Only local files have a readable path to carry the tags.

## Priority

A dated filler inside its window, off both cooldowns, goes ahead of undated ones (least recently played first): in place of an undated head, pre, post or tail filler of the same list, and as the first and last pick of a flex break, where the last place is reserved.
