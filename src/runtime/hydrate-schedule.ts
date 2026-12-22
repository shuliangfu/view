/**
 * 水合时机。`load` 与省略相同，在当前调用里立刻执行。
 * `idle` 等浏览器空闲（没有 `requestIdleCallback` 时用微任务）。
 * `visible` 等根节点进入视口（没有 `IntersectionObserver` 时退回 `idle`）。
 * `interaction` 等该节点上第一次 `pointerdown` 或 `keydown`。
 */
export type HydrateWhen = "load" | "idle" | "visible" | "interaction";

const WHENS: ReadonlySet<string> = new Set([
  "load",
  "idle",
  "visible",
  "interaction",
]);

/** 非法值回到 `load`，避免拼写错误把整页交互永远推迟。 */
export function normalizeHydrateWhen(value: unknown): HydrateWhen {
  if (typeof value === "string" && WHENS.has(value)) {
    return value as HydrateWhen;
  }
  return "load";
}

/**
 * 在 `when` 到达时调用 `run` 一次。返回取消函数；已经执行过则取消为空操作。
 * `visible` 的观察延后到微任务，好让调用方先把节点插进文档。
 */
export function scheduleWhen(
  when: HydrateWhen,
  target: Node,
  run: () => void,
): () => void {
  if (when === "load") {
    run();
    return () => {};
  }

  let done = false;
  let cleanup = () => {};
  const once = () => {
    if (done) return;
    done = true;
    cleanup();
    run();
  };

  if (when === "idle") {
    cleanup = armIdle(once);
    return () => {
      if (done) return;
      done = true;
      cleanup();
    };
  }

  if (when === "visible") {
    const IO = (globalThis as {
      IntersectionObserver?: typeof IntersectionObserver;
    }).IntersectionObserver;
    if (typeof IO !== "function" || target.nodeType !== 1) {
      return scheduleWhen("idle", target, run);
    }
    let observer: IntersectionObserver | null = null;
    let alive = true;
    const start = () => {
      if (!alive || done) return;
      observer = new IO((entries) => {
        for (let i = 0; i < entries.length; i++) {
          if (entries[i]!.isIntersecting) {
            once();
            return;
          }
        }
      });
      observer.observe(target as Element);
    };
    queueMicrotask(start);
    return () => {
      alive = false;
      if (done) return;
      done = true;
      observer?.disconnect();
    };
  }

  const el = target.nodeType === 1 ? target as Element : target.parentElement;
  if (!el) return scheduleWhen("idle", target, run);
  const opts: AddEventListenerOptions = { capture: true };
  el.addEventListener("pointerdown", once, opts);
  el.addEventListener("keydown", once, opts);
  return () => {
    if (done) return;
    done = true;
    el.removeEventListener("pointerdown", once, opts);
    el.removeEventListener("keydown", once, opts);
  };
}

function armIdle(once: () => void): () => void {
  const g = globalThis as {
    requestIdleCallback?: (cb: () => void) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof g.requestIdleCallback === "function") {
    const id = g.requestIdleCallback(() => once());
    return () => g.cancelIdleCallback?.(id);
  }
  let alive = true;
  queueMicrotask(() => {
    if (alive) once();
  });
  return () => {
    alive = false;
  };
}
