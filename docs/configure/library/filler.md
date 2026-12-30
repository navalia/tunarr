# Filler

Filler lists are collections of content that are used by [Flex](/configure/channels/flex) to pad time between episodes. One reason to use Filler is to simulate traditional television by playing advertisements between episode airings. 

There are many places to source filler videos from. [DizqueTV's Wiki](https://github.com/vexorian/dizquetv/wiki) has plenty of filler repositories listed. Many of these are YouTube playlists, so you can use tools like MeTube to rip the playlist, and then add a new library to Plex with these filler videos, which can then be used by Tunarr's Filler lists. 

To get started, open **Library > Filler Lists** and click **New**.

![The Filler Lists page](/assets/library-filler.png)

Name your filler list, then click **Add Media**.

![A new filler list with a name and no programming](/assets/library-filler-new.png)

Select the library with your filler content, then select each item you'd like to include. The picker works the same way as [adding media to a channel](/configure/channels/programming). Click **Add Selected Media** when you are done.

![Two shorts selected in the media picker](/assets/library-filler-new-addmedia.png)

Back on the filler list, review the programs and click **Save**.

![The filler list with two programs, ready to save](/assets/library-filler-save.png)

To use a filler list with your channels, edit your channel and select the [Filler](/configure/channels/flex) tab.

For how Tunarr decides which clip to play at each break, see [How Filler Is Chosen](/configure/library/filler-selection).

## Filler Types

When using slot-based scheduling tools ([Slot Editor](/configure/scheduling/random-slots), [Time Slots](/configure/scheduling/time-slots)), filler lists can be assigned to specific positions within a slot:

| Type | When it plays |
|------|--------------|
| **Head** | At the beginning of each slot |
| **Pre** | Before each program within a slot |
| **Post** | After each program within a slot |
| **Tail** | At the end of each slot |
| **Mid** | During [mid-roll breaks](/configure/scheduling/mid-roll-breaks) inserted within a program |
| **Fallback** | During flex time in the slot |

!!! note
    These filler types are only available in slot-based schedulers. When adding filler directly to a channel via the Filler tab, the filler is used to fill flex time only.

For details on mid-roll breaks, see the [Mid-Roll Breaks](/configure/scheduling/mid-roll-breaks) scheduling guide.

## Bulk Filler Assignment

Tunarr provides two ways to assign filler lists to multiple channels at once, saving time when you have many channels that share the same filler content.

Where an assigned list goes depends on its kind:

- **Commercial** and manual lists become the channel's flex filler, with a weight and a cooldown.
- **Ident** and **trailer** lists are set on every program slot of channels using Time or Random Slots. You choose the position (head, pre-roll, post-roll or tail) and the shuffle (prefer short, prefer long or uniform); idents default to pre-roll and trailers to post-roll. The schedule is rebuilt, and channels without slots are skipped.

On the **Commercials** tab, **Channel padding** sets the pad of each channel using Time or Random Slots, which is the flex commercials fill. Slots with their own pad keep it.

**Reset**, on the **Library > Fillers** page, removes the head, pre-roll, post-roll or tail fillers, the flex filler lists, or every filler from all channels. The lists themselves are kept.

### Remove a Filler List From a Channel

On the **Library > Fillers** page, click the remove icon on a channel's name and
confirm. The list is taken off the channel's flex filler and slots, and the list
itself is kept. A schedule that changes is rebuilt, so what is planned moves.

### Assign a Filler List to Multiple Channels

From the **Library > Fillers** page, click **Assign** on any filler list's card. In table view, click the **Assign to Channels** button (playlist icon) in the row actions instead. Either opens a dialog where you can:

1. Set the **relative weight** and **cooldown** for the filler list (defaults: 50 and 30 seconds)
2. Select which channels should receive the filler list (use **Select All** / **Deselect All** for quick selection)
3. Click **Apply** to add the filler list to all selected channels

This uses "add" mode. Existing filler assignments on those channels are kept, and the selected filler list is added alongside them. If a channel already has the filler list, its weight and cooldown are updated to the new values.

Weight is relative. Tunarr picks each of a channel's filler lists in proportion to its weight, compared with the channel's other lists. A list with weight 50 on a channel whose other lists total 50 plays about half the time.

### Assign Filler Lists to Selected Channels

On the **Channels** page in table view, use the row checkboxes to select one or more channels. The selection bar above the table shows an **Assign fillers** button. Clicking it opens a dialog where you can:

1. Toggle **Replace all existing fillers** to choose between:
      - **Add mode** (default): keeps existing filler assignments and adds the selected ones. Channels that already have a selected list get its new weight and cooldown.
      - **Replace mode**: removes all existing filler assignments on the selected channels and replaces them with the new selection. Tunarr asks for confirmation first.
2. Check the filler lists you want to assign
3. For each selected filler list, configure its **relative weight** (1–100) and **cooldown** (seconds)
4. Click **Apply** to save

After applying, a notification shows how many assignments were added and how many were updated.

Both dialogs apply to at most 1,000 channels at a time. With more selected, **Apply** stays disabled until you deselect enough channels.

## Filler libraries

A local media source of type **Fillers** keeps filler lists for you. Point it at
a folder laid out like this, the layout
Fillarr writes:

```
fillers/
  commercials/<Brand>/<Brand> ~ <Title>.mp4
  idents/<Channel>/...
  trailers/<Brand>/...
```

After each scan there is one filler list per brand or channel folder, named such
as `Ident · Sky Kids`. Assign it to channels like any other list. Its content
follows the folder, so it cannot be edited by hand. When a folder has no
playable file left, for example because a disk is not mounted, the list keeps
its content. Anything outside those three folders is ignored.

## Validity windows

A filler file can carry the period it may air in, in its name:

```
Endgame [from 2027-01-01 00.00] [until 2027-01-02 15.00].mp4
```

Both tags are optional. Times are in the server's time zone. Only files of local libraries carry them.

Flex never picks a filler outside its window, and neither does a slot position.

## Head, pre-roll, post-roll and tail

A slot schedule does not choose these clips. It reserves their time in the break, and the clip is picked when the break airs, so renamed, expired and new files need no new schedule. Post-roll and tail open the break, head and pre-roll end on the next program, and the channel's flex filler plays in between, leaving those lists alone.

- The time reserved is **Reserved seconds** on the slot's filler, or the longest clip of the list when the schedule is built. A slot with little time left reserves what there is.
- A break is never stretched: a clip longer than it does not air there. The filler list page warns about such clips. Trim them, or raise the reserved seconds and rebuild.
- Each position takes a clip that fits: a dated one first, then the least recently played. The slot's order setting and the cooldowns do not apply. When not all positions fit, pre-roll comes first, then post-roll, head and tail.
- Existing schedules are converted when the server starts, without moving any program.

Filler slots and mid-roll breaks still hold the clips chosen when the schedule is built. One outside its window is replaced by the longest valid one of the same list that fits.

A dated filler inside its window goes ahead of the undated ones, as long as it fits and both its own cooldown and its list's have passed. Among several, the least recently played airs.

- In a filler slot or mid-roll break, it replaces an undated filler of the same list, if it is no longer than that filler's slot.
- In a flex break, across all the channel's flex lists, it takes the first and the last place. The last one is reserved, so anything else in the break ends before it, and time nothing fills shows the channel fallback.

Wherever Tunarr lists a dated filler, its dates show in a coloured label (valid, not yet, or expired) and the tags are left out of its title.

Priority does not guarantee an airing: the channel needs a flex break or filler slot long enough during the window.

**System > Filler Simulator** plays a channel's timeline from a time you choose, without streaming it or writing play history, so you can check what would air. **Export Log** saves the events shown as a Markdown file.
