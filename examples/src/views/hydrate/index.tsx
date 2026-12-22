/**
 * @module views/hydrate
 * @description 岛屿与渐进水合。示例站本身是 CSR mount，Island 只有包在 hydrate 里才会推迟。
 */
import {
  createEffect,
  createSignal,
  onCleanup,
} from "@dreamer/view/reactivity";
import {
  hydrate,
  type HydrateWhen,
  Island,
  stopHydration,
} from "@dreamer/view/csr";
import { renderToString } from "@dreamer/view/ssr";

export const metadata = {
  title: "岛屿与渐进水合",
  group: "示例",
};

const WHEN_OPTIONS: {
  when: HydrateWhen;
  hint: string;
}[] = [
  { when: "load", hint: "调用 hydrate 时立刻跑" },
  { when: "idle", hint: "等浏览器空闲" },
  { when: "visible", hint: "滚进下面的视口才跑" },
  { when: "interaction", hint: "在宿主里按下才跑" },
];

export default function HydrateDemo() {
  const [activeWhen, setActiveWhen] = createSignal<HydrateWhen | "">("");
  const [whenStatus, setWhenStatus] = createSignal(
    "先选一个时机。上面两个宿主对应 load、idle、interaction；visible 的宿主在滚动框下沿。",
  );
  const [islandStatus, setIslandStatus] = createSignal("正在生成服务端 HTML…");
  const [islandHtml, setIslandHtml] = createSignal("");
  const [islandClicks, setIslandClicks] = createSignal(0);
  let whenDispose: (() => void) | null = null;
  let islandDispose: (() => void) | null = null;

  /**
   * 三块都是岛，水合时按文档顺序认领已有节点。
   * 普通静态节点不会被认领，继续插入会在宿主里留一份服务端副本。
   */
  const shellAndIslands = () => {
    const [n, setN] = createSignal(0);
    return [
      <Island
        when="load"
        class="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-600 dark:bg-slate-900"
      >
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          岛 · load
        </p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          父级水合到这里就画上，不用再等。
        </p>
      </Island>,
      <Island
        when="idle"
        class="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-950/20"
      >
        <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
          岛 · idle
        </p>
        <p className="mt-1 text-sm font-bold text-indigo-700 dark:text-indigo-200">
          idle 岛：浏览器空闲后才换成这句客户端文案。
        </p>
      </Island>,
      <Island
        when="interaction"
        class="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/20"
      >
        <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-300">
          岛 · interaction
        </p>
        <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">
          第一次按下只唤醒。唤醒后再点按钮才 +1。
        </p>
        <button
          type="button"
          id="island-client-btn"
          className="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-amber-500 active:scale-95"
          onClick={() => {
            setN(n() + 1);
            setIslandClicks((clicks: number) => clicks + 1);
          }}
        >
          {() => `点我 +1（当前 ${n()}）`}
        </button>
      </Island>,
    ];
  };

  const runWhen = (when: HydrateWhen) => {
    const hostId = when === "visible" ? "when-visible-host" : "when-host";
    const host = document.getElementById(hostId);
    if (!host) {
      setWhenStatus(`找不到 #${hostId}`);
      return;
    }
    setActiveWhen(when);
    whenDispose?.();
    whenDispose = null;
    stopHydration();
    host.replaceChildren();
    const marker = document.createElement("p");
    marker.className = "text-sm text-slate-500";
    marker.textContent = `服务端占位还在。when=${when}，fn 还没跑。`;
    host.appendChild(marker);
    if (when === "visible") {
      setWhenStatus("已安排 visible。把下面的框滚到「visible 宿主」露出来。");
    } else if (when === "interaction") {
      setWhenStatus(
        "已安排 interaction。在上面的宿主里按下指针或键盘，fn 才会跑。",
      );
    } else if (when === "idle") {
      setWhenStatus("已安排 idle。浏览器空闲后会跑 fn。");
    } else {
      setWhenStatus("load：hydrate 返回前 fn 已经跑完。");
    }
    let ran = false;
    whenDispose = hydrate(
      () => {
        ran = true;
        host.replaceChildren();
        const el = document.createElement("p");
        el.className =
          "text-sm font-bold text-emerald-700 dark:text-emerald-400";
        el.textContent = `fn 已执行（${when}）`;
        setWhenStatus(`fn 已执行（${when}）`);
        return el;
      },
      host,
      { when, mismatchMode: "continue" },
    );
    if (ran) setWhenStatus(`fn 已执行（${when}）`);
  };

  const runIslands = () => {
    const host = document.getElementById("island-host");
    if (!host) {
      setIslandStatus("找不到 #island-host");
      return;
    }
    islandDispose?.();
    islandDispose = null;
    stopHydration();
    const html = renderToString(shellAndIslands);
    host.innerHTML = html;
    setIslandHtml(html);
    setIslandClicks(0);
    islandDispose = hydrate(shellAndIslands, host, {
      mismatchMode: "continue",
    });
    setIslandStatus(
      "服务端 HTML 已放进宿主并 hydrate。load 岛马上换成客户端。idle 岛等空闲。interaction 岛第一次按下只换树，再点一次按钮才计入上面的数字。",
    );
  };

  createEffect(() => {
    queueMicrotask(runIslands);
  });

  onCleanup(() => {
    whenDispose?.();
    islandDispose?.();
    stopHydration();
  });

  return (
    <section className="space-y-8">
      <header className="space-y-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
          Hydrate · Island
        </p>
        <h2 className="text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
          岛屿与渐进水合
        </h2>
        <p className="max-w-3xl text-sm font-medium leading-relaxed text-slate-500 dark:text-slate-400">
          <code className="font-mono text-indigo-600 dark:text-indigo-400">
            hydrate
          </code>{" "}
          的{" "}
          <code className="font-mono text-indigo-600 dark:text-indigo-400">
            when
          </code>{" "}
          把整段视图推迟到空闲、进视口或第一次按下。
          <code className="font-mono text-indigo-600 dark:text-indigo-400">
            Island
          </code>{" "}
          让父级继续水合，只推迟自己的子树。本站页面是客户端挂载，直接写的岛会马上画出来。下面先输出服务端
          HTML，再对同一段视图水合。
        </p>
      </header>

      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-100 pb-4 dark:border-slate-700/50">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            整段什么时候跑
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            四个时机都是同一段 fn。选中的按钮会保持高亮。
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {WHEN_OPTIONS.map((item) => (
            <button
              type="button"
              className={() =>
                activeWhen() === item.when
                  ? "rounded-2xl border border-indigo-600 bg-indigo-600 px-4 py-3 text-left text-white shadow-lg hover:bg-indigo-700 active:scale-95"
                  : "rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-slate-700 hover:bg-slate-100 active:scale-95 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"}
              onClick={() => runWhen(item.when)}
            >
              <span className="block text-xs font-black uppercase tracking-widest">
                {item.when}
              </span>
              <span
                className={() =>
                  activeWhen() === item.when
                    ? "mt-1 block text-xs text-white"
                    : "mt-1 block text-xs text-slate-500"}
              >
                {item.hint}
              </span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              load / idle / interaction
            </p>
            <div
              id="when-host"
              className="flex min-h-[80px] items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-900/50"
            >
              <p className="text-sm text-slate-500">
                点 load、idle 或 interaction。结果出现在这里。
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              visible · 滚到下沿
            </p>
            <div className="h-20 overflow-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-900">
              <p className="p-4 text-sm text-slate-400">
                先点 visible，再滚到下沿。
              </p>
              <div className="min-h-[120px]" />
              <div
                id="when-visible-host"
                className="min-h-[80px] border-t border-dashed border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-800 dark:bg-indigo-950/20"
              >
                <p className="text-sm text-slate-500">visible 宿主</p>
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200">
          {() => whenStatus()}
        </div>
      </div>

      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-100 pb-4 dark:border-slate-700/50">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            三块岛各等各的
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            三块都是岛。load 跟父级一起画。idle 等空闲。interaction
            第一次按下会换掉服务端按钮，所以这一下不加数。
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div
            id="island-host"
            className="min-h-[120px] space-y-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-900/50"
          />
          <div className="flex flex-col justify-between gap-4 rounded-2xl bg-slate-50 p-6 dark:bg-slate-900/50">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                客户端点击
              </p>
              <p className="mt-2 font-mono text-3xl text-indigo-600 dark:text-indigo-400">
                {() => String(islandClicks())}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                {() => islandStatus()}
              </p>
            </div>
            <button
              type="button"
              className="self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-indigo-700 active:scale-95"
              onClick={runIslands}
            >
              重新注入 SSR 并水合
            </button>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/50">
          <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-slate-400">
            renderToString
          </p>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-indigo-700 dark:text-indigo-400">
            {() => islandHtml() || "HTML 还没生成"}
          </pre>
        </div>
      </div>
    </section>
  );
}
