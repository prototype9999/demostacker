---
slug: video-mix
title: Create a Video Mix demo
section: build-content
order: 2
summary: Combine recorded clips and still frames on a timeline with timed callouts.
updated: 2026-12-28
roles: creator
---
A **Video Mix** demo blends real screen-recording clips with still frames on a single timeline. It plays like a produced video, but every moment can carry timed callouts — and you can re-cut it at any time without re-recording.

## Capture source material

Record with the built-in recorder, upload clips, or record a browser tab with the [capture extension](/help/?article=capture-extension) — its side panel works like a control room with a live timer, a lap-style **Capture clip** button and instant **Capture screenshot** grabs, all landing in your session in chronological order.

The **source capture panel** in the editor lets you mark exact in/out points on a recording with draggable range handles, preview just that range, and cut it out as a step. Bars show which parts of the source you have already used.

![The Video Mix timeline with split and trim controls](/docs/video-mix/timeline.png)

## Edit on the timeline

Type an in or out point as `0:14` or as seconds (`14`). The field keeps what you type until you leave it, then stores the time.

:::steps
### Split a clip into parts
Toggle the **scissors** and click anywhere on the clip track to add cut points — click as many times as you like, then press Esc to exit (pressing `S` splits at the playhead without entering the mode). The clip stays one step; the cuts divide it into **parts** you can click to select. Clip edges keep their drag handles to shorten or extend it against the source recording, which shows the clip against the dimmed remainder.

### Delete a range
Drag across the clip track to select a range, then press the **trash** button (or Delete). The timeline closes up around the cut — the remaining parts join automatically, with a slim seam marking where footage was removed — and playback skips straight over it. Timed elements after the cut stay glued to their footage. With a part selected instead of a range, the trash removes that part. The **Delete** key follows what is selected: a selected element first, then the selected part or range — and with nothing selected it removes the whole step (also available from the trash button on the step's rail card).

### Control pacing per part
Select a part — or just drag a range — and pick a **playback speed**: a dragged range is split out into its own part automatically. Parts that override the clip's default speed show a speed badge on their block; the default speed lives in the right-hand panel. Zoom the timeline in and out; it auto-fits when you switch steps and scrolls anchored to the playhead.

### Zoom into a part
With a part selected (or a range dragged), press the timeline's **magnifier** button: the part gets its own zoom region, shown as the blue box on the canvas — drag and resize it there. The published player glides into the region while that part plays and back out after. Parts with zoom show a magnifier badge on their block.

### Add timed callouts
Callouts and other elements can be pinned to a moment in a clip — they appear and disappear in sync with playback, staying glued to their source moment even after you trim or split. The canvas shows only the elements whose window contains the playhead, so elements placed at similar spots for different moments never pile up; click an element's pill on the timing track to jump straight to its moment (the selected element stays visible wherever the playhead is).

### Pause the clip with an element
A timed **text** or **media** modal pauses the clip the moment its window starts — in the published player the footage waits until the viewer clicks the modal's button (the editor canvas pauses the same way so you can review it in place; press play again to keep working). Hotspots, arrows and tooltips do the same when their **Pause video** toggle is on — and every element you add on top of a clip has it on by default, so viewers always get a chance to read before the timeline moves on. Clicking the element resumes the clip right where it paused; switch Pause video off in the inspector for a purely decorative overlay. **Click to advance** keeps its own meaning — clicking the element jumps to the next step. On clip steps a modal or card button defaults to **Continue video**, resuming exactly where it paused instead of skipping the rest of the footage. Click any button in the editor to open **Button options** and pick another action — next step, a chapter, or an external URL — plus its text, size and colors. Card **Next** buttons on hotspots, arrows and tooltips get the same options.

### Frame it with Intro and Outro
Video Mix demos get the same editable Intro/Outro pages as Standard demos — including the on-canvas media editing: click the hero area to add an image or video (upload or from the Library) and click the logo to change it in place; the steps rail shows them as distinct cards around your clip sections. Hovering a step card reveals the same controls as the Standard editor — a **step menu** ("…") with move earlier/later, move to section, duplicate, per-step autoplay and delete, plus quick duplicate/delete buttons; dragging cards to reorder still works too.

### Override autoplay per step
**Autoplay** in the step menu lets a single step override the demo-level Autoplay setting: Off makes playback stop at that step until the viewer clicks, On keeps it flowing. A Custom delay on a clip step waits that long **after the clip finishes** before moving on (footage is never cut short); on a still it sets how long the frame is held. **Apply to all steps in this demo** stamps the same setting everywhere.
:::

## Playback shortcuts

- **Space** or **K** — play or pause.
- **←** and **→** — move the playhead one second.
- **M** — mute or unmute the clip.
- **S** — split at the playhead.

See [Keyboard shortcuts](/help/?article=keyboard-shortcuts) for the full list.

> [!NOTE]
> Trim, split, range deletes and per-part speed or zoom changes all sit on the editor's undo stack — Ctrl/Cmd+Z walks them back one at a time.

Preview playback runs continuously through a clip's parts. When the demo's **Autoplay** option (Demo settings) is on, reaching the end of a step carries the preview straight into the next step — exactly what viewers get in the published player.
