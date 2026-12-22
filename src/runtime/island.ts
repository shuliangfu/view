/**
 * 岛屿：页面其余部分照常水合，这一块的子树另算时机。
 *
 * 不在水合中（CSR `mount`、SSR `renderToString`）时，子节点马上画进宿主。
 * 父级 `hydrate` 进行中时，按文档顺序认领已有的 `[data-view-island]`，
 * 在 `when` 到达之前不跑子组件。到点后 `mount` 进该宿主（换上客户端树）。
 * 两个岛是父级水合下的兄弟节点时，可以各自 `idle` / `visible` / `interaction`。
 * 写在另一个岛内部的岛，会随外层岛唤醒一起作为客户端树渲染。
 *
 * @example
 * hydrate(() => (
 *   <div>
 *     <h1>服务端 HTML</h1>
 *     <Island when="visible"><Chart /></Island>
 *   </div>
 * ), root)
 */

import { onCleanup } from "../reactivity/owner.ts";
import { mount } from "./browser.ts";
import {
  type HydrateWhen,
  normalizeHydrateWhen,
  scheduleWhen,
} from "./hydrate-schedule.ts";
import { claimHydrationIsland, isHydrating } from "./hydration.ts";
import { insert } from "./insert.ts";
import { setProperty } from "./props.ts";
import { isSsrDomScopeActive } from "./ssr-scope.ts";

export type { HydrateWhen };

export interface IslandProps {
  /** 省略时为 `load`：父级水合到这里就激活。 */
  when?: HydrateWhen;
  /** 宿主 class。只这一项从外层写到节点上，避免把任意属性扩成第二套 props。 */
  class?: string;
  children?: unknown;
}

const ISLAND_ATTR = "data-view-island";
const WHEN_ATTR = "data-view-when";

/**
 * 岛屿宿主。返回插入用的 thunk，和其它组件一样交给 `insert`。
 */
export function Island(props: IslandProps): () => HTMLElement {
  const when = normalizeHydrateWhen(props.when);
  return () => {
    // SSR 必须画出子树。上一轮客户端 hydrate 的上下文可能还没 stop，不能因此把 HTML 画空。
    const defer = isHydrating() && !isSsrDomScopeActive();
    const existing = defer ? claimHydrationIsland() : null;
    const el = existing ?? document.createElement("div");
    if (!existing) {
      el.setAttribute(ISLAND_ATTR, "");
      el.setAttribute(WHEN_ATTR, when);
    }
    if (props.class != null) setProperty(el, "class", props.class);

    if (!defer) {
      insert(el, props.children as never);
      return el;
    }

    let stopMount: (() => void) | null = null;
    const cancel = scheduleWhen(when, el, () => {
      stopMount = mount(() => props.children, el);
    });
    onCleanup(() => {
      cancel();
      stopMount?.();
    });
    return el;
  };
}
