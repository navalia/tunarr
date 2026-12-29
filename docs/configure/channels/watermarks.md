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

**Music Video Overlay**, in the channel's Streaming tab, shows the artist and title over music videos. The labels slide and fade in from the nearest side of the frame (from below when centered), stay on screen, then slide out. Fillers, commercials and other program types are left clean.

| Setting | Effect |
|---------|--------|
| Position | One of nine anchors on the frame. |
| Horizontal / Vertical Margin % | Distance from the edges, as a share of the frame size. |
| Start Delay | Seconds after the video starts before the labels appear. |
| Stays on Screen | **For a fixed time**, or **Until before the end** of the video. |
| Time on Screen | Seconds each appearance lasts, with a fixed time. |
| Until N Seconds Before End | The labels stay up and leave this many seconds before the video ends. |
| Show Again Before the End | With a fixed time, repeats the labels as long before the end as they appeared after the start. |

The channel form previews the position and margins with sample labels, and **Play Animation** replays the slide and fade. The preview is an approximation: the font and outline on stream can differ.

The labels come from the video's metadata (NFO file, media server or file tags). The overlay needs transcoding, so it is unavailable in HLS Direct modes, and the ErsatzTV next backend does not draw it. **Disable Watermarks** in a transcode config hides it too.

The text is drawn on the CPU. With hardware acceleration, frames are copied from the GPU for it, a copy VAAPI already makes for a channel watermark and QSV makes for every channel.

