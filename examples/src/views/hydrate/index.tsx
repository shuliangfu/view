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

const WHEN_OPTIONS: HydrateWhen[] = ["load", "idle", "visible", "interaction"];

export default function HydrateDemo() {
  const [whenStatus, setWhenStatus] = createSignal(
    "选一个时机。load 会立刻跑；idle 等空闲；visible 要滚到框里；interaction 要在框里按下。",
  );
  const [islandStatus, setIslandStatus] = createSignal("正在生成服务端 HTML…");
  const [islandHtml, setIslandHtml] = createSignal("");
  const [islandClicks, setIslandClicks] = createSignal(0);
  let whenDispose: (() => void) | null = null;
  let islandDispose: (() => void) | null = null;

  const shellAndIslands = () => {
    const [n, setN] = createSignal(0);
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          这一段随父级 hydrate 立刻画上。
        </p>
        <Island
          when="idle"
          class="rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-800 dark:bg-sky-950/40"
        >
          <p className="text-sm font-bold text-sky-800 dark:text-sky-200">
            idle 岛：浏览器空闲后才换成这句客户端文案。
          </p>
        </Island>
        <Island
          when="interaction"
          class="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40"
        >
          <button
            type="button"
            id="island-client-btn"
            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-black uppercase tracking-widest text-white"
            onClick={() => {
              setN(n() + 1);
              setIslandClicks((clicks: number) => clicks + 1);
            }}
          >
            {() => `点我 +1（当前 ${n()}）`}
          </button>
        </Island>
      </div>
    );
  };

  const runWhen = (when: HydrateWhen) => {
    const hostId = when === "visible" ? "when-visible-host" : "when-host";
    const host = document.getElementById(hostId);
    if (!host) {
      setWhenStatus(`找不到 #${hostId}`);
      return;
    }
    whenDispose?.();
    whenDispose = null;
    stopHydration();
    host.replaceChildren();
    const marker = document.createElement("p");
    marker.className = "text-sm text-slate-500";
    marker.textContent = `服务端占位还在。when=${when}，fn 还没跑。`;
    host.appendChild(marker);
    if (when === "visible") {
      setWhenStatus("已安排 visible。把下面灰框滚到占位露出来。");
    } else if (when === "interaction") {
      setWhenStatus(
        "已安排 interaction。在上面的框里按下指针或键盘，fn 才会跑。",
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
        const el = document.createElement("p");
        el.className =
          "text-sm font-bold text-emerald-700 dark:text-emerald-300";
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
      "SSR HTML 已注入并 hydrate。idle 岛稍后换成客户端文案。interaction 岛里的按钮第一次按下只唤醒岛屿（这次不加数），唤醒后再点一次才 +1。",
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
      <header>
        <h2 className="text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
          岛屿与渐进水合
        </h2>
        <p className="mt-3 font-medium text-slate-500 dark:text-slate-400">
          `hydrate(fn, el,{" "}
          {"{ when }"})` 把整段 fn 推迟到 idle、visible 或 interaction。`Island`
          让父级水合继续走，只推迟自己的子树。本站页面是 CSR mount，直接写的
          Island 会马上画出子节点；下面用同一段视图先 `renderToString` 再
          `hydrate`。
        </p>
      </header>

      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="border-b border-slate-100 pb-4 text-sm font-black uppercase tracking-widest text-slate-400 dark:border-slate-700/50 dark:text-slate-500">
          整段 hydrate 的 when
        </h2>
        <div className="flex flex-wrap gap-3">
          {WHEN_OPTIONS.map((when) => (
            <button
              type="button"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-black uppercase tracking-widest text-white active:scale-95 dark:bg-sky-600"
              onClick={() => runWhen(when)}
            >
              {when}
            </button>
          ))}
        </div>
        <div
          id="when-host"
          className="min-h-16 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-900/40"
        >
          <p className="text-sm text-slate-500">
            点上面的 load、idle 或 interaction。
          </p>
        </div>
        <div className="max-h-36 overflow-auto rounded-xl border border-slate-200 dark:border-slate-600">
          <p className="h-40 p-4 text-sm text-slate-500">
            visible 的宿主在这框下沿。先点 visible，再滚到这里。
          </p>
          <div
            id="when-visible-host"
            className="min-h-16 border-t border-dashed border-slate-300 p-4 dark:border-slate-600"
          >
            <p className="text-sm text-slate-500">visible 占位</p>
          </div>
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-xl border border-slate-100 bg-slate-50 p-4 font-mono text-xs text-emerald-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-emerald-300">
          {() => whenStatus()}
        </pre>
      </div>

      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="border-b border-slate-100 pb-4 text-sm font-black uppercase tracking-widest text-slate-400 dark:border-slate-700/50 dark:text-slate-500">
          兄弟岛：idle 与 interaction
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          两个岛是父级 hydrate 的兄弟节点，各自计时。唤醒会清掉服务端子节点再
          mount 客户端树，所以第一次按下不会打到新按钮的
          onClick。页面计数只在客户端按钮真正 click 之后增加。
        </p>
        <div
          id="island-host"
          className="min-h-24 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-900/40"
        />
        <button
          type="button"
          className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-black uppercase tracking-widest text-white"
          onClick={runIslands}
        >
          重新注入 SSR 并水合
        </button>
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {() => `客户端按钮 click 次数：${islandClicks()}`}
        </p>
        <pre className="whitespace-pre-wrap break-all rounded-xl border border-slate-100 bg-slate-50 p-4 font-mono text-xs text-sky-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-sky-300">
          {() => islandStatus()}
        </pre>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-slate-100 bg-white p-4 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {() => islandHtml() || "HTML 还没生成"}
        </pre>
      </div>
    </section>
  );
}
