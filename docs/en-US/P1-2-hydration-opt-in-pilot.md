# P1-2: Hydration quality opt-in pilot (`mismatchMode` · 2.x additive)

> **Superseded for defaults:** as of **3.0** (`R1`/`R3`), omitting
> `mismatchMode` is no longer `continue` — see
> [`MIGRATION-3.0.md`](./MIGRATION-3.0.md). This P1-2 page remains the 2.x
> opt-in pilot record.
>
> **Reading note (2026-11-05):** §§1–4 tables/examples below still describe the
> **2.x “default continue”** snapshot. Current behavior is
> `resolveMismatchMode` + [`MIGRATION-3.0.md`](./MIGRATION-3.0.md) / README
> §6.2: omit → **DEV `assert` / prod `remount`**; 2.x tolerance requires
> explicit `mismatchMode: "continue"`.

| Item             | Value                                                                                                                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package          | `@dreamer/view` **v2.2.0** (`dev`)                                                                                                                                                                                                            |
| Nature           | **Docs + testable light opt-in**: document the three `mismatchMode` values and recommended usage; lock default **`continue`** with tests; examples `/runtime` pilot                                                                           |
| **Out of scope** | Changing the production default (must stay **`continue`**); removing APIs; this knife does not ship progressive hydration (`when` / `Island` landed later, see §3); 3.0 stricter defaults; JSR/npm; relaxing size / consumer-bundle baselines |
| Code touch       | `src/csr.ts` (additive `HydrationMismatchMode` / `resolveMismatchMode` exports); `tests/unit/runtime/hydration.test.ts`; `examples/src/views/runtime/index.tsx`                                                                               |
| Related          | [`../zh-CN/view-framework-analysis.md`](../zh-CN/view-framework-analysis.md) · [`../zh-CN/3.0.0-规划分析.md`](../zh-CN/3.0.0-规划分析.md) · [`P1-1-main-entry-deprecation-preview.md`](./P1-1-main-entry-deprecation-preview.md)              |
| ZH               | [`../zh-CN/P1-2-hydration-opt-in-pilot.md`](../zh-CN/P1-2-hydration-opt-in-pilot.md)                                                                                                                                                          |

---

## 1. API today (already shipped · default unchanged)

`hydrate(fn, container, bindingsOrOptions)` accepts either:

1. Legacy: `[number[], string][]` binding table; or
2. A **`HydrateOptions`** object (additive):

| Field                                  | Meaning                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `bindings`                             | Compiler binding table (same as the array form)                           |
| `mismatchMode`                         | `"continue"` (**default**) / `"assert"` / `"remount"`                     |
| `warnMismatch`                         | `console.warn` on binding failure; defaults with `VIEW_DEV`               |
| `onMismatch`                           | Per-mismatch callback (telemetry)                                         |
| `assertMismatch` / `remountOnMismatch` | **Deprecated** boolean aliases; **`mismatchMode` wins** when both are set |

Resolver: `resolveMismatchMode(options)` (from `/csr` or the main entry).
Diagnostics: `getHydrationMismatches()`.

Implementation: `src/runtime/hydration.ts` + `hydrate` in
`src/runtime/browser.ts`.

---

## 2. Modes and recommended usage

| Mode                     | Behavior                                                                                     | Use when                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **`continue` (default)** | Record mismatches; missing bindings create client nodes; **do not abort**; keep SSR children | Production hybrid / tolerate mild drift; **do not change the 2.x default** |
| **`assert`**             | Throw when any mismatch exists                                                               | CI / strict local gates / canaries — pass **explicitly**                   |
| **`remount`**            | Drop the binding table, **clear the container**, CSR-`mount` semantics                       | Prefer a clean remount over a half-broken tree — pass **explicitly**       |

### Opt-in examples

```ts
import { hydrate } from "@dreamer/view/csr";

// Production default: omit mismatchMode ≡ continue (this knife does not change that)
hydrate(() => <App />, root, { bindings });

// CI / strict:
hydrate(() => <App />, root, {
  bindings,
  mismatchMode: "assert",
  warnMismatch: false,
});

// Mismatch → full CSR remount:
hydrate(() => <App />, root, { bindings, mismatchMode: "remount" });
```

**Do not** flip the library default to `assert` / `remount` in 2.x (3.0
candidate; planning memo R1).

---

## 3. Progressive / chunked hydration

This 2.x pilot only added `mismatchMode`. The runtime later gained
`hydrate(fn, el, { when })` (`idle` / `visible` / `interaction`; omitted still
runs immediately) and `Island`, which claims `[data-view-island]` and `mount`s
that subtree when `when` arrives. There is no directory-based island bundler.

---

## 4. Conventions

| Item                                            | Rule                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| Default `resolveMismatchMode(undefined)` / `{}` | Must be **`continue`** (locked by tests)                                             |
| `/csr` exports                                  | Additive `HydrationMismatchMode` + `resolveMismatchMode`; existing symbols unchanged |
| Size gates                                      | **Do not** change baseline JSON bytes                                                |
| Publish                                         | No JSR / npm                                                                         |

Verification: full Deno suite + Bun / Node / `size:check` /
`consumer:bundle:check` per repo habit.

---

## 5. Related

- README §6 / §6.2 (root / zh / en)
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md)
- 3.0 stricter-default memo:
  [`../zh-CN/3.0.0-规划分析.md`](../zh-CN/3.0.0-规划分析.md) R1
