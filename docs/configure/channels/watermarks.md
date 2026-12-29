# Channel Watermarks

Channels can have watermarks to aid in recreating a classic TV experience.

![The Watermark settings on the Streaming tab](/assets/watermark_form.png)

There are many ways to customize watermarks for a channel. Here are some details on specific options:

### Fade in and out

**Fade Period** fades the watermark in and out on a cycle while a program plays. With a period of 5 minutes, the watermark shows for 5 minutes, then hides for 5 minutes, and repeats. Set it to 0 to keep the watermark on screen without fading.

**Display Watermark on Leading Edge** decides whether the watermark starts visible (enabled) or hidden (disabled). It only appears when a fade period is set.

### Time limit

**Hide Watermark After** hides the watermark for the rest of each program once this many minutes have passed. Decimals work, so 1.5 means 90 seconds. The count starts when the program starts playing on the stream. If a stream starts partway through a program, the count starts from that point. Channels on the [ErsatzTV next](../ffmpeg/ersatztv-next.md#watermarks) backend always count from the program's start. It overrides the fade settings but works alongside them. For example, a fade period of 5 minutes with a limit of 45 minutes on an hour-long show fades the watermark in and out for the first 45 minutes, then hides it for the final 15. Set it to 0 for no limit.

## Overrides

Global settings, such as target resolution, bit rate, and buffer size can be overridden per-channel.

## Music video overlay

**Music Video Overlay**, in the channel's Streaming tab, shows the artist and title over music videos. By default the labels slide and fade in from the nearest side of the frame (from below when centered), stay on screen, then slide out. Fillers, commercials and other program types are left clean.

| Setting | Effect |
|---------|--------|
| Position | One of nine anchors on the frame. |
| Horizontal / Vertical Margin % | Distance from the edges, as a share of the frame size. |
| Start Delay | Seconds after the video starts before the labels appear. |
| Stays on Screen | **For a fixed time**, or **Until before the end** of the video. |
| Time on Screen | Seconds each appearance lasts, with a fixed time. |
| Until N Seconds Before End | The labels stay up and leave this many seconds before the video ends. |
| Show Again Before the End | With a fixed time, repeats the labels as long before the end as they appeared after the start. |
| Font / Text Size % | One of the fonts in the Docker image, and the height of the first line as a share of the frame. |
| Line Order | Which of artist and title is the first, bold line. |
| Artist / Title Color | Color of each line. |
| Backdrop | An outline with shadow, a box behind the text (with color and opacity), or nothing. |
| Entrance | The side the labels slide in from and leave by. **Nearest side** follows the position; **Fade only** does not move them. |
| Slide Distance % / Duration | How far the labels travel and how long it takes. |
| Fade Duration | How long the fade in and out takes. 0 cuts. |
| Upper Case | Writes both lines in capitals. |
| Second Line Size % / Bold | How the second line compares with the first. |
| Artist / Title Opacity % | Transparency of each line. |
| Second Line Delay | How long the second line trails the first, coming and going. |

**Style Preset** fills every setting at once: **Classic** is the default look, **MTV** puts two upper case lines in Nunito at the top right, the artist faded and trailing the title. Everything stays editable afterwards.

The channel form previews position, text style and animation with sample labels, next to the channel watermark when it is on, and **Play Animation** replays it with a shortened rest. The preview is an approximation: it uses the fonts of your browser's computer, and the outline on stream can differ.

The labels come from the video's metadata (NFO file, media server or file tags). In a local library, a video without an artist takes the name of its artist folder (`Artist/video.mkv`); Jellyfin and Emby videos without an artist take the name of the folder holding the file. Force a rescan to apply this to videos already scanned. The overlay needs transcoding, so it is unavailable in HLS Direct modes, and the ErsatzTV next backend does not draw it. **Disable Watermarks** in a transcode config hides it too.

The text is drawn on the CPU. With hardware acceleration, frames are copied from the GPU for it, a copy VAAPI already makes for a channel watermark and QSV makes for every channel.

