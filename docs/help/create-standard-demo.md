---
slug: create-standard-demo
title: Create a Standard demo
section: build-content
order: 1
summary: Turn screenshots or a screen recording into a clickable, annotated walkthrough.
updated: 2026-12-31
roles: creator
---
A **Standard** demo is a step-by-step walkthrough built from screenshots or frames of a screen recording. Each step is a full-size screen you enrich with interactive elements; viewers click through the story at their own pace.

!video[Walkthrough: creating a Standard demo](/docs/create-standard-demo/01-standard-demo.mp4)

![The New Demo screen with the three creation paths](/docs/create-standard-demo/new-demo.png)

## Start a demo

:::steps
### Pick Standard on the New Demo screen {role=creator}
In **Studio → Record**, choose **Standard**. Record your screen with the built-in recorder (a 3-2-1 countdown and a live preview show exactly what is captured, with 16:9 guidance) or upload a video — it becomes a **source** that stays with the demo in the **Sources** rail, just like a Video Mix demo, so you can come back for more frames any time. You can also upload plain images or pull stills from your [Library](/help/?article=library-shared-assets); each image becomes a step directly.

### Capture steps from your source
Click a source in the **Sources** rail to open it on the canvas. Scrub to any moment and press **Capture this frame** to add that screen as a step, or press **Auto-detect steps** to find the distinct screens in the recording for you. Capture as many or as few as you need — the source keeps the parts you skipped.

### Add and arrange steps
Each capture becomes a step in the left rail. Hover a step card and open its **step menu** (the "…" button next to the number badge) for every step action — move it earlier or later, move it to a section, duplicate, per-step autoplay and delete; duplicate and delete also stay as quick buttons in the corner of the thumbnail. Insert a step between two existing ones, or add steps later **From library**. The title at the top is edited inline.

### Control autoplay per step
**Autoplay** in the step menu overrides the demo-level Autoplay setting for that step: set it On with an Auto or Custom delay (how long the step stays on screen), or Off so viewers must click to continue — useful when most steps should flow automatically but a few need the viewer to act. **Apply to all steps in this demo** stamps the same setting everywhere.

### Enrich steps with elements
Select a step and add elements from the toolbar. Five element modes are available: **hotspot** (click target that advances the flow), **arrow** (point at anything — drag from tail to head, then pick the direction and a straight or curved shaft in the inspector; the **Arrow type** picker switches between a solid head, a hollow outlined head, a gentle pulse, or **Draw in**, which animates the arrow drawing itself each time it appears; arrows can carry the same call-out card and button as tooltips), **tooltip** (anchored explanation), **media** (image or clip on top of the screen) and **text**. A hotspot is a pulsing **dot** with a call-out card floating beside it; a tooltip is the same minus the dot — its accent-colored bubble hangs straight off the highlighted area. For both, the **Highlight** section toggles a **Spotlight** (corner brackets framing the drawn region) and a **Backdrop** that dims the rest of the screen, while the **Card** section snaps the card to any of 12 positions around the element (or drag it anywhere by hand — the pointer keeps aiming at the target, and the rotate icon on the card, or **Shift+R**, spins it to the next side without opening the panel), sets the card's **text size** (Small, Medium or Large — Medium is the default), hides the card's pointer, shows a step counter and back arrow inside the card, or collapses the text until the viewer hovers the dot, card or highlighted region. Cards that would leave the screen edge are nudged back inside automatically. **Zoom areas** magnify a region with an adjustable magnification slider.

### Let AI fill in the first draft
On DemoStacker Cloud, the canvas shows a **Suggest with AI** button when your workspace includes AI Assist (during the trial, on a paid plan, or when an admin has turned it on). Choose **This step** or **All steps**: AI reads each screenshot and writes a short step **title** and **caption**, and adds **hotspots** around the controls that matter. It only fills what's empty — titles and captions you already wrote are kept, and steps that already have elements don't get new ones. Every suggestion stays editable, and a single **Undo** reverts the whole batch. Save the demo before asking, so AI can read the screenshots. See [Free trial & plans](/help/?article=plans-and-trial) for which plans include AI Assist.

### Edit modals in place
**Text** and **media** modals edit right on the canvas: type the title and description inside the modal itself — clicking into either field shows a floating **formatting toolbar** (bold, italic, underline, text-size steps and alignment; the same toolbar appears on hotspot and tooltip card titles and text) — and click its button to open **Button options** — the button's text, styling (size, bold, colors) and what it does: continue, next step, jump to a chapter, or open a URL in a new tab (card **Next** buttons on hotspots and tooltips get the same options). A media modal's empty state uploads an image or video — stored in your [Library](/help/?article=library-shared-assets) so it's reusable — or picks one you already have; once set, quick controls on the media choose **Cover** or **Contain** fit and the image fill. While a modal is on screen the step behind it waits — autoplay holds, and on Video Mix clips the footage pauses until the button is clicked.

### Frame the story
Add **Intro and Outro pages** — title, body, a hero image *or video* (upload one or pick it from your [Library](/help/?article=library-shared-assets)) and an editable button label — so the demo opens and closes on your message, not a raw screenshot. The page title, body and button label get the same floating formatting toolbar as cards and modals (alignment stays in the settings panel's **Text alignment** control, which aligns the whole text panel). Like media modals, the page edits right on the canvas: click the empty hero area to upload or choose from the Library, and once set a quick-controls pill on the media offers **Replace**, **Choose from Library** and **Remove**. The logo works the same way — click it (or the accent square placeholder) to upload one, and hover it for Library and remove actions. The **Logo & media** section in the settings panel offers the same controls if you prefer working there.

### Save, preview and share
The top bar keeps **Save**, undo/redo and **Share** in one place, along with a Demo settings dialog for tags and autoplay. Its **Style** tab sets the demo-wide default color and beacon style — elements without their own styling follow it (and the player's buttons match), while individually styled elements keep their look; **Apply to all elements** resets everything to the demo style. The same tab manages **Demo themes** — your personal named color sets (accent, card background, button colors) saved to your account; the Manage themes dialog shows its own live preview of the theme you're building or have selected, apply one to the demo, and your default theme is stamped onto every new demo you create. Three more appearance options live there: a **Browser frame** that wraps the played demo in a window with traffic-light dots, a **Player view** choice — keep the classic Prev/Next buttons with step dots, or switch to a slim progress bar along the bottom where finished steps fill in, the current clip's segment fills as it plays, clicking a segment jumps to that step and hovering one previews its screen — and a **Share page background** color shown around the demo on its public page. A live preview beside the options shows a miniature of the player — elements, frame, background and navigation — updating as you pick. Preview at any zoom level (presets or pinch-to-zoom) before sharing.
:::

![The Standard editor with a hotspot selected](/docs/create-standard-demo/editor.png)

## Editing tips

- A global **Undo / Redo** (Ctrl/Cmd+Z) spans everything you do in the editor.
- **Delete** (or Backspace) removes the selected element — or the current step when nothing is selected.
- Every shortcut is listed in [Keyboard shortcuts](/help/?article=keyboard-shortcuts).
- The Elements toolbar column can be hidden from the top bar when you want a bigger canvas.
- Give demos **tags** in Demo settings — the Library's search and filter chips use them.

> [!NOTE]
> The fastest way to capture source material is the [Chrome capture extension](/help/?article=capture-extension) — it grabs full screens from any web app directly into your demo or Library.
