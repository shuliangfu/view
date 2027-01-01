/**
 * @module jsx-runtime
 * @description 为 @dreamer/view 提供 JSX 运行时。
 * 采用全量 Thunk 模型：每一个 JSX 节点都返回一个延迟评估的函数，以确保执行时 Owner 链条的绝对可靠。
 *
 * **3.0／P1-view-rerun-fetch-guard：** 函数组件在 `untrack` 下执行 setup，避免顶层读
 * Signal 订到父级 `insert` Effect → 非路由更新整树 `replaceChild`。细粒度更新仍靠
 * 子树内 `insert`／`createRenderEffect`／`createEffect`。路由切换等父级合法重跑仍会重建。
 * DEV：若已安装 `globalThis.__DREAMER_COMPONENT_SETUP__`，具名函数组件自动
 * `noteComponentSetup`（见 `@dreamer/view/devtools`），便于检出多余 setup 重跑。
 * props 上 Signal／Signal-of-object 经 `wrapComponentProps`，急切字段读与 Context
 * Proxy 同为 `__VIEW_SIGNAL` thunk（setup untrack 仍细粒度）。
 */

import { createRenderEffect } from "./reactivity/effect.ts";
import { untrack } from "./reactivity/signal.ts";
import { wrapComponentProps } from "./reactivity/signal-value-proxy.ts";
import {
  adoptChild,
  createOwner,
  getOwner,
  runWithOwner,
} from "./reactivity/owner.ts";
import { scheduleFunctionRef } from "./runtime/dom.ts";
import { insert } from "./runtime/insert.ts";
import { setProperty } from "./runtime/props.ts";
import type {
  JSXElementType,
  JSXRenderable,
  ViewTransparentProviderMeta,
  VNode,
} from "./types.ts";

/** 常见 SVG 元素标签（小写）；与 `createElementNS` 分支对齐 */
const SVG_TAG_NAMES = new Set([
  "path",
  "circle",
  "rect",
  "line",
  "polyline",
  "polygon",
  "ellipse",
  "text",
  "g",
  "defs",
  "use",
  "stop",
  "linearGradient",
  "radialGradient",
  "mask",
  "filter",
  "clipPath",
  "marker",
  "pattern",
  "image",
  "tspan",
  "symbol",
  "feGaussianBlur",
  "feColorMatrix",
  "feOffset",
  "feBlend",
  "feComposite",
]);

/**
 * DEV inspect：`@dreamer/view/devtools` 在 `VIEW_DEV` 下安装
 * `globalThis.__DREAMER_OWNER_DOM__`。此处捕获的是 **`jsx()` 调用时** 的 Owner
 * （组件函数执行期），不是稍后在 Effect 里执行宿主 thunk 时的 Owner。
 * 未安装钩子时只读一次 global，不改生产行为、不写 DOM。
 */
function captureOwnerDom(): {
  record: (owner: unknown, el: Element) => void;
  owner: NonNullable<ReturnType<typeof getOwner>>;
} | null {
  const record = (globalThis as {
    __DREAMER_OWNER_DOM__?: (owner: unknown, el: Element) => void;
  }).__DREAMER_OWNER_DOM__;
  if (typeof record !== "function") return null;
  const owner = getOwner();
  if (!owner) return null;
  return { record, owner };
}

/**
 * DEV：`@dreamer/view/devtools` 在 `VIEW_DEV` 下安装
 * `globalThis.__DREAMER_COMPONENT_SETUP__`，对具名／`displayName` 函数组件
 * 自动 `noteComponentSetup`，无需业务手写。创建 Owner 后再调用一次可把组件名
 * 标到新 Owner 上（WeakMap，不钉住实例）。未安装时只读 global，生产 no-op。
 * 匿名（无 name／displayName）跳过，避免共用 `"Anonymous"` 误报。
 */
function componentDisplayName(
  type: (...args: never[]) => unknown,
): string {
  const meta = type as { displayName?: string; name?: string };
  return (meta.displayName || meta.name || "").trim();
}

function jsxDevHook(
  type: (...args: never[]) => unknown,
  owner?: object,
): void {
  const g = globalThis as {
    __DREAMER_COMPONENT_SETUP__?: (key: string) => void;
    __DREAMER_COMPONENT_OWNER__?: (owner: object, label: string) => void;
  };
  const hook = owner
    ? g.__DREAMER_COMPONENT_OWNER__
    : g.__DREAMER_COMPONENT_SETUP__;
  if (typeof hook !== "function") return;
  const key = componentDisplayName(type);
  if (!key) return;
  try {
    if (owner) {
      g.__DREAMER_COMPONENT_OWNER__?.(owner, key);
    } else {
      g.__DREAMER_COMPONENT_SETUP__?.(key);
    }
  } catch {
    /* DEV bookkeeping must not break render */
  }
}

/**
 * 将 JSX 元素编译为延迟求值的 {@link VNode}（Thunk）：执行时才创建 Owner、插入 DOM。
 * @param type 标签名字符串或组件函数
 * @param props 元素/组件属性（含 `children`、`ref` 等）
 * @param key 自动 JSX 把 `key={...}` 放在第三参，不放进 props。
 * `For` / `Index` 的 `key` 是行键函数，必须写回 props，否则每次更新整表重建。
 * 字符串 key 仍只作元素身份，不写进 props。
 * @returns `() => ...` 形态的虚拟节点
 */
export function jsx(
  type: JSXElementType,
  // 与 `JSXElementType` 中组件 props 一致，保留宽泛以便传入各组件声明的 props
  // deno-lint-ignore no-explicit-any
  props: any,
  key?: unknown,
): VNode {
  const devDom = captureOwnerDom();
  // 返回一个 Thunk (延迟评估函数)
  return () => {
    const parent = getOwner();

    // 1. 处理函数组件 (Component)
    if (typeof type === "function") {
      // DEV：自动 noteComponentSetup（具名／displayName）；生产无钩子则 no-op
      jsxDevHook(type as (...args: never[]) => unknown);

      // 自动 JSX：`<For key={fn}>` 的 fn 在第三参。写回 props 后键控列表才能复用旧行。
      if (
        typeof key === "function" && props != null &&
        typeof props === "object" && props.key == null
      ) {
        props.key = key;
      }

      // props 上 Signal／Signal-of-object：与 Context Proxy 对齐，急切
      // `{props.user.name}` 在 setup untrack 下仍细粒度（__VIEW_SIGNAL thunk）
      const componentProps = wrapComponentProps(props);

      // 透明组件（如 Provider）不创建新的 Owner，直接在当前作用域执行
      if ((type as ViewTransparentProviderMeta).__IS_TRANSPARENT_PROVIDER) {
        // untrack：Provider setup 读 Signal 不订到外层 insert Effect
        return untrack(() => type(componentProps));
      }

      const owner = createOwner();
      if (parent) adoptChild(parent, owner);
      jsxDevHook(type as (...args: never[]) => unknown, owner);

      // untrack setup：组件顶层读 Signal／Memo 不泄漏到父级 insert Effect，
      // 否则非路由状态一变会 cleanNode＋整段 replaceChild（失焦／裸 fetch 重发）。
      // 子树响应式仍由 insert／createRenderEffect／createEffect 负责。
      return runWithOwner(owner, () => untrack(() => type(componentProps)));
    }

    // 2. 处理原生元素 (Host Element)
    // SVG 标签用 Set 做 O(1) 判断，避免热路径上数组 includes 线性扫描
    const isSvg = typeof type === "string" &&
      (type === "svg" || SVG_TAG_NAMES.has(type));

    const el = isSvg
      ? document.createElementNS("http://www.w3.org/2000/svg", type)
      : document.createElement(type);

    if (props) {
      for (const name in props) {
        if (name === "children" || name === "key") continue;
        const value = props[name];

        if (name === "ref") {
          scheduleFunctionRef(
            value as
              | ((node: Element | null) => void)
              | { current: Element | null }
              | null
              | undefined,
            el,
          );
          continue;
        }

        // 响应式属性绑定：先 value() 再交给 setProperty，避免 setProperty 对「函数 props」再包一层
        // createRenderEffect，否则受控 input 会与 batch/flush 时序打架，出现丢字、清空或下游文案不刷新。
        if (typeof value === "function" && !name.startsWith("on")) {
          createRenderEffect(() => {
            setProperty(el, name, value());
          });
        } else {
          setProperty(el, name, value);
        }
      }

      if (props.children !== undefined) {
        // 递归插入子节点
        insert(el, props.children);
      }
    }

    if (devDom) devDom.record(devDom.owner, el);
    return el;
  };
}

/** 与 {@link jsx} 相同，满足 TS/打包器对 `jsxs`（多子）入口的解析。 */
export const jsxs = jsx;

/** 开发构建使用的 JSX 入口，行为同 {@link jsx}。 */
export const jsxDEV = jsx;

/**
 * 片段：直接返回 `children`，供编译器生成 `<></>` 或 `Fragment`。
 * @param props 仅使用 `children`
 * @returns 子节点原样（可为数组等）
 */
export function Fragment(props: {
  children?: JSXRenderable;
}): JSXRenderable {
  return props.children as JSXRenderable;
}

/** 与 `@dreamer/view` 主入口一致，便于仅从 `jsx-runtime` 拉 JSX 的项目直接使用 `createRef`。 */
export { createRef, getDocument, scheduleFunctionRef } from "./runtime/dom.ts";

// --- JSX 类型定义 ---
// deno-lint-ignore no-namespace
export namespace JSX {
  /** 表达式/组件的返回类型，见 {@link JSXRenderable} */
  export type Element = JSXRenderable;
  /** 类组件极少使用；保留宽松以避免误报 */
  export type ElementClass = any;
  export interface ElementAttributesProperty {
    props: Record<PropertyKey, unknown>;
  }
  export interface ElementChildrenAttribute {
    children: Record<PropertyKey, unknown>;
  }
  /** 子节点：`Element` 已含原语与数组；额外允许 `true` 等与条件渲染常见写法 */
  export type Child = Element | boolean;
  export type Children = Child | Child[];
  export interface IntrinsicAttributes {
    key?: any;
    ref?: any;
  }
  type MaybeAccessor<T> = T | (() => T);

  export interface DOMAttributes<T> extends IntrinsicAttributes {
    /** 与 `insert` 一致；下游组件常出现 `unknown`/空对象插槽，过窄的 `Children` 会在 TS 下误报 */
    // deno-lint-ignore no-explicit-any
    children?: any;
    // innerHTML / outerHTML / srcdoc 不在类型中：运行时经 props 设置会被拒绝。
    innerText?: MaybeAccessor<string>;
    textContent?: MaybeAccessor<string>;
    [key: string]: any;
  }

  export interface HTMLAttributes<T> extends DOMAttributes<T> {
    id?: MaybeAccessor<string>;
    class?: MaybeAccessor<string | Record<string, boolean>>;
    className?: MaybeAccessor<string | Record<string, boolean>>;
    style?: MaybeAccessor<string | Partial<CSSStyleDeclaration> | any>;
    title?: MaybeAccessor<string>;
    lang?: MaybeAccessor<string>;
    [key: string]: any;
  }

  export interface AnchorHTMLAttributes<T> extends HTMLAttributes<T> {
    href?: MaybeAccessor<string>;
    target?: MaybeAccessor<string>;
    download?: MaybeAccessor<any>;
    rel?: MaybeAccessor<string>;
  }

  export interface ButtonHTMLAttributes<T> extends HTMLAttributes<T> {
    type?: MaybeAccessor<"button" | "submit" | "reset">;
    disabled?: MaybeAccessor<boolean>;
  }

  export interface InputHTMLAttributes<T> extends HTMLAttributes<T> {
    type?: MaybeAccessor<string>;
    value?: MaybeAccessor<any>;
    checked?: MaybeAccessor<boolean>;
    placeholder?: MaybeAccessor<string>;
  }

  export interface IntrinsicElements {
    header: HTMLAttributes<HTMLElement>;
    footer: HTMLAttributes<HTMLElement>;
    main: HTMLAttributes<HTMLElement>;
    section: HTMLAttributes<HTMLElement>;
    article: HTMLAttributes<HTMLElement>;
    aside: HTMLAttributes<HTMLElement>;
    nav: HTMLAttributes<HTMLElement>;
    div: HTMLAttributes<HTMLDivElement>;
    span: HTMLAttributes<HTMLSpanElement>;
    p: HTMLAttributes<HTMLParagraphElement>;
    h1: HTMLAttributes<HTMLHeadingElement>;
    h2: HTMLAttributes<HTMLHeadingElement>;
    h3: HTMLAttributes<HTMLHeadingElement>;
    h4: HTMLAttributes<HTMLHeadingElement>;
    h5: HTMLAttributes<HTMLHeadingElement>;
    h6: HTMLAttributes<HTMLHeadingElement>;
    ul: HTMLAttributes<HTMLUListElement>;
    li: HTMLAttributes<HTMLLIElement>;
    ol: HTMLAttributes<HTMLOListElement>;
    dl: HTMLAttributes<HTMLDListElement>;
    dt: HTMLAttributes<HTMLElement>;
    dd: HTMLAttributes<HTMLElement>;
    a: AnchorHTMLAttributes<HTMLAnchorElement>;
    button: ButtonHTMLAttributes<HTMLButtonElement>;
    input: InputHTMLAttributes<HTMLInputElement>;
    form: HTMLAttributes<HTMLFormElement>;
    label: HTMLAttributes<HTMLLabelElement>;
    img: HTMLAttributes<HTMLImageElement>;
    textarea: HTMLAttributes<HTMLTextAreaElement>;
    select: HTMLAttributes<HTMLSelectElement>;
    option: HTMLAttributes<HTMLOptionElement>;
    table: HTMLAttributes<HTMLTableElement>;
    thead: HTMLAttributes<HTMLTableSectionElement>;
    tbody: HTMLAttributes<HTMLTableSectionElement>;
    tfoot: HTMLAttributes<HTMLTableSectionElement>;
    tr: HTMLAttributes<HTMLTableRowElement>;
    th: HTMLAttributes<HTMLTableCellElement>;
    td: HTMLAttributes<HTMLTableCellElement>;
    svg: any;
    path: any;
    circle: any;
    rect: any;
    line: any;
    polyline: any;
    polygon: any;
    ellipse: any;
    text: any;
    g: any;
    defs: any;
    use: any;
    symbol: any;
    [tagName: string]: any;
  }
}
