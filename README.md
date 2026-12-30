# FigureFit

[Open the editor](https://brucehu-create.github.io/figurefit-web/) · [中文界面](https://brucehu-create.github.io/figurefit-web/?lang=zh) · [Agent manifest](./agent-manifest.json)

How can a 572 ppi figure be too small to read? Fit four maps on an 84 mm sheet and the labels shrink to 5 pt. Enlarge the same maps to fill a 172 mm sheet and the labels recover, but resolution falls below 300 ppi. FigureFit finds the widths that satisfy both constraints.

## Reproduce the example

1. Open the editor. Four synthetic maps appear in a two-by-two grid with a 4 mm gutter. Try both sheet widths with **Fill width**.
2. Choose **Reset example**, then **Compare layouts**. Each map starts at 900 × 540 px with 9 pt labels at a design width of 72 mm. At the default limits, the usable panel width is 56 to 76.2 mm.
3. Choose **Use suggested layout**. The editor centers the grid on a 172 mm sheet, leaving 7.8 mm on each side. The finished plate measures 172 × 105.44 mm, including the letter bands and gutter. Download the SVG or the JSON report. Use **Undo change** to compare.
4. For your own panels, select one to four PNG or JPEG files. Specify the design width and smallest embedded type size for each. If there is no text, choose that explicitly. Missing information stays unverified.

| Sheet and policy | Panel width | Smallest type | Effective resolution | Check |
| --- | ---: | ---: | ---: | --- |
| 84 mm, fill | 40 mm | 5 pt | 571.5 ppi | Type below 7 pt |
| 172 mm, fill | 84 mm | 10.5 pt | 272.14 ppi | Density below 300 ppi |
| 172 mm, fit | 76.2 mm | 9.525 pt | 300 ppi | Meets both limits |

These are example thresholds. Use the specifications for your own publication. The editor cannot determine a font size from pixels alone, judge scientific claims, or predict how a particular printer reproduces fine details.

## Geometry

- Printed type in points = source type × placed width / design width.
- Effective ppi = horizontal pixels × 25.4 / placed width in mm.
- Every panel keeps its aspect ratio. The tallest panel sets the row height. Each row includes a 5 mm band for 9 pt panel letters.
- The solver intersects all panels’ width limits, accounts for height and gutters, and checks one through four columns as applicable. It tests the two preset sheet widths and the selected width. Panel widths advance in 0.1 mm steps. Comparisons use unrounded values.
- The widest feasible panels win. Ties favor a narrower sheet, then a shorter plate. The editor reports a conflict when the limits cannot be met. Re-exporting the source or changing the constraints may then be necessary.

## Two agents, four read-only actions

The editor, numerical comparison and downloads work without a model. To try chat, choose a compatible provider under **AI model settings**. Model service fees may apply. For example, ask *“Compare the layouts in my editor. Which grid has the largest printable labels? Give sheet width, panel width and ppi.”*

The proofreader can inspect a numerical projection of the sheet. It can delegate a comparison to the layout planner. A separate calculation appears alongside the model's reply after a local tool read. A check can flag some inconsistent quantities and units. It cannot catch every misleading statement. The editor changes only when you choose a layout.

| Action | Editor | Cross-origin action bridge |
| --- | --- | --- |
| `inspect_sheet` | Measurements and failures | Unavailable |
| `compare_grids` | Validated recommendation or reason to abstain | Unavailable |
| `sample_proof` | Built-in synthetic maps | Same fixed example |
| `calculate_fit` | Six supplied numbers | Same pure calculation |

The [bridge](./bridge/bridge-actions.js) imports the public calculations only. Its calculator takes `pixels`, `placedMm`, `referenceMm`, `sourcePt`, `minimumPt` and `targetPpi`. There are no partner calls, file-writing actions or hosted MCP server.

[Try the bridge client](https://brucehu-create.github.io/figurefit-web/examples/width-check.html) or read the [client source](./examples/width-check.js). Each button asks the actual action bridge to calculate a placement using six public numbers. The client checks the read-only catalog, prints the returned values and drops the connection. It has no model dependency. The hosted example calls a bridge under its own site. To test from another origin, serve the client and its runtime imports from a second local port, set its `bridgeURL` to the first site's absolute `bridge/action-bridge.html` URL, then inspect the six inputs and the response. Opening an HTML file directly from disk does not establish a web origin.

## Files and privacy

- The editor decodes images in the browser. Limits include 20 MB and 12 megapixels per file, 24 megapixels per set. PNG and JPEG are re-encoded from visible pixels. A downloaded SVG **contains the images**. A report omits images and original filenames.
- Chat sends messages, relevant numeric tool results and conversation context to the selected model service. Keep confidential text out of chat. The runtime can store settings in browser storage. Pages under the same origin can share such storage. Use an isolated origin for private credentials or run the editor without a key.
- Check the final dimensions after importing the SVG into a page layout application. Rescaling it changes the effective resolution and type size.

## Run locally

Serve the repository root on a fresh local port. ES modules and discovery files require HTTP. The example below uses Python 3. Tests use Node.js 22 with no package installation.

```sh
python -m http.server 8768 --bind 127.0.0.1
# In a second terminal
node --test "tests/*.test.mjs"
```

Open [the local editor](http://127.0.0.1:8768/). Tests include a brute-force geometry comparison, the real agent runtime with a scripted model, public bridge isolation and unit checks. A scripted test exercises dispatch without making a paid provider request. It does not establish live model accuracy.

The editable network is [figurefit.hocon](./figurefit.hocon). Use the [pinned upstream tools](https://github.com/cognizant-ai-labs/agentic-web/tree/7d00d2bb923befe3646601a513a8fcd0c816bb74/skills/agentify-website) in a separate checkout to check generated files. From this repository, with that checkout next to it, run

```sh
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs figurefit.hocon --manifest agent-manifest.json --check
```

The public network reference is `https://brucehu-create.github.io/figurefit-web/figurefit`. This is a discovery identifier. Use the editor link above for the interactive page. The project includes [header rules](./_headers) for compatible root deployments. GitHub Pages controls response headers and does not apply this file. For a host supporting custom headers, scope these paths to the deployment prefix and apply the worker policy. This project defines no custom executable agent tools.

See [third-party notices](./NOTICE.md) for the runtime, templates and development credits.
