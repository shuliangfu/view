/**
 * @module runtime/insert
 * @description 核心 DOM 插入逻辑，是整个框架的渲染引擎。
 *
 * **支持的功能：**
 * - ✅ 递归解包 Thunk (函数) 和 Signal
 * - ✅ 自动创建 Effect 监听响应式更新
 * - ✅ 支持 Fragment、数组、单个节点等多种类型
 * - ✅ 物理节点复用优化 (最小化 DOM 操作)
 * - ✅ 正确的清理机制 (onCleanup)
 *
 * **核心机制：**
 * - Thunk 扁平化：在**单个** `createEffect` 回调内用循环同步展平，直到非函数或带 `__VIEW_SIGNAL` 的 getter
 * - 响应式嵌套：展平后若仍是「可插入的函数值」，内层 `insert` 会再挂 Effect，属细粒度设计
 * - Signal 追踪：`value` 为函数时外包一层 Effect；重跑前会 `cleanNode` 释放子 Owner/Effect
 * - DOM：文本同位改 `textContent`；元素同引用跳过；数组子项**依次**直接插入 `parent`，避免 fragment 清空导致 effect 仍向脱离文档的 fragment 插节点（如 Password 多行）；用**空注释锚点**包一段以便响应式重跑时整段替换（节点由引用识别，不写 `view:` 文案）
 * - 数组**不得**再套 `display:contents` 元素壳：壳仍是 `>` 选择器下的唯一直接子元素，会破坏 Tailwind `space-y-*`、`:first-child` 等依赖「多个直接子节点」的样式
 * - `<details>`：多子须直接挂在 `details` 下（首子须为 `summary`，无元素壳）；数组走 {@link insertArrayAsDirectChildren}，只清本段区间，不误删已有 `<summary>`。
 *
 * **刻意不在此做「整树 diff」：** 与无 VDOM、按 Signal 定点更新一致；列表键控与复用由 `For` / `Index` 等负责。
 *
 * **边界防护：** 同步 Thunk 链设深度上限，防止死循环拖死主线程；长期 Effect「泄漏」多因根未 `dispose`，非单点 `insert` 能单独修复。
 *
 * @usage
 * insert(parent, someReactiveValue, currentNode, beforeNode)
 */

import { createEffect } from "../reactivity/effect.ts";
import type { InsertCurrent, InsertValue, ViewSignalTagged } from "../types.ts";
import { removeNodeRange } from "./dom-range.ts";
import { warnReactiveArrayChild } from "./utils.ts";

/** 与 `ssr-dom.ts` 中 `SSR_VIEW_TREE_NODE` 同址，避免主包静态依赖 SSR 实现文件 */
const SSR_VIEW_TREE_NODE = Symbol.for("@dreamer/view/ssrTreeNode");

/**
 * 本段第一个插入节点，以尾锚注释为键。
 * 尾锚为空白注释 `<!-- -->`，用 {@link viewArrayEnds} 识别，不靠文案；不在 DOM 再放首注释，避免破坏 `:first-child`。
 */
const viewArrayEnds = new WeakSet<Comment>();
const viewArrayBlockFirst = new WeakMap<Comment, Node>();

/**
 * 单次 `insert` 所建 Effect 的**回调里**，同步「再调用一层函数」的上限。
 *
 * **含义**：只有当你传入 `insert(parent, () => …)`，且该函数**同步地**一层层返回「还是函数、还要继续调」时才会计数；
 * 普通页面的组件层级、DOM 深度、路由页数量**不计入这里**——那些是多处 `insert`/多个 Effect，每层各自展平，通常只有几步。
 *
 * **4096 够不够**：真实 UI 里合法的同步 Thunk 链一般极短（0～几层）；上千层几乎一定是 bug（例如误写成无限 `() => () => …`）。
 * 本常量是防死循环的保险丝，不是「大网站容量」限制；若你有极深**静态**函数包装（非 bug），再考虑调大或改为可配置。
 */
const MAX_SYNC_THUNK_DEPTH = 4096;

/**
 * 判断是否为 DOM 节点：浏览器 `Node` 或 SSR 自研树节点（无全局 `Node` 时 `instanceof` 不可用）。
 */
/**
 * 勿在模块顶层缓存 `typeof Node`：测试可能先 import 本模块、后注入 happy-dom，
 * 顶层缓存会把真实 Element 误判为非 Node，进而被 `String(node)` 成文本插入。
 */
function isDomNode(v: unknown): v is Node {
  if (v === null || typeof v !== "object") return false;
  if (typeof Node !== "undefined" && v instanceof Node) return true;
  return (v as Record<symbol, unknown>)[SSR_VIEW_TREE_NODE] === true;
}

function maybeWarnReactiveArray(value: unknown): void {
  if (Array.isArray(value)) {
    warnReactiveArrayChild();
    return;
  }
  if (
    value !== null &&
    typeof value === "object" &&
    !isDomNode(value) &&
    typeof (value as ArrayLike<unknown>).length === "number"
  ) {
    warnReactiveArrayChild();
  }
}

/** `before` 已经挂到别的父节点时，插入跟着那个父节点走。 */
function parentForInsert(parent: Node, before?: Node): Node {
  if (before && before.parentNode && before.parentNode !== parent) {
    return before.parentNode;
  }
  return parent;
}

/**
 * 数组子项全是可变成文本的原始值时，返回这些文本；含节点 / 函数则返回 null。
 * `null` / `boolean` 与 `insert` 一样不产生节点。
 */
function primitiveArrayTexts(
  items: ArrayLike<unknown>,
): string[] | null {
  const out: string[] = [];
  const n = items.length;
  for (let i = 0; i < n; i++) {
    const child = items[i];
    if (child == null || typeof child === "boolean") continue;
    if (typeof child === "string" || typeof child === "number") {
      out.push(String(child));
      continue;
    }
    return null;
  }
  return out;
}

/**
 * 同一段原始值数组只改文本，复用已有 Text 与尾锚。长度或类型变了返回 false。
 */
function tryReusePrimitiveArray(
  parent: Node,
  end: Comment,
  items: ArrayLike<unknown>,
  before: Node | null,
): boolean {
  if (end.parentNode !== parent || end.nextSibling !== before) return false;
  const texts = primitiveArrayTexts(items);
  if (!texts) return false;
  const first = viewArrayBlockFirst.get(end);
  if (texts.length === 0) {
    return first == null || first.parentNode !== parent;
  }
  if (first == null || first.parentNode !== parent) return false;
  const nodes: Text[] = [];
  let node: Node | null = first;
  while (node && node !== end) {
    if (node.nodeType !== Node.TEXT_NODE) return false;
    nodes.push(node as Text);
    node = node.nextSibling;
  }
  if (node !== end || nodes.length !== texts.length) return false;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i]!.textContent !== texts[i]) nodes[i]!.textContent = texts[i]!;
  }
  return true;
}

/**
 * 是否为本运行时创建的数组段尾锚（空白注释，按引用识别）。
 */
function isViewArrayEndComment(node: InsertCurrent): node is Comment {
  return (
    node != null &&
    typeof Node !== "undefined" &&
    node instanceof Node &&
    node.nodeType === Node.COMMENT_NODE &&
    viewArrayEnds.has(node as Comment)
  );
}

/**
 * 是否为旧版 `data-view-array-shell` 包裹层（迁移时整节点移除）。
 */
function isViewArrayShell(node: InsertCurrent): node is HTMLElement {
  return (
    node != null &&
    typeof Node !== "undefined" &&
    node instanceof HTMLElement &&
    node.getAttribute("data-view-array-shell") === ""
  );
}

/**
 * 按尾锚移除整段：自 {@link viewArrayBlockFirst} 记录的节点起顺序删到 `end`（含）。
 * 若无映射（空数组等），仅移除尾锚本身。
 */
function clearViewArrayBlockByEndComment(end: Comment): void {
  const p = end.parentNode;
  if (!p) return;
  const first = viewArrayBlockFirst.get(end);
  viewArrayBlockFirst.delete(end);
  viewArrayEnds.delete(end);
  if (first != null && first.parentNode === p) {
    removeNodeRange(first, end);
    return;
  }
  p.removeChild(end);
}

/**
 * 在把 `current` 当作「单节点占位」替换或删除前：若为数组段尾锚或旧 shell，先整段摘掉。
 * @returns 摘掉后的 `current`（可能为 `null`）
 */
function detachArrayInsertionHandle(current: InsertCurrent): InsertCurrent {
  if (current == null) return current;
  if (isViewArrayEndComment(current)) {
    clearViewArrayBlockByEndComment(current);
    return null;
  }
  if (isViewArrayShell(current)) {
    current.remove();
    return null;
  }
  return current;
}

/**
 * 将数组子项**直接**插入 `parent`（不经元素壳）；仅追加尾注释作 effect 锚点，首节点记入 {@link viewArrayBlockFirst}。
 */
function insertArrayAsDirectChildren(
  parent: Node,
  items: ArrayLike<InsertValue | null | undefined>,
  current: InsertCurrent,
  before: Node | null | undefined,
): InsertCurrent {
  const slot = before ?? null;
  if (
    current != null &&
    isViewArrayEndComment(current) &&
    tryReusePrimitiveArray(parent, current, items, slot)
  ) {
    return current;
  }

  let end: Comment;
  if (current != null && isViewArrayEndComment(current)) {
    clearViewArrayBlockByEndComment(current);
    end = current;
  } else {
    if (current != null) {
      if (isViewArrayShell(current)) {
        current.remove();
      } else if (current.parentNode === parent) {
        parent.removeChild(current);
      }
    }
    end = document.createComment("") as Comment;
  }
  viewArrayEnds.add(end);
  parent.insertBefore(end, slot);

  const n = items.length;
  let nextBefore: Node | null = end;
  let lastOut: InsertCurrent = null;
  let firstInBlock: Node | null = null;
  for (let i = 0; i < n; i++) {
    const child = items[i];
    if (child == null) continue;
    lastOut = insert(
      parent,
      child as InsertValue,
      undefined,
      nextBefore ?? undefined,
    );
    // isDomNode 兼容浏览器 Node 与 SSR 伪节点，避免重复 instanceof 分支
    if (lastOut != null && isDomNode(lastOut)) {
      if (firstInBlock == null) firstInBlock = lastOut;
      nextBefore = lastOut.nextSibling;
    }
  }
  if (firstInBlock != null) {
    viewArrayBlockFirst.set(end, firstInBlock);
  }
  return end;
}

/**
 * 将 `value` 渲染进 `parent`：解包函数/thunk、追踪 signal，并返回当前占位节点引用供后续更新。
 * @param parent 父 DOM 节点
 * @param value 可插入内容（节点、字符串、数组、VNode thunk 等）
 * @param current 上一轮插入的当前节点/锚点，用于最小更新
 * @param before 可选锚点兄弟节点，`insertBefore` 语义
 * @returns 更新后的当前占位（类型见 {@link InsertCurrent}）
 */
export function insert(
  parent: Node,
  value: InsertValue,
  current?: InsertCurrent,
  before?: Node,
): InsertCurrent {
  if (before && before.parentNode && before.parentNode !== parent) {
    parent = before.parentNode;
  }

  // 如果传入的 parent 是注释节点（如编译器的动态绑定占位符 <!--]-->），
  // 则自动将其视为 before 锚点，并重定向 parent 为其真实的父节点。
  if (parent && parent.nodeType === 8) {
    before = parent;
    parent = before.parentNode!;
  }

  if (value === current) return current;

  // 1. 处理函数 (Thunks 或 Signals)
  if (typeof value === "function") {
    const isSig = (value as ViewSignalTagged).__VIEW_SIGNAL === true;
    // Signal 热路径：少一层闭包分支，直接读值再 insert
    if (isSig) {
      createEffect(() => {
        const latestParent = parentForInsert(parent, before);
        const nextValue = (value as () => InsertValue)();
        maybeWarnReactiveArray(nextValue);
        current = insert(
          latestParent,
          nextValue,
          current,
          before,
        );
      });
      return current;
    }

    createEffect(() => {
      const latestParent = parentForInsert(parent, before);

      let nextValue: unknown = (value as () => unknown)();
      let depth = 0;
      while (
        typeof nextValue === "function" &&
        !(nextValue as ViewSignalTagged).__VIEW_SIGNAL &&
        depth < MAX_SYNC_THUNK_DEPTH
      ) {
        nextValue = (nextValue as () => unknown)();
        depth++;
      }
      if (
        typeof nextValue === "function" &&
        !(nextValue as ViewSignalTagged).__VIEW_SIGNAL
      ) {
        throw new Error(
          `[@dreamer/view] insert: 同步 Thunk 嵌套超过 ${MAX_SYNC_THUNK_DEPTH} 层，请检查是否无限返回函数`,
        );
      }

      maybeWarnReactiveArray(nextValue);
      current = insert(
        latestParent,
        nextValue as InsertValue,
        current,
        before,
      );
    });
    return current;
  }

  // 2. 处理 null/undefined/boolean
  if (value == null || typeof value === "boolean") {
    const cur = detachArrayInsertionHandle(current);
    if (cur && cur.parentNode) {
      cur.parentNode.removeChild(cur);
    }
    return null;
  }

  // 3. 处理字符串和数字（复用 TEXT_NODE 时勿先 createTextNode，减少热路径分配）
  if (typeof value === "string" || typeof value === "number") {
    const s = String(value);
    const cur = detachArrayInsertionHandle(current);
    if (cur) {
      if (cur.nodeType === 3) {
        // 相同文本跳过写 DOM，避免无意义布局/重绘（effect 重跑同值时常见）
        if (cur.textContent !== s) cur.textContent = s;
        return cur;
      }
      if (cur.parentNode) {
        const text = document.createTextNode(s);
        cur.parentNode.replaceChild(text, cur);
        return text;
      }
    }
    const text = document.createTextNode(s);
    parent.insertBefore(text, before || null);
    return text;
  }

  // 4. 处理 DOM 节点
  if (isDomNode(value)) {
    const cur = detachArrayInsertionHandle(current);
    if (cur !== value) {
      if (cur && cur.parentNode) {
        cur.parentNode.replaceChild(value, cur);
      } else {
        parent.insertBefore(value, before || null);
      }
    }
    return value;
  }

  // 5. 处理数组或类数组（与 `InsertValue` 分支顺序一致，避免把 bigint 等当类数组）
  if (Array.isArray(value)) {
    return insertArrayAsDirectChildren(parent, value, current, before ?? null);
  }
  if (
    value !== null &&
    typeof value === "object" &&
    !isDomNode(value) &&
    typeof (value as ArrayLike<unknown>).length === "number"
  ) {
    return insertArrayAsDirectChildren(
      parent,
      value as ArrayLike<InsertValue | null | undefined>,
      current,
      before ?? null,
    );
  }

  // 6. 其他情况转换为字符串
  const textNode = document.createTextNode(String(value));
  const cur6 = detachArrayInsertionHandle(current);
  if (cur6 && cur6.parentNode) {
    cur6.parentNode.replaceChild(textNode, cur6);
  } else {
    parent.insertBefore(textNode, before || null);
  }
  return textNode;
}
