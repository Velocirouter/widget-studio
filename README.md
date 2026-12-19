# Widget Studio

Build HTML5 widgets for BrightSign players at [Widget Studio](https://velocirouter.github.io/widget-studio/).

Choose a template, customize it, and download the ZIP. Upload the ZIP as an HTML site in BSN.cloud and choose index.html. Saved designs live in the current browser. Import an exported ZIP to resume editing elsewhere.

Address searches go to Photon. Weather requests use the National Weather Service. News tickers need a feed that allows cross-origin requests.

## Changelog

### v1.0.0-beta

Initial public release with 20 designs, local ZIP generation, editable projects, and generic landscape and logo samples.

### v1.1.0-beta

Dashboard navigation, searchable templates, undo and redo, mobile layouts, and Deco, Marine and Solar SVG clocks.

### v1.2.0-beta

Combine up to ten widgets in the multi-widget canvas. Drag categories onto the preview or select Add widget. Use the corner handle or percentage fields to resize. Choose Download ZIP to package all layers together. Upload the root index.html as the entry point and preserve all layer folders.

Import ZIP reopens an entire design. Export profile creates a portable branded template. Import it and choose Brand profiles → Save to reuse those colors, logo and font in another browser.

Check ZIP inspects local references and flags network and playback requirements. Confirm nested HTML playback on the target BrightSign player.

### v1.3.0-beta

Drag any layer past the canvas edges, including full-screen layers. Negative offsets crop the left or top. Resize to 200% and use Fit inside or Fill canvas to recover. A 3% strip remains reachable. Exported layouts retain the crop.

Eight editable templates cover school events, scores, market snapshots, menus, manual notices, social posts, recognition and room schedules. Enter content directly using the field examples. These displays use the supplied text and figures without live third-party integrations.

## 1.4.0 beta — optional live content

Open Live content on a board, Welcome, Announcement or Business hours. Enable Update from a feed. Try Use demo feed or download the starter CSV and publish your own public HTTPS file with cross-origin reads enabled. Never include private or patient information. Choose an ID and check interval, then Test & load content to set the offline fallback. Export and install once. Edit the same file to change text or rows. Layout, source and interval changes require a new ZIP.

See [demo.csv](demo.csv) for row formats. JSON arrays of objects with the same keys work too. The first matching row controls the title and enabled flag. Set enabled to off to pause changes and on to resume. Checks continue during a pause. Uncheck the option and reinstall for zero feed checks. Weather and RSS operate independently.

A failed check keeps the last display. On restart, the player tries saved data less than 24 hours old if storage is available, then falls back to packaged text. Use small files under 100 KB. Each enabled widget checks independently. At 15 minutes, budget 2,880 checks per 30 days of continuous playback plus restarts and network overhead.

## 1.5.0 beta — Live widgets dashboard

Choose a supported widget, then Live content → Manage in Studio. Save a local draft or connect a separate public GitHub repository initialized with a README and main branch. Use a fine-grained token limited to Contents read/write on that repository only. Enter it only in the dashboard, never in a widget. Disconnect after editing. Drafts are local to your browser. Published content has public history. Never put private information in either.

Publish the widget, choose Use in editor, then install the exported ZIP once. Open Live widgets, connect, select the ID and publish new text whenever needed. A paused widget keeps checking for a resume. The dashboard reports publication, not player connectivity. Allow for GitHub caching and player polling. Existing CSV widgets require a one-time migration and ZIP replacement. Styling and layout changes require a new export.

Weather previews offer 12 sample conditions. Animation is optional and respects reduced motion. Ten additional Latin variable fonts from Fontsource ship with their licenses in typefaces.js. Exports include the selected font and license. No external font requests are needed.
