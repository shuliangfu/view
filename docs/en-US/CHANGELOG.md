# Changelog

All notable changes to @dreamer/view are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

## [3.2.1] - 2027-01-01

### Fixed

- **A function key passed as the third argument of `jsx` is written onto
  props.** Automatic JSX puts that function in the third argument, not on
  `props`. `jsx`, `jsxs`, and `jsxDEV` copy it to `props.key` only when
  `props.key` is missing, so `For` reuses existing rows instead of rebuilding
  the list. A string or number identity key is left off props. Host elements
  still do not receive a `key` attribute.
- **A keyed row does not subscribe to `index()` while it is built.**
  `createKeyedListRow` reads the index without tracking during `children()`. A
  later read inside the row subscribes only the inner effect, so a reorder keeps
  the same nodes.

## [3.2.0] - 2026-12-22

Non-breaking. `hydrate(fn, container)` with no `when`, and a bindings array as
the third argument, still run immediately.

### Added

- **Optional progressive hydration.** `hydrate(fn, container, { when })` takes
  `HydrateWhen`: `"load" | "idle" | "visible" | "interaction"`.
  - Omitted, `"load"`, or any other value runs `fn` in the current call.
  - `"idle"` waits for `requestIdleCallback`, or a microtask when that API is
    missing.
  - `"visible"` observes the container with `IntersectionObserver` after a
    microtask, so the node can be inserted first. Without `IntersectionObserver`
    it falls back to idle.
  - `"interaction"` listens once, in the capture phase, for `pointerdown` and
    `keydown` on the container.
  - Dispose before that moment cancels the wait and does not run `fn`. After it
    fires, dispose is the normal hydration dispose.
  - The return value is still `() => void`.
- **`Island`.** `Island({ when?, class?, children? })` returns the host element.
  - SSR always paints the children, including when an earlier client `hydrate`
    left `isHydrating()` true.
  - During a parent `hydrate`, each island claims the next unused
    `[data-view-island]` in document order and does not run its children until
    `when`. Waking calls `mount` on that host. It does not call `hydrate` again.
  - `"load"` is the default and mounts during the parent hydrate. An island
    nested inside a deferred island renders with the outer one. Sibling islands
    keep their own timing.
  - Only `when`, `children`, and `class` are accepted. `class` is written with
    `setProperty`.
  - Exported from `@dreamer/view` and `@dreamer/view/csr`, with types
    `HydrateWhen` and `IslandProps`.
- **Examples.** `/hydrate` shows the four timings and three islands. The home
  page links to it under 示例.
- **Tests.** `tests/unit/runtime/island-hydrate.test.ts`,
  `tests/unit/reactivity/single-subscriber.test.ts`, primitive-array reuse in
  `tests/unit/runtime/insert.test.ts`, `??` folding in
  `tests/unit/compiler/transformer.test.ts`, and HTML-entity URL cases in
  `tests/unit/utils/escape.test.ts`.

### Changed

- **A single subscriber is a direct edge.** `Source.loneObserver` and
  `Observer.loneSource` store a 1:1 link. A second observer or source promotes
  that edge onto the subscription list. Effect and memo `CHECK` walks use
  `settleUpstream`, which handles the lone edge and then the list. DevTools
  upstream and downstream counts include lone edges.
- **Subscription nodes are reused.** Each observer keeps a pool of up to 16
  detached subscription nodes (`EDGE_POOL_CAP`) and takes from it when an effect
  subscribes again.
- **Primitive arrays update text in place.** When an inserted array is only
  strings and numbers and the length is unchanged, `insert` writes the new text
  into the existing text nodes and keeps the end anchor.
- **The compiler folds static `??`.** `null`, `undefined`, or `void ?? <jsx>`
  becomes that JSX. `true` or `false ?? <jsx>` is omitted, because `insert`
  skips booleans. `0`, `""`, and other strings stay runtime, so `0 ?? <span>` is
  not folded to the span.
- **Size baseline** refreshed with esbuild 0.27.7 on 2026-12-22 (minify / gzip
  of minify): main 41.87 / 14.77 KiB, `./reactivity` 13.77 / 4.89, `./csr` 40.07
  / 14.13, `./ssr` 54.44 / 17.86, `./router` 33.93 / 11.92, `./form` 7.95 /
  3.13, `./resource` 9.34 / 3.39. The consumer-bundle baseline was refreshed in
  the same measurement.

### Fixed

- **Dangerous URL schemes hidden by HTML entities are rejected.**
  `isDangerousUrl` strips C0 controls, DEL, and zero-width characters, then
  decodes up to three passes of HTML entities before the `javascript:`,
  `vbscript:`, and executable `data:` check. Named entities require a semicolon.
  Numeric character references may omit it. `href`, `src`, `srcset`, and the
  other URL attributes still go through this check.
- **Examples E2E installs Playwright 1.66.0** on ubuntu-24.04, the same pin as
  `@dreamer/test` (Chromium build 1259). Playwright 1.59.1 does not ship that
  browser build.
- **Hydrate example.** The home-card button uses blue utilities already present
  in the served stylesheet. On `/hydrate`, the visible host sits below the fold
  of a fixed-height scroller, and each island is claimed once so the parent
  block is not painted twice.

### Removed

- `docs/测试覆盖缺口.md` and `docs/编译路径与运行时指南.md`. They described
  entry points and coverage gaps that no longer match the source.

## [3.1.5] - 2026-12-09

### Fixed

- **`view-cli upgrade` can install a freshly published version**: Deno 2.9 skips
  versions published within the last 24 hours by default. The command that runs
  the latest setup during upgrade, and setup's global install, now pass
  `--minimum-dependency-age=0`. After a successful install, the view-cli wrapper
  in `~/.deno/bin` is rewritten to keep `--config` and add the same flag, so
  startup can resolve a freshly published version too. The project `deno.json`
  generated by `view-cli init` now sets `"minimumDependencyAge": 0`.

## [3.1.4] - 2026-12-08

### Fixed

- **Set the `form` content attribute on form-associated elements without
  throwing (non-breaking)**
  - `button`, `input`, `select`, `textarea`, `label`, `output`, `fieldset` and
    `object` expose a read-only IDL `form` getter. `setProperty` saw
    `"form" in el` and assigned `(el as any).form = value`, which threw
    `TypeError: Cannot set property form ... which has only a getter`, so a JSX
    `form="…"` prop crashed at runtime.
  - `setProperty` now sends the `form` prop down the attribute branch
    (`setAttribute("form", …)`; `null` / `undefined` remove it), so
    `getAttribute("form")` and form association work as in plain HTML.
  - Test: `tests/unit/runtime/props.test.ts`.

## [3.1.3] - 2026-11-21

### Fixed

- **Clear event delegation after tearing down a temporary SSR document
  (non-breaking)**
  - `leaveSSRDomScope` now calls `resetEventDelegationForSSR()` after removing a
    temporary document installed by this module, so a later document rebinds
    listeners instead of skipping them because the delegation table still
    records the torn-down one.
  - Test: `tests/unit/ssr-bootstrap.test.ts`.

- **`mount` / `hydrate` register Owner roots under `VIEW_DEV` (non-breaking)**
  - Loading the DevTools overlay installs the `createRootTracked` factory;
    `mount` / `hydrate` use it when `VIEW_DEV` is on, so the tree and overview
    show roots and warnings can jump into the tree.
  - Test: `tests/unit/runtime/browser-advanced.test.ts`.

- **Virtualize the DevTools signals list and close a few leaks (non-breaking)**
  - The signals tab uses a stable spacer plus a visible window, so long lists
    stay smooth and the outer pane does not steal scroll.
  - Unmount clears the HMR poll timer and in-flight drag listeners; refresh and
    the misuse watcher prune detached Owner DOM records; `remountLog` keeps at
    most 64 entries.
  - Tests: `tests/unit/devtools/overlay.test.ts`,
    `tests/unit/devtools/inspect-highlight.test.ts`.

## [3.1.2] - 2026-11-17

### Added

- **SSR can seed the request `Cookie` header into `document.cookie`
  (non-breaking)**
  - New `runWithSsrCookies` / `getSsrCookieHeader` (`@dreamer/view/ssr`).
  - `renderToString` writes the current request cookies onto `document.cookie`
    when it installs `document`, so components can read them on first render
    (for example Alert `closeKey`).
  - Concurrent requests are isolated with `AsyncLocalStorage`, loaded via
    `process.getBuiltinModule` so a static `node:async_hooks` import does not
    break the client bundle.
  - When SSR borrows an existing document (for example Bun preloading
    happy-dom), cookies are still seeded and restored on leave.
  - Test: `tests/unit/runtime/ssr-request-cookie.test.ts`.

## [3.1.1] - 2026-11-17

### Fixed

- **DevTools float warning badge shows without opening the panel
  (non-breaking)**
  - The misuse watcher now starts when the overlay mounts and keeps running
    while the panel is closed, so the indicator count appears as soon as
    warnings exist. Opening and closing the panel is no longer required.
  - The live tree refresh interval still runs only while the panel is open.
  - Test: `tests/unit/devtools/overlay.test.ts`.

## [3.1.0] - 2026-11-15

### Added

- **`@dreamer/view/escape` subpath, reactive Portal `mount`, and static metadata
  (non-breaking)**
  - New `jsr:@dreamer/view/escape` so SSR compiler output can import
    `escapeForAttr` / `escapeForText` plus URL / style / script sanitizers
    without pulling in the main barrel.
  - `createPortal` `mount` is reactive, and the docs say so.
  - Route metadata is parsed as static literals.
  - Under `VIEW_DEV`, a warning is emitted when a reactive child resolves to an
    array; `.map` is not auto-rewritten to `For`.
  - Docs state that `produce()` is not Immer.

- **Richer DevTools overlay (`VIEW_DEV` only; non-breaking)**
  - Readable labels (component name / `debugName`; `debugName` is display-only,
    not an HMR singleton key), current-value previews, named component tree, and
    an Updates timeline (last 100 events, text previews only).
  - Clicking a warning jumps to the Owner path in Tree. Overview no longer shows
    the current-warning list or count; the click hint lives on the Warnings tab.
  - Leak-safe: Owner / Signal metadata uses WeakMap; notify / createSignal hooks
    install only while the overlay is mounted, and uninstall plus timeline clear
    on unmount.
  - The production hot path has no hook checks. `setDevNotifyHook` is not
    re-exported from the main entry or `@dreamer/view/reactivity`, so unused
    DevTools code tree-shakes out of production bundles.

### Security

- **Stronger style, URL, store, and SSR text sanitizers (non-breaking)**
  - Style / cssText sanitizers are shared by CSR and SSR.
  - Store writes skip dangerous keys.
  - URL attributes such as `ping` and `<object data>` are sanitized.
  - SSR breaks `script` / `style` end tags in text.
  - DevTools HTML interpolations go through `otHtml`.

### Fixed

- **Keyed For tail anchors and shared DOM range helpers (non-breaking)**
  - Keyed `For` tail anchors use `createAnchorComment()` empty comments.
  - Shared helpers live in `dom-range.ts`.

## [3.0.7] - 2026-11-15

### Fixed

- **Range-safe lists, event bubbling, and HTML escaping (non-breaking; delegated
  events now bubble)**
  - Runtime anchors are empty comments (`<!---->`), identified by WeakSet / held
    node refs, not comment text.
  - Unkeyed `For` / `Index`, and keyed lists when emptied, clear only their own
    range and no longer delete preceding siblings. Inserting an array into a
    `<details>` that already has a `<summary>` no longer wipes all children.
  - Delegated events invoke every handler on the path and honor
    `stopPropagation` / `stopImmediatePropagation` (a child handler no longer
    swallows the parent).
  - `Switch` skips teardown/re-insert when the same branch stays selected.
    Unkeyed `Index` reuses rows by index.
  - The compiler runs static attributes through `escapeForAttr`; optional
    `generate: "ssr"` wraps dynamic values in `escapeForAttr` / `escapeForText`.
    `open` / `once` compile as attributes, not events.
  - `innerHTML` / `outerHTML` / `srcdoc` are rejected case-insensitively. `on*`
    names other than `open` / `once` cannot be written as attributes; illegal
    attribute names are rejected. `isDangerousUrl` blocks executable `data:`
    MIME types (`data:image/svg+xml`, `data:text/javascript`, …) while keeping
    safe image `data:`. SSR comments escape `-->`.
  - The main package exports `escapeForAttr` / `escapeForText`. The JSX
    `innerHTML` typings, which never worked at runtime, are removed.
  - Tests: `tests/unit/runtime/control-flow.test.ts`, `insert.test.ts`,
    `props.test.ts`, `ssr-dom-element-api.test.ts`,
    `tests/unit/utils/escape.test.ts`, `tests/unit/compiler/*`.

## [3.0.6] - 2026-11-14

### Fixed

- **Stop DEV registry and runtime memory leaks (non-breaking)**
  - Anonymous signals under `VIEW_DEV` are no longer pinned forever in
    `core.registry` (`sig:<session>:<uid++>`). They are stored as WeakRef and
    dropped when their Owner is cleaned; HMR remounts no longer accumulate.
  - The DevTools overlay no longer polls the whole Owner tree every second when
    closed. Polling and the misuse watcher run only while the panel is open and
    `refreshMs > 0`. New `handle.isPolling`.
  - Anonymous `createStore` no longer writes `storeRegistry` in production/SSR
    (named stores still register).
  - `trackedRoots` uses WeakRef so undisposed HMR roots can be collected.
  - `mount` / `hydrate` / `mountWithRouter` dispose the previous tree before
    remounting on the same container.
  - `createResource` aborts in-flight work and drops listeners on Owner cleanup.
    `lazy()` loaders are created with `runWithOwner(null, …)` so Suspense
    fallback teardown does not cancel them.
  - The `lazy()` HMR registry holds WeakRefs so stale factories are not retained
    after hot reload.
  - Tests: `tests/unit/devtools/registry-leak.test.ts`,
    `tests/unit/devtools/overlay.test.ts`,
    `tests/unit/integrations/resource-abort.test.ts`,
    `tests/unit/runtime/browser-advanced.test.ts`.

## [3.0.5] - 2026-11-12

### Fixed

- **SSR now emits inline styles from the style bag (non-breaking)**
  - `SsrElement.outerHTML` / `renderToString` serialize the `_style` bag (object
    styles and `cssText`) as a `style="..."` attribute in the HTML.
  - A non-empty bag wins over a leftover `style` attribute; an empty bag keeps
    the attribute.
  - Fixes first-paint flash where heights such as `calc(100vh - 350px)` were
    missing until hydration.
  - Tests: `tests/unit/runtime/ssr-dom-element-api.test.ts`.

## [3.0.4] - 2026-11-06

### Fixed

- **DevTools float default corner → bottom-right (non-breaking)**
  - `mountDevtoolsOverlay` default `corner`: `bottom-left` → **`bottom-right`**
    (CSS `.corner-br`: `bottom` / `right: var(--pad)`).
  - Stored localStorage corner/offset still wins; drag, hide-on-open (same
    anchor), and restore-on-close are unchanged.
  - Test: default `corner-br` in `tests/unit/devtools/overlay.test.ts`.

## [3.0.3] - 2026-11-06

### Fixed

- **DevTools float drag + hide-on-open (non-breaking)**
  - `bindDrag` no longer treats the float `<button>` itself as a nested control
    (regression from the header clickability hotfix).
  - Opening the panel hides the float; the panel keeps the same wrap
    corner/drag-offset anchor. Closing restores the float and its dragged
    position.
  - Tests: `tests/unit/devtools/overlay.test.ts`.

- **Defer function `ref` until the node is connected (non-breaking)**
  - New export `scheduleFunctionRef`: sync when already `isConnected` (hydrate);
    otherwise `queueMicrotask` after create; `ref(null)` stays sync. Object refs
    still assign `current` immediately.
  - `jsx-runtime` and the CSR compiler template use this path so Affix-like
    hosts are not stuck after a first-frame `!isConnected` `runSync` skip.
  - Tests: `tests/unit/runtime/dom.test.ts`; compiler expects
    `scheduleFunctionRef(...)`.

## [3.0.2] - 2026-11-06

### Added

- **DevTools auto-mount in DEV (non-breaking)**
  - `prepareDevBuild` wraps the app entry with `devtools/auto-mount` so the
    floating overlay mounts with **zero** app/`docs` calls to
    `mountDevtoolsOverlay`.
  - HMR banner (DEV-only) sets `VIEW_DEV`, then boots via
    `__VIEW_BOOT_DEVTOOLS__` or a dynamic `@dreamer/view/devtools/overlay`
    import (warn-only on failure). **Production builds never inject** the banner
    or the wrapper — prod dist must not contain overlay mount strings.
  - `mountWithRouter` under `VIEW_DEV` uses `__VIEW_CREATE_ROOT_TRACKED__`
    (registered by auto-mount) so the Owner tree is visible; prod path unchanged
    (no static/dynamic `devtools` import from router).

## [3.0.1] - 2026-11-05

### Fixed

- **DevTools float status-dot vs HMR connection (non-breaking)**
  - Status-dot now mirrors **HMR connection only** (green while Connected).
  - Misuse / oversubscribe warnings no longer paint the float corner amber;
    Warnings tab count + a separate warn pill carry that signal instead.
  - Fixes refresh flash: Overview HMR stayed green while the V float turned
    yellow ~1s later when late warning snapshots arrived.
  - Regression: `tests/unit/devtools/overlay.test.ts` (connected + warnings).

## [3.0.0] - 2026-11-05

### Added

- **P1: For / Index missing-key DEV warn (non-breaking DX)**
  - Under `VIEW_DEV`, `For` / `Index` without `key` call `warnMissingListKey`
    (`console.warn`) about list diff / reuse risk.
  - Unit: `tests/unit/runtime/control-flow-missing-key-warn.test.ts`.

- **P1: Show / For / Index eager `when` / `each` DEV warn (non-breaking DX)**
  - Eager non-function / non-Signal values trip `warnEagerControlFlowProp`;
    prefer getters / Signals for fine-grained updates.
  - Unit: `control-flow-eager-warn.test.ts`.

- **P1: Router generation AbortSignal (non-breaking)**
  - `createRouter` exposes `routeAbortSignal()`; successful navigations /
    popstate path changes abort the previous generation and rotate.
  - Lets `createResource(..., { signal })` cancel in-flight work on leave;
    `dispose` also aborts.
  - Unit: `router-route-abort.test.ts`; examples resource dogfood.

- **P1: form `field` `as: "radio"` (non-breaking)**
  - `checked` (`data[name] === options.value`) + `onInput` / `onChange` write
    that radio’s DOM `.value`.
  - Pass `options.value`; **do not** also bind `value={() => data[name]}` (would
    rewrite every radio’s `value` in the group).
  - **No** `as: "file"` (FileList / multi-select stay app-owned). Examples +
    unit coverage.

- **P1: DevTools Warnings clear + Overview resnapshots on route change
  (non-breaking)**
  - Warnings toolbar clear; watch `popstate` + `history.pushState` /
    `replaceState` and reset page-scoped warnings / selection then refresh.
  - Overview is a current-page snapshot, not a whole-app cumulative counter;
    unmount restores native history methods.

- **P1: `createDeferred` optional `timeout` (non-breaking)**
  - Second arg `{ timeout?: number }`: prefer
    `requestIdleCallback(fn, { timeout })`, else `setTimeout`; omit keeps the
    historical `queueMicrotask` path.
  - Effect rerun / dispose `onCleanup` cancels pending idle / timeout. **Not** a
    unified interruptible scheduler / priority bridge.

- **P2: Switch comment anchors (non-breaking)**
  - Switch slots use comment start/end anchors (aligned with keyed `For`);
    **no** wrapping `span[data-view-switch][display:contents]`.
  - Siblings outside the slot are not deleted; unit-locked.

- **P2: Compiler corpus real patterns / static class-join folds (non-breaking)**
  - Corpus → **42**; examples-style static card / `class` join / template /
    ternary / array join + SSR parity fixtures.
  - `staticDomOpFreeRatio` ≈ **0.7619**; refresh baseline + goldens.

- **P2: Route-churn local probe (non-breaking, not CI)**
  - `scripts/profiling/route-churn-probe.ts`: A↔B churn heuristics (subscribers
    / Owner / Effect); **not** on `src/` hot paths; **not** a Soft Cap gate.
  - Docs: P0-1 profiling §2.2.

- **P1: component re-run / bare-fetch DEV guard (non-breaking DX)**
  - **Runtime:** `jsx` function components run setup under `untrack` so
    top-level Signal reads do not whole-tree remount on non-route updates (test:
    `component-rerun-guard`).
  - **Context:** `useContext` keeps Signal getters behind its Proxy (re-read on
    each property access) so object-valued `value={signal}` stays fine-grained
    after setup `untrack` (no remount-only refresh).
  - **Context Proxy:** with no Observer (setup `untrack`), data-field gets
    return a `__VIEW_SIGNAL` thunk so eager `{user.name}` under jsx-runtime
    stays fine-grained.

  - `@dreamer/view/devtools`: `noteComponentSetup` / `detectComponentRerun` /
    `clearComponentSetupNotes`; `setupKeys` on detect/enable oversubscribe.
  - New warn kind `component-rerun`; wide-subscription / remount-churn messages
    now call out focus loss + top-level bare `fetch` re-fire.
  - Docs: [`P1-view-rerun-fetch-guard.md`](./P1-view-rerun-fetch-guard.md); P0-4
    “no top-level bare fetch”.
  - Thin companion: document route-leave cancel via `createResource` outer
    `options.signal` (Owner dispose is unsafe with Suspense fallback).

### Security

- **`srcset` sanitization / reject `srcdoc`; SSR `href` / `src` / `srcset`
  parity with props guards (non-breaking)**
  - `sanitizeSrcset`: split candidates and run `sanitizeUrl` per URL
    (whole-string sanitize misses a `javascript:` candidate in a list).
  - Props refuse `srcdoc` / `srcDoc` writes (same danger class as `innerHTML`).
  - SSR DOM reflected `href` / `src` / `srcset` setters / `setAttribute` use the
    same sanitizers; dangerous values drop the key and do not write.
  - Units: `escape` / `props` / `ssr-dom-element-api`.

### Documentation

- **3.0 hydrate README / P1-2 pilot docs aligned to R1/R3**; analysis / gap
  watermarks refreshed (stale entries marked drifted).
- Examples: eager Context props dogfood; control-flow / form radio coverage.

### Changed

- **3.0 R1/R3: stricter hydration defaults (BREAKING)**
  - Omitting `mismatchMode` → **`assert`** when `VIEW_DEV === true`, else
    **`remount`** (was always `continue` in 2.x).
  - Removed deprecated `HydrateOptions.assertMismatch` / `remountOnMismatch`.
    Use `mismatchMode` only.
  - Opt back into 2.x tolerance with explicit `mismatchMode: "continue"`.
  - Docs: [`MIGRATION-3.0.md`](./MIGRATION-3.0.md); tests lock the new defaults.

### Changed

- **3.0 first knife: slim main entry (BREAKING, Strategy A landed)**
  - `@dreamer/view` main barrel **no longer** re-exports router / form /
    resource. Use `@dreamer/view/router`, `/form`, `/resource`.
  - Core CSR surface kept on main (reactivity, mount/hydrate, control-flow,
    Suspense, scheduler, portal, HMR).
  - Migration: [`MIGRATION-3.0.md`](./MIGRATION-3.0.md) /
    [`../zh-CN/MIGRATION-3.0.md`](../zh-CN/MIGRATION-3.0.md).
  - Package version **3.0.0**; this release publishes to **JSR** via §5.6 (push
    tag `v3.0.0`; Actions runs `deno publish`).
  - Hydration defaults: see **R1/R3** in this release (omit → DEV `assert` /
    prod `remount`).
  - Consumer-bundle fixtures that previously pulled integrations through the
    barrel now import subpaths; refresh size / consumer baselines.
  - Library main entry minify **~44.3 KiB → ~33.4 KiB** after slim + campaign
    DX/security (refreshed size baseline); star-reexport premium vs
    `/reactivity` ~**3.0×** minify.

### Added

- **P2: SSR static attr fold parity with CSR templates (non-breaking)**
  - `generate: "ssr"` folds `isStaticExpression` attrs (`+` / ternary / `&&` /
    `||` / `??` / `typeof` / `void` / `satisfies` / static style objects, …) via
    shared `serializeStaticAttrValue`, matching CSR template lifts and avoiding
    runtime concat / style `[object Object]`.
  - Dynamic attrs (e.g. `class={color()}`) stay as expressions.
  - Corpus 32→**35**; `staticDomOpFreeRatio` ≈ **0.7429** (26/35).

### Added

- **P2: compile-time fold for static `true && <JSX>` / falsy short-circuit
  (non-breaking)**
  - `true && <JSX>` / non-empty string / non-zero number `&& <JSX>` → JSX;
    `false` / `null` / `undefined` `&& <JSX>` → omit; `false` / `0` / `""` /
    `null` `|| <JSX>` → JSX; `true || <JSX>` → omit (matches `insert` skipping
    booleans).
  - Static ternaries `true ? <A> : <B>` pick a branch (no `memo`); fully static
    branches merge into `template`.
  - Same rules for CSR / SSR; SSR omit does not emit `+ null` (avoids `"null"`
    text).
  - **Not** folded: `0 &&` / `"" &&` (runtime text nodes), dynamic conditions.
  - Corpus 28→**32**; `staticDomOpFreeRatio` ≈ **0.7188** (23/32).

### Added

- **P2: SSR static text-child fold parity with CSR templates (non-breaking)**
  - `generate: "ssr"` folds liftable static text children (`+` / template /
    ternary / numbers, …) into literals with `escapeForText`, sharing
    `serializeLiftableStaticTextChild` with CSR `template()`.
  - SSR Fragments use the string-concat path (no accidental
    `createDocumentFragment`).
  - **Still not lifted**: `&&` / `||` / `??`, null / boolean, empty `""`.
  - Corpus 26→**28** (`ssr-static-text-concat` / `ssr-static-text-escape`);
    `staticDomOpFreeRatio` ≈ **0.6786** (19/28).

### Added

- **P2: compiler lifts static text-child `+` concat into templates
  (non-breaking)**
  - `{"hello" + " world"}` / static template literals / static ternaries /
    numeric literals land in `template(...)`, skipping `walk`+`insert` (and
    Effects from insert); `escapeForText` escapes `&<>`.
  - **Not** lifted: `&&` / `||` / `??`, null / boolean, empty `""` (keeps parity
    with `insert`'s empty-Text / placeholder paths).
  - Corpus 23→**26** (`static-text-concat` / `static-text-template-ternary` /
    `static-text-mixed`); `staticDomOpFreeRatio` baseline ≈ **0.6538** (17/26).

### Fixed

- **Compiler: fold static `??` attrs into templates (non-breaking)**
  - Statically nullish left sides (`null ?? "x"`, `void 0 ?? "x"`, …) serialize
    to the right-hand value inside `template(...)` instead of embedding raw
    `null ?? …` text in HTML.
  - `"" ?? "x"` keeps the empty string (`??` does not treat `""` as nullish);
    nullishness is decided on the AST so it is not confused with `NullKeyword` →
    `""` serialization.
  - Reactive attr paths unchanged; identifier `undefined` still follows the
    existing non-static path.

### Added

- **P0-3 follow-up: widen compiler static corpus / goldens (measurement lock,
  non-breaking)**
  - Corpus 19→**23**: add `static-and-or` / `static-typeof-void` /
    `static-nullish` / `static-satisfies`, locking existing `&&` / `||` /
    `typeof` / `void` / `satisfies` lifts and the fixed `??` lift;
    `staticDomOpFreeRatio` baseline ≈ **0.6522** (15/23).
  - Refresh `compiler-coverage-baseline.json` + goldens; unit tests assert
    fixture count and static bodies without `walk` / `setAttribute`.

### Added

- **P2: DevTools Owner-tree inspect highlight (non-breaking)**
  - Clicking a Tree row (or `selectNode`) marks that row selected
    (`aria-selected` plus inset accent) and draws a page outline over the
    Owner's DOM.
  - `VIEW_DEV` only: `createRootTracked` / `mountDevtoolsOverlay` install an
    Owner→element hook that `jsx()` reads at call time. No hook means no
    recording and no DOM mutation. Still no `src/i18n.ts` in the overlay.
  - Closing the panel or unmounting removes the outline. Signal-only nodes show
    “no connected DOM”.

- **P2: DevTools overlay DX+ (examples Owner dogfood, non-breaking)**
  - `examples/src/main.tsx` mounts via `createRootTracked` under `VIEW_DEV` so
    the overlay Tree shows real Owner nodes (plain `mount`/`createRoot` does not
    auto-track).
  - Empty Tree copy explains `createRootTracked` / `trackRoot` /
    `mountDevtoolsOverlay({ owner })` (zh/en, page lang); filter-miss message
    distinct from empty roots.
  - Floating indicator HMR dot uses stable ok/warn/err/off classes + title.

### Fixed

- **DevTools: don't flag route-loading expansion as REMOUNT-CHURN
  (non-breaking)**
  - `detectOwnerRemountChurn` exempts a one-time small-placeholder → large-page
    expansion (route loading shell → page).
  - examples layout reads `path()` / `theme()` in attribute getters so theme
    toggles don't remount the page tree.
  - Equal-size shell rebuilds still warn (expected).

- **JSR slow types**: annotate `now: number` on `noteRemount` /
  `detectRemountChurn` so `deno publish` public-API checks pass.

- **DevTools overlay header**: reinforce
  `.head { justify-content: space-between;
  width: 100% }` so refresh/close
  stay trailing across layouts.

### Fixed

- **DevTools overlay header**: `.head-brand` / `.head-actions` so refresh/close
  sit on the trailing edge; `bindDrag` ignores `button`/inputs so header icon
  clicks are not swallowed by pointer capture.

### Added

- **P2: DevTools overlay i18n (zh/en, follows page language, non-breaking)**
  - Browser-safe `@dreamer/view/devtools` overlay chrome via
    `src/devtools/overlay-l10n.ts` + `src/devtools/locales/{en,zh}.json`.
  - Follows `document.documentElement.lang` / `html[lang]` (MutationObserver +
    refresh); **no** language switcher UI.
  - Does **not** import `src/i18n.ts` / `$tr` / `@dreamer/runtime-adapter`
    (avoids `node:*` in the client esbuild graph).
  - Still `VIEW_DEV` only; size / consumer-bundle baselines **not** raised.

### Changed

- **Dependencies**: bump `@dreamer/server` to `^1.3.0` (JSR / npm:@jsr) for
  `__DREAMER_HMR__` + `claimUi` (overlay can hide the standalone HMR capsule).

### Added

- **P2: DevTools overlay absorbs HMR status (non-breaking)**
  - Overlay detects `globalThis.__DREAMER_HMR__` (from `@dreamer/server` DEV
    client), `claimUi` hides the standalone HMR capsule; Overview → HMR shows
    connection / update stats; unmount releases the claim.
  - Degrades gracefully with no bridge. Still `VIEW_DEV` only; baselines **not**
    raised. Unit tests mock the bridge; dogfood against `@dreamer/server@^1.3.0`
    (JSR) which ships the bridge.

- **P2: DevTools overlay upgrade (multi-tab inspector, non-breaking)**
  - Overlay tabs: Overview / Tree / Signals / Warnings / Settings; expandable
    Owner forest with node detail; warning click → Tree path; Signals search;
    `⌘/Ctrl+Shift+D`, Esc, drag + corner snap, localStorage prefs.
  - `/devtools` probes: `inspectOwnerIndexed` / `flattenIndexedOwner` /
    `getOwnerByPath`; misuse warnings gain optional `path` for deep-links.
  - Still `VIEW_DEV`-gated; baselines **not** raised; docs updated.
  - No JSR / npm; runtime defaults unchanged.

- **P2: DEV floating DevTools overlay (Next-inspired, non-breaking)**
  - New subpath `@dreamer/view/devtools/overlay`: `mountDevtoolsOverlay` /
    `unmountDevtoolsOverlay` / `getDevtoolsOverlay` — corner indicator + glass
    panel (Overview / Warnings / Sources). Requires `VIEW_DEV`; otherwise no
    DOM.
  - Reuses `/devtools` APIs only; **not** on main barrel / measured size /
    consumer-bundle entries (baselines **not** raised). Examples mount under
    `if (VIEW_DEV)` in `examples/src/main.tsx`.
  - Docs [`P2-devtools-overlay-ui.md`](./P2-devtools-overlay-ui.md) /
    [`../zh-CN/P2-devtools-overlay-ui.md`](../zh-CN/P2-devtools-overlay-ui.md);
    unit locks `tests/unit/devtools/overlay.test.ts`.
  - No JSR / npm; does **not** change runtime default semantics.

- **P2: DEV-only oversubscribe / remount warnings (§5.1, non-breaking)**
  - Extends `@dreamer/view/devtools`: `detectWideSubscriptions` /
    `detectOversubscribe`, `noteRemount` / `detectRemountChurn`,
    `detectOwnerRemountChurn`, `enableOversubscribeWarnings` (explicit opt-in;
    emit requires `VIEW_DEV`).
  - **No** hooks on `createSignal` / `createRoot` / `insert`; size /
    consumer-bundle baselines **not** raised (module still off measured
    entries).
  - Docs [`P2-dev-warn-oversubscribe.md`](./P2-dev-warn-oversubscribe.md) /
    [`../zh-CN/P2-dev-warn-oversubscribe.md`](../zh-CN/P2-dev-warn-oversubscribe.md);
    unit locks `tests/unit/devtools/oversubscribe-warn.test.ts`.
  - No JSR / npm; does **not** change runtime default semantics.

- **P2-4: DEV-only DevTools (Owner tree / subscriptions, non-breaking)**
  - New subpath `@dreamer/view/devtools`: `inspectOwner` / `summarizeOwnerTree`,
    `getTrackedRoots`, `getSignalObserverCount`, `snapshotRegistrySources`,
    `countUpstream` / `countDownstream` (no browser extension / UI shell).
  - **No** `createSignal` / `createRoot` hot-path hooks (probe Observer + opt-in
    `trackRoot` / `createRootTracked`); module is **not** re-exported from the
    main barrel or `/reactivity`, so measured size / consumer-bundle baselines
    are **not** raised.
  - Docs [`P2-4-devtools.md`](./P2-4-devtools.md) /
    [`../zh-CN/P2-4-devtools.md`](../zh-CN/P2-4-devtools.md); unit locks under
    `tests/unit/devtools/`.
  - No JSR / npm; does **not** change runtime default semantics.

### Changed

- **P2: examples subpath dogfood (non-breaking)**
  - Router codegen / `generateHydrationScript` use `@dreamer/view/router` /
    `/csr`; hand-written examples prefer `/reactivity` / `/control-flow` /
    `/csr` / `/form` / `/resource` / `/ssr`; Bun `examples/package.json` gains
    matching subpath `imports`.
  - Locks: `examples-subpath-dogfood` + codegen / hydrate assertions; docs
    [`P2-examples-subpath-dogfood.md`](./P2-examples-subpath-dogfood.md) /
    [`../zh-CN/P2-examples-subpath-dogfood.md`](../zh-CN/P2-examples-subpath-dogfood.md).
  - No JSR / npm; does **not** change or relax `size:check` /
    `consumer:bundle:check` baseline numbers.

### Changed

- **P1-4: Router split (match / history / Link) + SSR isomorphism
  (non-breaking)**
  - Source boundaries: `src/integrations/router/{types,match,history,link}.ts`;
    `src/integrations/router.ts` remains the barrel; public API / behavior
    unchanged.
  - SSR: tests lock `matchRoute` ↔ `createRouter({ ssr: true }).match` (splat /
    notFound), explicit `start()` on SSR instances, and `renderRouterToString`
    agreeing on pattern; docs
    [`P1-4-router-split-ssr.md`](./P1-4-router-split-ssr.md) /
    [`../zh-CN/P1-4-router-split-ssr.md`](../zh-CN/P1-4-router-split-ssr.md).
  - No JSR / npm; does **not** relax `size:check` / `consumer:bundle:check` /
    E2E assertions.

### Changed

- **P0-hotfix: gallery E2E zoom click vs scaled preview (CI)**
  - Root cause: after clicking `＋`, Playwright hit-testing treated the
    transformed preview (`cursor-grab` / img) as intercepting `－` on ubuntu CI
    viewports (`subtree intercepts pointer events`, 60s). Local often passed.
  - Fix: examples gallery controls `relative z-10` + column `overflow-hidden`;
    E2E clicks `－` then `＋` (still exercises both; asserts % leaves/returns
    100), scoped to the preview layer. **No** assertion relaxation; no JSR /
    npm.

- **P0-hotfix: pin `e2e-examples` to ubuntu-24.04 (Playwright 1.59.1)**
  - CI failure: `ubuntu-latest` is **26.04**;
    `playwright@1.59.1 install --with-deps chromium` errors with
    `does not support chromium on ubuntu26.04-x64`. Pin job to
    **`ubuntu-24.04`**; drop `examples/` from deno cache (routers.tsx generated
    in E2E `beforeAll`).
  - Assertions unchanged; no JSR / npm.

- **P0: examples browser E2E into CI (non-breaking)**
  - Add ubuntu-24.04 workflow job `e2e-examples`: install Playwright Chromium
    `1.59.1` (`--with-deps`) and run `deno task test:e2e`. Failure fails the
    workflow. Assertions are **not** relaxed (including form `agree`).
  - Keep the 9-job Deno / Bun / Node × OS **unit + integration** matrix
    browser-free; comments document why E2E is not folded into Windows /
    browser-less runners.
  - Docs: [`P0-e2e-into-ci.md`](./P0-e2e-into-ci.md) /
    [`../zh-CN/P0-e2e-into-ci.md`](../zh-CN/P0-e2e-into-ci.md); README /
    TEST_REPORT clarify local `deno task test:e2e` / `deno test -A tests` vs CI.
  - No JSR / npm; does **not** relax `size:check` / `consumer:bundle:check`.

### Documentation

- **P1-2: hydration quality opt-in pilot (`mismatchMode` · 2.x additive,
  non-breaking)**
  - Add [`P1-2-hydration-opt-in-pilot.md`](./P1-2-hydration-opt-in-pilot.md) /
    [`../zh-CN/P1-2-hydration-opt-in-pilot.md`](../zh-CN/P1-2-hydration-opt-in-pilot.md):
    document `continue` / `assert` / `remount` and recommended usage; note
    progressive / chunked hydration hooks are **not** shipped yet.
  - `/csr` additively exports `HydrationMismatchMode` and `resolveMismatchMode`
    (main entry already `export *` hydration); unit tests lock default
    **`continue`**; examples `/runtime` demos all three modes.
  - Does **not** change the production default (`continue`); no JSR / npm; does
    **not** relax `size:check` / `consumer:bundle:check` / E2E assertions.

### Fixed

- **P0-hotfix: examples form E2E `page.evaluate` host timeout (non-breaking)**
  - Root cause: `/form` demo `createForm` rules require `agree`; the E2E clicked
    Submit without checking it, so `handleSubmit` never ran onValid and
    「提交成功」 never appeared. `t.browser.waitFor` uses a host race equal to
    Playwright `waitForFunction` timeout, so a never-true predicate often
    surfaces as `page.evaluate` host timeout (not a blocked app main thread /
    hard CDP hang).
  - Fix: check 「我已阅读并同意服务条款」 before submit; wait for the
    「提交成功」 heading via Playwright locator; after reset assert username
    returns to initial `dreamer`. Assertions are **not** relaxed; E2E is **not**
    added to the CI matrix in this change.
  - No JSR / npm.

### Fixed

- **P0-hotfix: examples import of `batch` from `/reactivity` failed
  (non-breaking)**
  - Root cause: `batch` lives in `scheduler/batch` and was exported from the
    main entry, `/scheduler`, and `/csr`, but **not** re-exported from
    `src/reactivity/mod.ts`, while README §7.4 and `examples/.../signal` import
    it from `@dreamer/view/reactivity` → `deno task dev` failed with
    `No matching export ... "batch"`.
  - Fix: convenience **re-export** of `batch` from `/reactivity` (canonical
    entry remains `/scheduler`); README (root / zh / en) subpath table notes the
    re-export.
  - **No** runtime semantics change; no JSR / npm; does **not** relax
    `size:check` / `consumer:bundle:check`.

### Documentation

- **P1-1: main-entry barrel deprecation preview (Strategy A · 2.x additive,
  non-breaking)**
  - Add
    [`P1-1-main-entry-deprecation-preview.md`](./P1-1-main-entry-deprecation-preview.md)
    /
    [`../zh-CN/P1-1-main-entry-deprecation-preview.md`](../zh-CN/P1-1-main-entry-deprecation-preview.md):
    prefer subpaths, migration steps, link to P0 / P0-2 size numbers; **no**
    export removals; **no** runtime default changes.
  - Module-level JSDoc `@deprecated` on `src/mod.ts` (**no** runtime `warn` /
    side effect).
  - README (root / zh / en) convenience-barrel + architecture sections mark the
    preview and cross-link; analysis indexes updated.
  - Does **not** relax `size:check` / `consumer:bundle:check` baselines; no JSR
    / npm; **not** a 3.0 slim-barrel landing.

### Added

- **P0-2: consumer / examples bundle analyze + independent size budget
  (non-breaking)**
  - Add `scripts/consumer-bundle/`: fixtures for named imports, `export *` /
    namespace, examples main mirror and API union; `measure.mjs --write` →
    `consumer-bundle-baseline.json`; `check.mjs` /
    `deno task consumer:bundle:check` default **+5%**; CI ubuntu
    `consumer-bundle-check`.
  - Headline (esbuild): named barrel vs subpath minify **Δ≈0**; star-reexport
    barrel vs `/reactivity` ≈ **+34 KiB minify (~4.26×)** / **+12 KiB gzip**.
  - Docs: [`P0-2-consumer-bundle-analyze.md`](./P0-2-consumer-bundle-analyze.md)
    /
    [`../zh-CN/P0-2-consumer-bundle-analyze.md`](../zh-CN/P0-2-consumer-bundle-analyze.md).
  - Does **not** relax existing `size:check` / `bundle-size-baseline.json`;
    **no** runtime semantics change; no JSR / npm.

### Documentation

- **P0-4: component author guide (Memo / ref / subscription boundaries,
  non-breaking)**
  - Add [`P0-4-component-author-guide.md`](./P0-4-component-author-guide.md) /
    [`../zh-CN/P0-4-component-author-guide.md`](../zh-CN/P0-4-component-author-guide.md):
    setup-once mental model, **no top-level Signal reads that replace the whole
    tree**, when to use Memo (not as a stable store), transient `ref(null)` +
    `isConnected`, Effect subscription boundaries, Context must not pass a bare
    function `value`, controlled props as Signal / getter; distilled from
    analysis P0-4 and ui-view notes.
  - Cross-linked from README §22 / §25; **no** runtime semantics change; no JSR
    / npm.

### Fixed

- **CI: clear Node 20 action deprecation warnings on Node 24 runners**
  - Bump `actions/checkout@v4` → `@v5` and `actions/setup-node@v4` → `@v5` (both
    `runs.using: node24`).
  - Drop workflow-level `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24` (no longer needed).
  - Product test matrix stays on Node **22**; no JSR / npm publish.

### Added

- **P0-3: compiler static-subtree coverage baseline + goldens (non-breaking)**
  - `scripts/compiler-coverage/`: 19 JSX fixtures; `measure.ts --write` →
    `compiler-coverage-baseline.json` + `goldens/*.out.txt`; `check.ts` /
    `deno task compiler:coverage:check` exact-match metrics and golden text.
  - Metrics (compile body): `template` / `walk` / `insert` / `setAttribute` /
    `setProperty` / `spread` / `memo` / paths; `staticDomOpFreeRatio` baseline ≈
    **0.5789** (11/19).
  - Unit test `tests/unit/compiler/golden.test.ts`; CI ubuntu
    `compiler-coverage-check`.
  - Docs:
    [`P0-3-compiler-static-coverage-and-golden.md`](./P0-3-compiler-static-coverage-and-golden.md)
    /
    [`../zh-CN/P0-3-compiler-static-coverage-and-golden.md`](../zh-CN/P0-3-compiler-static-coverage-and-golden.md).
  - **No** default compile / runtime semantics change; no JSR / npm publish.

### Fixed

- **P0-3 CI: golden unit test cross Deno / Bun / Node**
  - `tests/unit/compiler/golden.test.ts` drops `jsr:@std/path` /
    `Deno.readTextFile`; uses `@dreamer/runtime-adapter` `dirname` /
    `fromFileUrl` / `join` / `readTextFile`, matching existing unit tests.
    Assertions and coverage metrics unchanged.

### Added

- **P0-1: real-page profiling notes + Signal / Effect / For / insert benches in
  CI (non-breaking)**
  - Add `tests/bench/insert.bench.ts` (static text / Signal thunk / array
    children); fold existing `signal.bench.ts` (incl. Effect) and `for.bench.ts`
    into the gate.
  - `scripts/bench-baseline/`: `measure.mjs --write` → `bench-baseline.json`;
    `check.mjs` / `deno task bench:check` enforces **avgNs ≤ baseline +100%**
    (overridable); CI ubuntu `bench-check` uses `BENCH_BUDGET_PCT=300` for
    order-of-magnitude regressions with less flake.
  - Docs: [`P0-1-profiling-and-bench-ci.md`](./P0-1-profiling-and-bench-ci.md) /
    [`../zh-CN/P0-1-profiling-and-bench-ci.md`](../zh-CN/P0-1-profiling-and-bench-ci.md);
    optional local probe `scripts/profiling/local-probe-example.ts` (**not** in
    `src/` hot paths).
  - **No** runtime default-semantics change; no JSR / npm publish.

### Documentation

- **Analysis docs governance (P1-6, docs-only)**
  - Commit current
    [`../zh-CN/view-framework-analysis.md`](../zh-CN/view-framework-analysis.md)
    (v2.2.0 / 2026-11-03).
  - Add [`analysis-doc-status.md`](./analysis-doc-status.md) /
    [`../zh-CN/分析文档状态.md`](../zh-CN/分析文档状态.md): mark local
    gitignored `analysis/` v1 / early-architecture notes as obsolete / drifted;
    point to current analysis + README.
  - Watermark matching local `analysis/` files; refresh
    [`../zh-CN/3.0.0-规划分析.md`](../zh-CN/3.0.0-规划分析.md) links; Chinese /
    English README §25 entry points.
  - **No** runtime / export changes; no JSR / npm publish.

### Fixed

- **Size gate: slim `/form` entry (no budget loosen, no baseline bump)**
  - Keep Form `field(as)` / `messageFromSafeParse` glue; tighten `field` (shared
    `onChange`, omit default `"text"` literal, etc.) so `@dreamer/view/form`
    minify / gzip stay within baseline **+5%**.
  - Did **not** raise the `size:check` budget, disable the CI job, or refresh
    `bundle-size-baseline.json`; no JSR / npm publish.

### Added

- **Form checkbox / select / schema bridge (2.x additive)**
  - `field(name, { as? })`: optional `checkbox` / `select` / `textarea` /
    `number`; omit second arg for legacy text bindings.
  - Export `messageFromSafeParse` to map Zod-like `safeParse` results into
    `rules` messages (no schema runtime dependency).
  - Example `examples/src/views/form` covers checkbox / select / schema bridge;
    Chinese / English README §16 updated.
  - Unit tests for checkbox / select / `messageFromSafeParse`. **No** JSR / npm
    publish.

### Added

- **Bundle-size CI gate (2.x non-breaking)**
  - `scripts/size-baseline/check.mjs` + `deno task size:check`: compare a fresh
    measure to the committed `bundle-size-baseline.json`; each entry’s **minify
    / gzip(min)** must stay within **+5%** of baseline (`Math.ceil`); over limit
    → non-zero exit (CI / local preflight).
  - Override via `--budget-pct` or `SIZE_BUDGET_PCT`; intentional growth →
    `deno task size:baseline` and commit the refreshed JSON.
  - Baseline restamped to current sizes after Resource Abort (`b0c8786`).
  - CI: ubuntu `size-check` job. **No** runtime default behavior change; no JSR
    / npm publish.

### Added

- **Resource optional AbortSignal + inflight dedupe docs (2.x additive)**
  - Each `createResource` load passes `{ signal: AbortSignal }` as the fetcher’s
    second argument; source changes / `refetch` abort the previous load;
    optional third-arg `{ signal }` cancels on outer lifecycle (e.g. route
    leave). Omitting / ignoring `signal` keeps today’s default; abort does
    **not** set `error`.
  - Export `createInflightDedupe()` (share one in-flight Promise per key;
    **not** an HTTP cache).
  - Chinese / English README §11 updated; `resource-abort` unit tests added.

### Documentation

- **Docs-first subpath imports (2.x non-breaking)**
  - Chinese / English README getting-started examples now prefer
    `@dreamer/view/reactivity` / `/csr` / `/ssr` / `/router` / `/form` /
    `/resource` (and peers); the main entry is documented only as a
    **convenience barrel** with P0 size cost (minify ~43.5 KiB main vs ~10.5 KiB
    `/reactivity`).
  - Corrected outdated architecture note that claimed `/router` / `/csr` did not
    exist; synced `docs/en-US/README.md`.
  - In-repo `examples/` and `view-cli init` scaffolds switched to subpath
    imports; **no** runtime / export breaking changes.

### Added

- **P0 engineering baseline (bundle size / perf, non-breaking)**
  - `scripts/size-baseline/`: measure main entry vs subpaths (`reactivity` /
    `csr` / `ssr` / `router` / `form` / `resource`) raw / minify / gzip via this
    repo’s esbuild; run `node scripts/size-baseline/measure.mjs --write` or
    `deno task size:baseline`.
  - `scripts/size-baseline/bundle-size-baseline.json`,
    `docs/zh-CN/P0-bench-baseline.md`, `analysis/P0-基线-体积与性能.md`
    (gitignored working copy) / `docs/zh-CN/P0-基线-体积与性能.md` +
    `docs/en-US/P0-baseline-bundle-and-perf.md` (committed): reproducible
    numbers and the single recommended next 2.x non-breaking step (docs-first
    subpath imports).
  - `deno task size:baseline` / `bench:baseline` task entry points.

### Notes

- **No runtime / API behavior change**; no JSR / npm publish; reactive core
  untouched.
- Real-page Effect / DOM op counts: see the report’s “how to measure” section —
  this knife does not add counters to the core.

---

### Intentionally out of scope

- **Product progressive / chunked hydration**, **default interruptible batch +
  priority scheduler unification**, **per-request concurrent SSR isolation
  (ALS)**: still HOLD / no default time-slicing.
- **Virtual lists in core**, **reactive-core rewrite**.
- Campaign already landed further compiler staticization, main-entry slim
  (P2-1), and stricter hydration defaults (P2-3); the older SKIP bullets above
  are obsolete.

## [2.2.0] - 2026-07-23

### Added

- **Node.js 22+ compatibility** — `@dreamer/view` now runs on Deno 2.9+, Bun
  1.3+, and Node.js 22+ with zero source changes to core
  runtime/compiler/reactivity.
  - `package.json`: `engines.node >= 22`, `test:node` script via tsx.
  - `test-node.mjs`: Node test runner — runs each file in the main process (no
    `--test` fork/IPC), avoiding the "Unable to deserialize cloned data" bug
    when tests write to stdout. E2E and Deno-only integration tests excluded.
  - `tsconfig.json`: Bundler module resolution + `dom` lib for cross-runtime
    type consistency.
  - CI: 9-job matrix (3 Deno v2.9 + 3 Bun + 3 Node 22, no Chromium).
- **CLI Node support**: `upgrade` command uses `npx jsr run` on Node; `update`
  command uses `npm update` on Node. `getRuntime()` no longer throws for Node.

### Changed

- **deno.json**: bumped all `@dreamer/*` deps to Node-compatible versions
  (runtime-adapter ^1.2.2, i18n ^1.1.2, console ^1.1.0, esbuild ^1.3.0, etc.);
  added `deno.ns` to `compilerOptions.lib` to retain `import.meta.main` when
  `nodeModulesDir: "auto"` loads `@types/node`; `minimumDependencyAge: "0"`.
- **publish.yml**: removed `deno check` gate (JSR publish uses `--no-check`
  internally); bumped Deno to v2.9.

### Tests

- **Deno** unit+integration **394** / **Bun** **326** / **Node.js 22** **65/65
  files** — 0 failed on all three runtimes.
- Excluded `tests/integration/dweb-import-ssr.test.ts` from Node CI (spawns a
  Deno subprocess dependent on the dweb project's `deno.json`).

---

## [2.1.0] - 2026-07-22

### Added

- **Optional subpaths** (tree-shake friendly; main barrel still re-exports
  everything):
  - `@dreamer/view/reactivity` — Signal / Effect / Memo / Owner / Store /
    Context
  - `@dreamer/view/scheduler` — `batch` / priority scheduler
  - `@dreamer/view/router` — `createRouter` / `Link` / …
  - `@dreamer/view/form` — `createForm`
  - `@dreamer/view/resource` — `createResource`
  - `@dreamer/view/control-flow` — `Show` / `For` / `Switch` / `ErrorBoundary` /
    …
  - `@dreamer/view/csr` — CSR bundle (signal + mount/hydrate + control-flow +
    Suspense; no SSR/router)
- **`HydrateOptions`** (3rd arg may still be a bindings array, or an options
  object — **backward compatible**):
  - `bindings` / `warnMismatch` / `onMismatch`
  - **`mismatchMode`**: `continue` (default) | `assert` | `remount`
  - `getHydrationMismatches()` for diagnostics
- **`package.json` `sideEffects: false`** for bundler tree-shaking.

### Changed

- **Compiler**: non-reactive component props no longer wrapped in `() => …`;
  static `&&` / `||` fold into templates.
- **Docs**: EN/ZH README subpath tables and recommended fine-grained imports.

### Tests

- Added `subpaths`, hydration assert/remount, compiler logical-and/or cases.
- **Deno** unit+integration **394** / **Bun** unit+integration **326**, 0
  failed.

### Notes

- **No breaking changes**: existing `import { … } from "@dreamer/view"` and
  `hydrate(fn, el, bindings[])` keep working.
- Removing main-barrel re-exports is a future **3.0** topic, not this release.

---

## [2.0.6] - 2026-07-22

### Security

- **`setProperty` / URL props**: `href` / `src` / `action` (and related) go
  through `sanitizeUrl`; blocks `javascript:` / `vbscript:` / `data:text/html`
  (including zero-width and whitespace obfuscation).
- **Event handlers**: functions only; string handlers like `onClick="..."` are
  ignored.
- **`on*` detection**: third character must be uppercase (`onClick`), so
  attributes such as `open` / `once` are not treated as events.
- **Inline `style`**: strips `expression(` / `javascript:`.
- **Props**: direct `innerHTML` / `outerHTML` via props is rejected (console
  warn).

### Changed (perf / slim — public API unchanged)

- **Keyed `For` reorder**: **LIS**-based minimal moves from current DOM order;
  no-op when order is already correct; safe full fallback if needed.
- **`insert`**: dedicated Signal effect fast path; array path uses shared
  `isDomNode`.
- **escape / SSR**: single-pass `escapeForText` / `escapeForAttr`; `ssr-dom`
  reuses shared escape helpers.
- **Compiler**: wider static lifting (`void`, `typeof` literals, `satisfies`, …)
  so more props land in templates with fewer Effects; shared
  `isStaticExpression`.
- **Deps**: align `@dreamer/runtime-adapter` ^1.1.0, `@dreamer/test` ^1.1.10,
  etc.

### Tests / tooling

- Bun: `bunfig.toml` preloads `tests/unit/dom-setup.ts` by default (matches
  `package.json` test script; avoids missing DOM under isolation).
- Added coverage: For reverse/shuffle + mid-insert, props security, escape URL
  obfuscation, compiler `typeof`/`void`, `for.bench.ts`, etc.
- **Deno** unit+integration **384** / **Bun** unit+integration **317**, 0
  failed.

### Notes

- **No** public API / `exports` breaking changes; intentional **patch**.
- Tree-shake subpaths shipped in **2.1.0**.

---

## [2.0.5] - 2026-07-10

### Fixed

- **SSR pseudo-DOM (no browser `document` on Deno/Bun)**: `SsrElement` now
  implements **`hasAttribute`** / **`toggleAttribute`**; `style` supports
  **`removeProperty` / `setProperty` / `getPropertyValue`**; **`id`**
  getter/setter. Fixes dweb hybrid SSR crashing with
  `TypeError: el.hasAttribute is not a function` when props are `null` /
  `undefined`.
- **`setProperty`**: attribute branch falls back to `getAttribute` when
  `hasAttribute` is missing.

### Changed (SSR DOM completeness)

- Node: `nodeName`, `parentElement`, `isConnected`, `contains`, `lastChild`, …
- Element: `classList`, `dataset`, `matches`/`closest`, `querySelector(All)`,
  `append`/`prepend`/`before`/`after`/`replaceWith`, common reflected props.
- Document: lazy `head`/`body`, `querySelector(All)`, `importNode`.
- Simple selectors: tag/`#id`/`.class`/`[attr]`/descendant/comma.

### Tests

- `tests/unit/runtime/ssr-dom-element-api.test.ts` (Element API +
  `renderToString` + classList/matches/query/meta).

---

## [2.0.4] - 2026-07-10

### Added

- **Router SSR**: `CreateRouterOptions.url` / `ssr`, `parseRouterUrl`,
  `matchRoute`; `renderRouterToString` on `@dreamer/view/ssr` for isomorphic
  route HTML.
- **Router render**: synchronous page components with `params`/`query` props no
  longer fall through to async Resource (empty SSR HTML).
- **Compiler**: wider static expression lifting (ternary, template literals,
  `as` / non-null); module-level `walk` path constants (`_path$N`); fewer
  unnecessary Effects for clearly static props.
- **Controlled inputs**: IME composition guards; string-normalized `value`
  compare; best-effort selection restore when a write is required.
- **Bench**: `tests/bench/signal.bench.ts` and `deno task bench`.
- **Tests**: router SSR suite, focus/IME cases, escape utils, For keyed no-shell
  cases, static compiler cases.

### Changed

- **For + key**: comment range anchors instead of `span[data-view-for-keyed]`
  shells; skip DOM reorder when order already correct; track item only so pure
  reorders reuse nodes.
- **Signal**: anonymous signals skip global registry in production; register
  under `VIEW_DEV` for HMR state continuity.
- **Store**: anonymous ids without `Error().stack`; `Object.is` on proxy set.
- **Runtime micro-opts**: mount clear via `textContent` where safe; template
  SSR/client caches (bounded LRU); className/cssText same-value skip; priority
  drain buffer; `pathToParts` without extra filter; form error-map init; SSR
  `stringify` fewer allocations; `cleanNode` / list loops without forEach
  spreads where safe.
- **Docs**: zh-CN / en-US `TEST_REPORT.md` refreshed (Deno unit+integration 359
  passed).

### Fixed

- **Focus loss**: number Signal vs DOM string `value` no longer forces
  reassignment every keystroke; composition periods do not clobber input value.

---

## [2.0.3] - 2026-07-06

### Changed

- **Dependencies**: bump `@dreamer/esbuild` from `^1.1.9` to `^1.2.0` in
  `deno.json` and `package.json` (jsr: runtime fallback + dynamic `import()`
  cache coverage).

### Added

- **Reactivity (`signal.ts`)**: `hasObservers` flag on `Observer` replaces
  runtime `"observers" in` checks in `notify` / `notifyCheck`, avoiding
  prototype-chain traversal overhead.
- **Reactivity (`signal.ts`)**: `cleanupObserver` now clears cross-references on
  `Subscription` nodes (source/observer/prev/next pointers) to aid GC.
- **Reactivity (`owner.ts`)**: `adoptChild` uses a backing `Set` for O(1)
  contains-check instead of `Array.includes` O(n); `cleanNode` syncs the Set on
  removal.
- **Scheduler (`batch.ts`)**: `runPendingSlice` swaps the pending array in place
  instead of `[...core.pending]` spread, avoiding a new array allocation per
  flush.
- **Tests**: `cycle-detection`, `signal-optimization`, `insert-reactive` unit
  tests added.

### Fixed

- **Reactivity (`effect.ts`, `memo.ts`)**: Memo upstream detection changed from
  `"run" in sub.source` to `typeof run === 'function'`, avoiding false positives
  when non-Memo sources happen to have a `run` property.

---

## [2.0.2] - 2026-04-18

### Changed

- **Dependencies**: bump JSR ranges in `deno.json` — `@dreamer/server` to
  `^1.1.2`, `@dreamer/test` to `^1.1.3`, `@dreamer/plugins` to `^1.1.0`; align
  `package.json` npm aliases to the same.
- **Examples**: bump `@dreamer/plugins` to `^1.1.0` and `@dreamer/esbuild` to
  `^1.1.6` in `examples/package.json` and `examples/deno.json`.

## [2.0.1] - 2026-04-10

### Added

- **`RefObject<T>`** type: ref object with required **`current`** (initial
  `null`); **`createRef`** now returns **`RefObject<T>`** (narrowing-friendly).
- **`MaybeAccessor<T>`** and **`readAccessor`**: control-flow props can be a
  plain value, a zero-arg getter, or a **`createSignal`** tuple getter; used by
  **`Show`**, **`For`**, **`Index`**, **`Match`**, and
  **`ErrorBoundary.resetKeys`**.
- **`isSignal`**, **`readAccessor`**, **`unwrap`** exported from the main
  package (alongside existing runtime use) for libraries that mirror `insert`’s
  signal/function rules.
- **`createRef`** and **`getDocument`** re-exported from
  **`@dreamer/view/jsx-runtime`** next to **`jsx`**, so JSX-only bundles can use
  ref objects without importing the full barrel.
- **`createRef` / `getDocument` JSDoc** and **`mod.ts`** architecture notes
  updated.

### Fixed

- **`insert` (arrays)**: insert array children **directly under the parent**
  instead of staging in a **DocumentFragment** that becomes empty once moved to
  the document—effects no longer target a detached fragment (fixes multi-line /
  multi-node cases such as password fields).
- **Array blocks**: trailing **`<!--view:array-end-->`** comment anchor plus
  **`WeakMap`** bookkeeping so reactive re-runs remove/replace the whole
  segment; documents **`display:contents` shell** anti-pattern for Tailwind
  **`space-y-*`** / **`:first-child`**; special path for **`<details>`** so
  **`summary`** stays the first element child (valid content model).
- **Delegated events**: **`onMouseEnter`**, **`onMouseLeave`**,
  **`onPointerEnter`**, **`onPointerLeave`** use **direct `addEventListener`**
  on the element (these events do not bubble to `document`).
- **DOM props**: **`id`**, **`name`**, **`for`**, etc.—when the prop is
  **`undefined`** or **`null`**, remove the attribute instead of coercing to the
  literal string **`"undefined"`** (label association and form semantics).

### Changed

- **`ViewRefObject`**: documented as the loose shape (`current` optional);
  **`RefObject`** is the strict **`createRef`** return type.

### Tests

- More **unit coverage** for **`insert`** (arrays, **`<details>`**), **`props`**
  (non-bubbling handlers, attribute removal), **`dom` / refs**, and
  **control-flow** **`MaybeAccessor`** behaviour.

## [2.0.0] - 2026-04-06

This release establishes **2.0.0** as the documented baseline. The sections
below summarize **what the framework provides** (features and public surface),
not a delta from prior versions.

### Reactivity and state

- **Signals** with multiple ergonomic styles: `.value`, call form `s()` /
  `s(x)`, and tuple destructuring `const [get, set] = createSignal(initial)` on
  the same return type; optional named signals for debugging/HMR.
- **Effects**: `createEffect`, `createRenderEffect` (sync-biased, used for
  reactive DOM props), dependency tracking and cleanup via Owner.
- **Memoization**: `createMemo` and `memo` alias.
- **Batching and scheduling**: `batch`, `untrack`, priority and
  microtask-friendly flushing (`scheduler/batch`, `scheduler/priority`).
- **Lifecycle and errors**: `onMount`, `onCleanup`, `onError`, `catchError`,
  integration with ErrorBoundary and Owner propagation.
- **Deferred / transitions**: `createDeferred`, `useTransition`,
  `startTransition`.
- **Selectors**: `createSelector` for keyed list selection without full
  recomputation.
- **Context**: `createContext`, `Provider`, `useContext` (transparent Provider,
  no extra Owner).
- **Store**: deep reactive proxy, `setState`, `produce`, `reconcile`, optional
  named singletons and **persist** hooks (`key`, `storage`, `serialize` /
  `deserialize`); array-root stores with dedicated update paths.

### Runtime and DOM

- **No virtual DOM**: JSX returns thunks;
  **`insert(parent, value, current?, before?)`** drives fine-grained DOM updates
  and effect subscriptions.
- **`template` / `walk`**: static HTML cloning and path addressing for compiler
  output and advanced use.
- **Props**: `setProperty`, `spread`, `setAttribute`; delegated events and
  controlled inputs; `getDocument`, `createRef` for safe document access and
  refs.
- **Mounting**: `mount` (clears container, removes `data-view-cloak`) and
  `hydrate` with optional compiler **binding map**; `createRoot` + manual
  `insert` for full disposal control.

### Control flow and async UI

- **Components**: `Show`, `For`, `Index`, `Switch` / `Match`, `Dynamic`, `lazy`
  with `Suspense`.
- **Async data**: `Suspense`, `createResource` (source + fetcher overloads),
  loading/error/mutate/refetch; registration with Suspense boundaries including
  after ErrorBoundary recovery.
- **Errors**: `ErrorBoundary` with fallback renderers, `reset`, and `resetKeys`.
- **Portals**: declarative **`Portal`** and imperative **`createPortal`** (also
  available from `@dreamer/view/portal`).

### Router, config, and CLI

- **SPA router**: `createRouter`, `mountWithRouter`, `Link`, `useRouter`,
  `navigate` / `replace`, dynamic segments, splats, `beforeEach`, basePath,
  scroll behavior, optional same-origin link interception, `router.render()` for
  layout composition.
- **File-based workflow** (via `view-cli init`): `view.config.ts`, `src/views/`
  conventions (`_app`, `_layout`, `_loading`, `_404`, `_error`), generated
  `src/router/routers.tsx` from filesystem scan, `routePath` / `metadata` /
  `inheritLayout` / `loading` extraction without JSX-capable dynamic import in
  scanners.
- **Server-side helpers**: `loadViewConfig`, layout chain resolution,
  `generateRoutersFile`, `createApp`, dev/prod server and build orchestration
  (see `server/core`).
- **Global CLI**:
  `view-cli init | dev | build | start | upgrade | update |
  version` after
  `deno run -A jsr:@dreamer/view/setup`; built-in **i18n** strings for CLI and
  framework messages.
- **CSR client build mapping**: `toClientConfig` forwards `view.config`
  **`build`** **`sourcemap`** (**`boolean` or object**) to
  **`ClientConfig.sourcemap`** for `@dreamer/esbuild`; **`bundle.sourcemap`** is
  set only for booleans or the default, so object-shaped map options are not
  collapsed to **`true`** in production builds (dev still forces sourcemaps for
  HMR).

### Forms

- **`createForm`**: controlled fields via `field(name)` (`value` + `onInput`),
  optional `rules`, `validate` / `validateField`, `validateOn` (`submit` /
  `change` / `blur`), `handleSubmit`, `reset`, Store-backed `data` / `errors`,
  `produce` for immutable-style updates.

### Compiler, optimization, and SSR

- **`@dreamer/view/compiler`**: `compileSource`, `transformJSX`, options for DOM
  vs SSR codegen, hydration markers, HMR proxy injection, analyzer and path-gen
  utilities, directive transforms.
- **`@dreamer/view/optimize`**: `optimize` for shrinking `template("…")`
  literals and `createOptimizePlugin` for esbuild pipelines.
- **`@dreamer/view/ssr`**: `renderToString`, `renderToStringAsync`,
  `renderToStream`, `generateHydrationScript`, minimal SSR `document` install
  with scoped enter/leave, `queueSsrAsyncTask` serialization,
  `registerSSRPromise` for async flush, `isServer` and related helpers.

### Developer experience

- **HMR**: `createHMRProxy` for state-preserving hot replacement when `VIEW_DEV`
  is set (typically wired by CLI/compiler).
- **JSX runtime**: `jsx` / `jsxs` / `Fragment` and dev runtime entry aligned
  with Bun/Deno JSX pipelines (`jsxDEV` where required).
- **Types**: `@dreamer/view/types` for shared public types (`VNode`,
  `JSXRenderable`, etc.).

### Published subpaths (JSR `deno.json`)

`"."`, `./types`, `./cli`, `./setup`, `./jsx-runtime`, `./jsx-dev-runtime`,
`./portal`, `./compiler`, `./optimize`, `./ssr` — all capabilities above are
reachable from the **main** entry unless noted as a dedicated subpath.

### Breaking changes

- **npm `package.json` `exports`**: Removed `./csr` and `./hybrid` (aliases to
  the main entry). Use the main package export. Added `./portal` to match JSR.
