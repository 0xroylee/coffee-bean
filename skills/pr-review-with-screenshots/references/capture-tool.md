# Capture tool

[`capture.mjs`](../scripts/capture.mjs) captures each screen at each viewport and diffs the shots against the previous pass. It also measures layout in the page. It resolves `playwright`, `@playwright/test` or `playwright-core` from `--project` and launches Chromium. It needs Node.js and no packages in this repository.

```sh
node "$skill_dir/scripts/capture.mjs" --manifest "$run_dir/qa/capture.json" --project "$worktree" \
  --out "$run_dir/qa/shots" [--only home,settings] [--timeout 300]
```

The command blocks until the pass ends. Exit 0 means the pass ran, even if it reported findings. Exit 2 means a setup error, such as bad arguments, an invalid manifest, a missing `storageState` file, missing Playwright or a browser that fails to launch. Progress goes to stderr. `summary.md` goes to stdout. `--timeout` (default 300 s) bounds the whole pass. A shot that runs past it records an error and the run continues.

## Manifest

List the screens, roles and viewports for this review. On repeat passes, change the manifest and use `--only` for affected screens. Keep one command across passes. If a flow needs actions the manifest cannot express, keep its separate script with the run.

```json
{
  "baseUrl": "http://127.0.0.1:3000",
  "storageState": { "admin": "state-admin.json", "member": "state-member.json" },
  "contextOptions": { "locale": "zh-TW" },
  "viewports": [
    { "name": "desktop", "width": 1280, "height": 900 },
    { "name": "mobile", "width": 390, "height": 844 },
    { "name": "narrow", "width": 320, "height": 640 }
  ],
  "screens": [
    { "id": "home", "path": "/", "waitFor": "networkidle" },
    { "id": "settlement-edit", "path": "/admin/settlement", "role": "admin", "waitFor": "table",
      "viewports": ["desktop", "narrow"], "fullPage": true,
      "actions": [{ "click": "role=button[name=\"Edit\"]" }, { "fill": "#amount", "value": "777" },
        { "press": "#amount", "key": "Enter" }, { "waitFor": "text=Saved" }, { "wait": 300 }] }
  ]
}
```

- `baseUrl`: an `http(s)://` or `file://` URL. A screen `path` is appended to it. A full URL in `path` replaces it.
- `storageState`: one path for every screen, or a map from `role` to path. A screen without a role runs signed out. Paths resolve from the manifest's directory. Create these files with the project's own sign-in step.
- `contextOptions` (optional): passed to Playwright `browser.newContext`, for example `locale`, `colorScheme` or `deviceScaleFactor`.
- `screens[].id`: letters, digits, `.`, `_` or `-`, without `__`. The PNG is `<id>__<viewport>.png`.
- `waitFor`: a selector that must be visible, or `"networkidle"`. Without it, the tool waits for `load`.
- `actions`: run in order. Each action has exactly one of `click`, `fill` (+`value`), `select` (+`value`), `press` (+`key`) or `waitFor` (selector or `"networkidle"`), or `wait` (milliseconds, at most 10000). Selectors use Playwright syntax, and the tool uses the first match.
- `viewports` limits a screen to the named viewports. `fullPage` defaults to `true`.

## Output in `--out`

Read `summary.md` first. Inspect all listed PNGs on the first pass. On repeat passes open the new, changed or flagged shots it lists. Confirm each reported layout defect against its screenshot.

- `results.json` records the following for each shot: `id`, `viewport`, `width`, `height`, `deviceScaleFactor`, `url`, `file`, `sha256`, the HTTP `status`, `consoleErrors`, `findings`, `error`, `change` (`new`, `changed`, `same` or `error`), `changed` and `carried`.
- `summary.md` shows counts, the PNGs to open and findings grouped by shot.
- `previous/` holds the previous `results.json`, `summary.md`, and the PNGs that this pass recaptured. To compare a changed shot, open its old copy there.
- With `--only`, the other screens keep their last result and are marked `carried`.

Layout findings come from the DOM, so the tool does not need to inspect the images:

- `overflow-document`: the page scrolls horizontally.
- `overflow-element`: a visible element crosses the right edge. The tool reports only the outermost element. It skips content inside a scrolling or clipping ancestor and elements that are fully off-screen.
- `text-clipped`: an element that holds its own text is ellipsized or clipped (`scrollWidth > clientWidth + 1`, or vertical clipping). `(has title)` marks text that keeps its full value in a tooltip.
- `cjk-orphan`: the last line of a wrapped block holds one CJK character.

Each finding gives a short CSS path and a text snippet. These checks are heuristics. Confirm a finding against the screenshot before you report it. The checks do not cover contrast, overlap, z-order, focus or motion. A changed hash includes intentional changes and rendering noise, such as live time or random data. Fix that data in the fixture.
