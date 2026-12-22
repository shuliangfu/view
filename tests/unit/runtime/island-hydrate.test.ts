import "../dom-setup.ts";
import { describe, expect, it } from "@dreamer/test";
import { createSignal, hydrate, Island } from "@dreamer/view";
import { renderToString } from "@dreamer/view/ssr";

function flushMicrotasks(): Promise<void> {
  return Promise.resolve().then(() => Promise.resolve());
}

describe("hydrate when + Island", () => {
  it("省略 when 时仍在调用里立刻执行", () => {
    const root = document.createElement("div");
    let ran = false;
    const dispose = hydrate(
      () => {
        ran = true;
        return document.createTextNode("now");
      },
      root,
      { mismatchMode: "continue" },
    );
    expect(ran).toBe(true);
    expect(root.textContent).toContain("now");
    dispose();
  });

  it("when=interaction 在第一次按键或指针之前不跑 fn", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    let ran = false;
    const dispose = hydrate(
      () => {
        ran = true;
        return document.createTextNode("later");
      },
      root,
      { when: "interaction", mismatchMode: "continue" },
    );
    expect(ran).toBe(false);
    root.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(ran).toBe(true);
    expect(root.textContent).toContain("later");
    dispose();
    root.remove();
  });

  it("dispose 会取消尚未触发的 interaction", () => {
    const root = document.createElement("div");
    let ran = false;
    const dispose = hydrate(
      () => {
        ran = true;
      },
      root,
      { when: "interaction", mismatchMode: "continue" },
    );
    dispose();
    root.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(ran).toBe(false);
  });

  it("when=idle 在空闲回调里执行", () => {
    const root = document.createElement("div");
    let ran = false;
    const g = globalThis as {
      requestIdleCallback?: (cb: () => void) => number;
    };
    const prev = g.requestIdleCallback;
    let queued: (() => void) | null = null;
    g.requestIdleCallback = (cb) => {
      queued = cb;
      return 1;
    };
    try {
      const dispose = hydrate(
        () => {
          ran = true;
          return document.createTextNode("idle");
        },
        root,
        { when: "idle", mismatchMode: "continue" },
      );
      expect(ran).toBe(false);
      queued!();
      expect(ran).toBe(true);
      expect(root.textContent).toContain("idle");
      dispose();
    } finally {
      if (prev) g.requestIdleCallback = prev;
      else delete g.requestIdleCallback;
    }
  });

  it("when=visible 进入视口后执行", async () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    let ran = false;
    const g = globalThis as { IntersectionObserver?: unknown };
    const prev = g.IntersectionObserver;
    class FakeIO {
      private cb: (entries: { isIntersecting: boolean }[]) => void;
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        this.cb = cb;
      }
      observe(): void {
        this.cb([{ isIntersecting: true }]);
      }
      disconnect(): void {}
    }
    g.IntersectionObserver = FakeIO;
    try {
      const dispose = hydrate(
        () => {
          ran = true;
          return document.createTextNode("seen");
        },
        root,
        { when: "visible", mismatchMode: "continue" },
      );
      expect(ran).toBe(false);
      await flushMicrotasks();
      expect(ran).toBe(true);
      expect(root.textContent).toContain("seen");
      dispose();
    } finally {
      if (prev) g.IntersectionObserver = prev;
      else delete g.IntersectionObserver;
      root.remove();
    }
  });

  it("Island 在 interaction 之前保留服务端 HTML，唤醒后才挂上客户端事件", () => {
    let clicks = 0;
    const view = () =>
      Island({
        when: "interaction",
        children: () => {
          const n = createSignal(0);
          const btn = document.createElement("button");
          btn.id = "client";
          btn.textContent = `n=${n()}`;
          btn.addEventListener("click", () => {
            n.set(n() + 1);
            clicks++;
            btn.textContent = `n=${n()}`;
          });
          return btn;
        },
      });

    const html = renderToString(view);
    expect(html).toContain("data-view-island");
    expect(html).toContain("<button");
    expect(html).toContain('data-view-when="interaction"');

    const root = document.createElement("div");
    root.innerHTML = html;
    document.body.appendChild(root);
    const dispose = hydrate(view, root, { mismatchMode: "continue" });

    const serverBtn = root.querySelector("button");
    expect(serverBtn).not.toBeNull();
    expect(serverBtn!.textContent).toBe("n=0");
    serverBtn!.click();
    expect(clicks).toBe(0);

    root.querySelector("[data-view-island]")!.dispatchEvent(
      new Event("pointerdown", { bubbles: true }),
    );
    const clientBtn = root.querySelector("#client") as HTMLButtonElement;
    expect(clientBtn).not.toBeNull();
    expect(clientBtn.textContent).toBe("n=0");
    clientBtn.click();
    expect(clicks).toBe(1);
    expect(clientBtn.textContent).toBe("n=1");
    dispose();
    root.remove();
  });

  it("兄弟岛各自计时：idle 醒来时 interaction 岛仍是服务端 HTML", () => {
    const g = globalThis as {
      requestIdleCallback?: (cb: () => void) => number;
    };
    const prev = g.requestIdleCallback;
    let queued: (() => void) | null = null;
    g.requestIdleCallback = (cb) => {
      queued = cb;
      return 1;
    };
    try {
      let idleRuns = 0;
      let hitRuns = 0;
      const view = () => [
        Island({
          when: "idle",
          children: () => {
            idleRuns++;
            const el = document.createElement("span");
            el.id = "idle-client";
            el.textContent = "idle-on";
            return el;
          },
        }),
        Island({
          when: "interaction",
          children: () => {
            hitRuns++;
            const el = document.createElement("span");
            el.id = "hit-client";
            el.textContent = "hit-on";
            return el;
          },
        }),
      ];
      const html = renderToString(view);
      idleRuns = 0;
      hitRuns = 0;
      const root = document.createElement("div");
      root.innerHTML = html;
      document.body.appendChild(root);
      const dispose = hydrate(view, root, { mismatchMode: "continue" });
      expect(idleRuns).toBe(0);
      expect(hitRuns).toBe(0);
      queued!();
      expect(idleRuns).toBe(1);
      expect(hitRuns).toBe(0);
      expect(root.querySelector("#idle-client")?.textContent).toBe("idle-on");
      dispose();
      root.remove();
    } finally {
      if (prev) g.requestIdleCallback = prev;
      else delete g.requestIdleCallback;
    }
  });
});
