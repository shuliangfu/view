# 变更日志

@dreamer/view 的变更均记录于此。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循
[语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。

---

## [Unreleased]

## [3.2.1] - 2027-01-01

### 修复

- **`jsx` 第三参里的函数 key 会写回 props。** 自动 JSX
  把这个函数放在第三参，而不是 props 上。`jsx`、`jsxs`、`jsxDEV` 仅在
  `props.key` 为空时把它抄到 `props.key`，于是 `For`
  复用已有行，而不是整表拆掉重建。字符串或数字形式的身份 key 不会写到 props
  上。宿主元素仍然不会带 `key` 属性。
- **有 key 的行在构建期间不订阅 `index()`。** `createKeyedListRow` 执行
  `children()` 时无追踪地读取下标。行建好之后，内部 effect 再读 `index()`
  才会订阅，所以列表重排时节点保持不变。

## [3.2.0] - 2026-12-22

非破坏。`hydrate(fn, container)` 不传
`when`，以及第三参仍是绑定表数组时，仍然立刻水合。

### 新增

- **可选的渐进水合。** `hydrate(fn, container, { when })` 接受
  `HydrateWhen`：`"load" | "idle" | "visible" | "interaction"`。
  - 省略、`"load"` 或其他值，都在当前调用里执行 `fn`。
  - `"idle"` 等 `requestIdleCallback`；没有该 API 时用微任务。
  - `"visible"` 在微任务之后用 `IntersectionObserver`
    观察容器，便于节点先插入文档。 没有 `IntersectionObserver` 时退回 idle。
  - `"interaction"` 在捕获阶段监听容器上的一次 `pointerdown` 或 `keydown`。
  - 时机到达前 dispose 会取消等待，不执行 `fn`。到达之后，dispose
    仍是原来的水合卸载。
  - 返回值仍是 `() => void`。
- **`Island`。** `Island({ when?, class?, children? })` 返回宿主元素。
  - SSR 总会画出子节点，即使上一轮客户端 `hydrate` 还留着
    `isHydrating() === true`。
  - 父级 `hydrate` 进行时，每个岛按文档顺序认领下一个尚未使用的
    `[data-view-island]`， 在 `when` 到达前不跑子节点。唤醒是对该宿主
    `mount`，不是再调一次 `hydrate`。
  - 默认
    `"load"`，父级水合到这里就挂上。写在推迟岛内部的岛随外层一起渲染。兄弟岛各自计时。
  - 只接受 `when`、`children`、`class`。`class` 经 `setProperty` 写到节点上。
  - 从 `@dreamer/view` 和 `@dreamer/view/csr` 导出，类型为
    `HydrateWhen`、`IslandProps`。
- **示例。** `/hydrate` 演示四种时机和三块岛。首页在「示例」分组链到该页。
- **测试。** `tests/unit/runtime/island-hydrate.test.ts`、
  `tests/unit/reactivity/single-subscriber.test.ts`，以及 `insert.test.ts`
  的原始值数组复用、 `transformer.test.ts` 的 `??` 折叠、`escape.test.ts` 的
  HTML 实体 URL。

### 变更

- **只有一个订阅者时走直接边。** `Source.loneObserver` 与 `Observer.loneSource`
  保存 1:1 链接。 第二个观察者或源会把这条边提升到订阅链表。effect 与 memo 的
  `CHECK` 经 `settleUpstream` 走完 直接边再走链表。DevTools
  的上下游计数包含直接边。
- **订阅节点复用。** 每个观察者保留最多 16
  个卸下的订阅节点（`EDGE_POOL_CAP`），effect 再次订阅时从池里取。
- **原始值数组原地改文本。** 插入的数组只有字符串和数字、且长度不变时，`insert`
  把新文本写进已有文本节点，并保留尾锚。
- **编译器折叠静态 `??`。** `null`、`undefined`、`void ?? <jsx>` 折成该 JSX。
  `true` 或 `false ?? <jsx>` 省略，因为 `insert` 会跳过布尔值。`0`、`""`
  和其他字符串仍走运行时， 所以 `0 ?? <span>` 不会折成这个 span。
- **体积基线**用 esbuild 0.27.7 于 2026-12-22 重测（minify / minify 的 gzip）：
  主入口 41.87 / 14.77 KiB，`./reactivity` 13.77 / 4.89，`./csr` 40.07 / 14.13，
  `./ssr` 54.44 / 17.86，`./router` 33.93 / 11.92，`./form` 7.95 / 3.13，
  `./resource` 9.34 / 3.39。同一轮测量刷新了消费方 bundle 基线。

### 修复

- **用 HTML 实体藏起来的危险 URL 方案会被拒绝。** `isDangerousUrl` 先去掉 C0
  控制字符、DEL 和零宽字符， 再最多做三遍 HTML 实体解码，然后检查
  `javascript:`、`vbscript:` 和可执行 `data:`。
  具名实体必须带分号。数字字符引用可以不带。`href`、`src`、`srcset` 以及其他 URL
  属性仍走这道检查。
- **示例 E2E 在 ubuntu-24.04 安装 Playwright 1.66.0**，与 `@dreamer/test`
  的钉版一致（Chromium build 1259）。 Playwright 1.59.1 不提供这个浏览器构建。
- **水合示例。** 首页卡片按钮改用样式表里已经有的蓝色类。`/hydrate` 把 visible
  宿主放在固定高度滚动框的下沿， 每块岛只被认领一次，父级块不会画两遍。

### 移除

- `docs/测试覆盖缺口.md` 与
  `docs/编译路径与运行时指南.md`。这两份文档描述的入口和覆盖缺口已经与源码不符。

## [3.1.5] - 2026-12-09

### 修复

- **`view-cli upgrade` 可以安装刚发布的版本**：Deno 2.9 默认跳过 24
  小时内新发布的版本。 升级时运行最新 setup 的命令，以及 setup
  的全局安装，现在会带上 `--minimum-dependency-age=0`。 安装成功后改写
  `~/.deno/bin` 的 view-cli wrapper，保留 `--config` 并补上同一个参数，
  保证启动时也能解析刚发布的版本。`view-cli init` 生成的项目 `deno.json` 新增
  `"minimumDependencyAge": 0`。

## [3.1.4] - 2026-12-08

### 修复

- **表单关联元素上设置 `form` 内容属性不再抛错（非破坏）**
  - `button`、`input`、`select`、`textarea`、`label`、`output`、`fieldset`、
    `object` 的 IDL `form` 是只读 getter。`setProperty` 因 `"form" in el` 成立而
    执行 `(el as any).form = value`，抛出
    `TypeError: Cannot set property form ... which has only a getter`，导致 JSX
    写 `form="…"` 运行时报错。
  - 现在 `form` prop 一律走 attribute 分支（`setAttribute("form", …)`； `null` /
    `undefined` 时移除），`getAttribute("form")` 与表单关联行为与原生 HTML
    一致。
  - 单测：`tests/unit/runtime/props.test.ts`。

## [3.1.3] - 2026-11-21

### 修复

- **拆除临时 SSR document 后清空事件委托表（非破坏）**
  - `leaveSSRDomScope` 在卸载本模块安装的临时 document 后调用
    `resetEventDelegationForSSR()`，避免后续新 document 因委托表仍记着已拆
    监听而跳过重新绑定。
  - 单测：`tests/unit/ssr-bootstrap.test.ts`。

- **VIEW_DEV 下 `mount` / `hydrate` 自动登记 Owner 根（非破坏）**
  - 开发工具 overlay 加载时注册 `createRootTracked` 工厂；`mount` / `hydrate` 在
    `VIEW_DEV` 下走该工厂，树和响应式总览能看到根，警告可点进树。
  - 单测：`tests/unit/runtime/browser-advanced.test.ts`。

- **开发工具信号列表改为虚拟列表，并清理几处泄漏（非破坏）**
  - 信号 tab 用固定占位 + 可视窗口，避免长列表卡顿和滚动被外层面板抢走。
  - 卸载时清除 HMR 轮询定时器和未结束的拖拽监听；刷新与误用监视会剔除已脱离 的
    Owner DOM 记录；`remountLog` 最多保留 64 条。
  - 单测：`tests/unit/devtools/overlay.test.ts`、
    `tests/unit/devtools/inspect-highlight.test.ts`。

## [3.1.2] - 2026-11-17

### 新增

- **SSR 可将请求 `Cookie` 头写入 `document.cookie`（非破坏）**
  - 新增 `runWithSsrCookies` / `getSsrCookieHeader`（`@dreamer/view/ssr`）。
  - 在 `renderToString` 安装 `document` 时把当前请求 Cookie 写入
    `document.cookie`，组件首屏即可读取（例如 Alert 的 `closeKey`）。
  - 用 `AsyncLocalStorage` 隔离并发请求；通过 `process.getBuiltinModule`
    获取，避免静态导入 `node:async_hooks` 导致客户端打包失败。
  - 借用已有 document（如 Bun 预加载 happy-dom）时同样写入，离开作用域后恢复。
  - 单测：`tests/unit/runtime/ssr-request-cookie.test.ts`。

## [3.1.1] - 2026-11-17

### 修复

- **DevTools 浮标警告数量无需打开面板即可显示（非破坏）**
  - 误用监视在 overlay 挂载时即启动，面板关闭时也继续运行，因此一有警告就会在
    浮标上显示数量，不再需要先打开再关闭面板。
  - 组件树的实时刷新仍只在面板打开时进行。
  - 单测：`tests/unit/devtools/overlay.test.ts`。

## [3.1.0] - 2026-11-15

### 新增

- **`@dreamer/view/escape` 子路径、Portal 响应式 mount、静态
  metadata（非破坏）**
  - 新增 `jsr:@dreamer/view/escape`，供 SSR 编译产物引入
    `escapeForAttr`／`escapeForText` 以及 URL／style／script
    消毒辅助，避免拖入主入口。
  - `createPortal` 的 `mount` 变为响应式，文档已说明。
  - 路由 metadata 按静态字面量解析。
  - `VIEW_DEV` 下，响应式子节点解析为数组时发出警告，不自动把 `.map` 改写成
    `For`。
  - 文档写明 `produce()` 不是 Immer。

- **DevTools 面板更完整（仅 `VIEW_DEV`；非破坏）**
  - 可读名称（组件名／`debugName`；`debugName` 只用于显示，不是 HMR
    单例键）、当前值预览、组件树名称、Updates 时间线（最多 100
    条，只存文本预览）。
  - 点击警告跳到「树」里对应 Owner
    路径；总览不再展示当前警告列表和计数，点击说明放在警告 tab。
  - 防泄漏：Owner／Signal 元数据走 WeakMap；notify／createSignal
    挂钩只在面板挂载时装上，卸载时卸掉并清空时间线。
  - 生产路径不含挂钩检查；`setDevNotifyHook` 不从主入口和
    `@dreamer/view/reactivity` 再导出，未使用开发工具时会被 tree-shake。

### 安全

- **样式、URL、store 与 SSR 文本消毒加固（非破坏）**
  - CSR／SSR 共用 style／cssText 消毒。
  - store 过滤危险键。
  - `ping`／`<object data>` 等 URL 属性走消毒。
  - SSR 在 script／style 中打断结束标签。
  - DevTools HTML 插值走 `otHtml` 转义。

### 修复

- **带 key 的 For 尾锚与 DOM 区间辅助（非破坏）**
  - 带 key 的 `For` 尾锚改为 `createAnchorComment()` 空注释。
  - 抽出共用 `dom-range.ts`。

## [3.0.7] - 2026-11-15

### 修复

- **列表区间清理、事件冒泡与 HTML 转义加固（非破坏；委托事件冒泡有修正）**
  - 运行时锚点改为空注释 `<!---->`，用 WeakSet／闭包引用识别，不再靠注释文案。
  - 无 key 的 `For`／`Index`，以及带 key
    的列表被清空时，只清理列表自己的区间，不再误删前面的兄弟节点。向已有
    `<summary>` 的 `<details>` 插入数组时，也不再清空全部子节点。
  - 委托事件沿路径全部触发，并尊重
    `stopPropagation`／`stopImmediatePropagation`（子 handler 不再吞掉父级）。
  - `Switch` 仍是同一分支时跳过拆除重插；无 key 的 `Index` 按索引复用行。
  - 编译器静态属性走 `escapeForAttr`；可选 `generate: "ssr"` 的动态值包
    `escapeForAttr`／`escapeForText`。`open`／`once`
    按属性编译，不再被当成事件丢掉。
  - 大小写无关地拒绝 `innerHTML`／`outerHTML`／`srcdoc`；除 `open`／`once` 外的
    `on*` 不能写成属性；非法属性名被拒绝。`isDangerousUrl` 拦截可执行 `data:`
    MIME（如 `data:image/svg+xml`、`data:text/javascript`），保留安全图片。SSR
    注释转义 `-->`。
  - 主包导出 `escapeForAttr`／`escapeForText`；JSX 类型去掉从未生效的
    `innerHTML`。
  - 单测：`tests/unit/runtime/control-flow.test.ts`、`insert.test.ts`、`props.test.ts`、`ssr-dom-element-api.test.ts`、`tests/unit/utils/escape.test.ts`、`tests/unit/compiler/*`。

## [3.0.6] - 2026-11-14

### 修复

- **停止 DEV 注册表与运行时内存泄漏（非破坏）**
  - `VIEW_DEV` 下匿名 Signal 不再被永久钉在
    `core.registry`（`sig:<session>:<uid++>`）。改为 WeakRef，所属 Owner 在
    `cleanNode` 时摘掉；HMR／整树重挂不再一直堆积。
  - DevTools overlay 关闭时不再每秒扫整棵 Owner 树；只有面板打开且
    `refreshMs > 0` 才轮询，关闭时停轮询与误用监视。新增 `handle.isPolling`。
  - 匿名 `createStore` 在生产／SSR 也不再写入 `storeRegistry`（具名 store
    仍登记）。
  - `trackedRoots` 改为 WeakRef，未 dispose 的 HMR 旧根可以被回收。
  - `mount`／`hydrate`／`mountWithRouter` 在同一容器再次挂载前先 dispose 旧树。
  - `createResource` 在 Owner 清理时 abort 进行中的请求并摘掉监听。`lazy()` 的
    loader 在 `runWithOwner(null, …)` 中创建，避免 Suspense fallback
    拆子树时把还在加载的资源掐掉。
  - `lazy()` 的 HMR 注册表改为 WeakRef，热更新后旧 factory 不再被强引用。
  - 单测：`tests/unit/devtools/registry-leak.test.ts`、`tests/unit/devtools/overlay.test.ts`、`tests/unit/integrations/resource-abort.test.ts`、`tests/unit/runtime/browser-advanced.test.ts`。

## [3.0.5] - 2026-11-12

### 修复

- **SSR 会把 style 袋输出为内联样式（非破坏）**
  - `SsrElement.outerHTML` / `renderToString` 会把 `_style` 袋（对象样式和
    `cssText`）序列化成 HTML 里的 `style="..."`。
  - 袋非空时优先于已有 `style` 属性；袋为空则保留该属性。
  - 修复首屏闪烁：如 `calc(100vh - 350px)` 这类高度以前要等 hydrate 才出现。
  - 单测：`tests/unit/runtime/ssr-dom-element-api.test.ts`。

## [3.0.4] - 2026-11-06

### 修复

- **DevTools 浮标默认角改为右下（非破坏）**
  - `mountDevtoolsOverlay` 默认 `corner`：`bottom-left` → **`bottom-right`**
    （CSS `.corner-br`：`bottom`／`right: var(--pad)`）。
  - 仍尊重 localStorage
    已存角点／拖拽偏移；可拖、开面板藏浮标／同锚、关闭保留拖位不变。
  - 单测：默认 `corner-br`（`tests/unit/devtools/overlay.test.ts`）。

## [3.0.3] - 2026-11-06

### 修复

- **DevTools 浮标可拖＋开合隐藏（非破坏）**
  - `bindDrag` 不再把浮标自身 `<button>` 当成「嵌套控件」而跳过拖动（回归自
    header 点击可点 hotfix）。
  - 打开面板时隐藏浮标，面板落在同一 wrap 角点／拖拽偏移锚点；关闭后面板隐藏、
    浮标恢复并保留拖后位置。
  - 单测：`tests/unit/devtools/overlay.test.ts`（拖动＋开合隐藏）。

- **函数 `ref` 延后到节点连接后（非破坏）**
  - 新增／导出 `scheduleFunctionRef`：已
    `isConnected`（hydrate）同步回调；创建时 未入文档则 `queueMicrotask`
    后再调；`ref(null)` 仍同步。对象 ref 仍立刻写 `current`。
  - `jsx-runtime` 与编译器 CSR 模板改走该路径，避免 Affix 等在 SSG hydrate／CSR
    首帧因 `host !isConnected` 跳过 `runSync` 后宿主信号不再更新而永久失钉。
  - 单测：`tests/unit/runtime/dom.test.ts`；编译器期望
    `scheduleFunctionRef(...)`。

## [3.0.2] - 2026-11-06

### 新增

- **DEV 自动挂载 DevTools（非破坏）**
  - `prepareDevBuild` 用虚拟入口 side-import `devtools/auto-mount`，业务／docs
    **零调用** `mountDevtoolsOverlay` 即可出现浮标。
  - DEV-only HMR banner 设置 `VIEW_DEV` 后经 `__VIEW_BOOT_DEVTOOLS__` 或动态
    import 挂载；失败仅 `console.warn`。**生产构建不注入** banner／wrapper，
    prod 产物不应出现 overlay 挂载字样。
  - `mountWithRouter` 在 `VIEW_DEV` 下走 `__VIEW_CREATE_ROOT_TRACKED__`（由
    auto-mount 注册），Owner 树可见；生产路径不变。

## [3.0.1] - 2026-11-05

### 修复

- **DevTools 浮标状态点与 HMR 连接态（非破坏）**
  - 角标状态点只跟 **HMR 连接**：已连接保持绿。
  - 误用／过订阅警告不再把浮标角标渲成黄；改由 Warnings tab 计数＋独立警告 pill
    表达。
  - 修刷新闪烁：面板 HMR 已连为绿，约 1 秒后晚到的警告快照却把 V 浮标盖黄。
  - 回归：`tests/unit/devtools/overlay.test.ts`（已连接＋有警告）。

## [3.0.0] - 2026-11-05

### 新增

- **P1：For／Index 缺 key DEV 警告（非破坏 DX）**
  - `VIEW_DEV` 下 `For`／`Index` 未传 `key` 时
    `console.warn`（`warnMissingListKey`），提示列表差分／复用风险。
  - 单测：`tests/unit/runtime/control-flow-missing-key-warn.test.ts`。

- **P1：Show／For／Index 急切 `when`／`each` DEV 警告（非破坏 DX）**
  - 传入已求值的非函数／非 Signal 值时 `warnEagerControlFlowProp`，引导用
    getter／Signal 保持细粒度。
  - 单测：`control-flow-eager-warn.test.ts`。

- **P1：路由世代 AbortSignal（非破坏）**
  - `createRouter` 暴露 `routeAbortSignal()`；成功切页／popstate 路径变化时
    abort 上一世代并换新。
  - 供 `createResource(..., { signal })` 在离开页时取消 in-flight；`dispose` 亦
    abort。
  - 单测：`router-route-abort.test.ts`；examples resource dogfood。

- **P1：form `field` 支持 `as: "radio"`（非破坏）**
  - `checked`（`data[name] === options.value`）+ `onInput`／`onChange` 写入该
    radio 的 DOM `.value`。
  - 须传 `options.value`；**不要**再绑
    `value={() => data[name]}`（会改掉同组其它 radio 的 value）。
  - **无** `as: "file"`（FileList／多选属应用层）。examples／单测已补。

- **P1：DevTools Warnings 清空＋总览随路由刷新为当前页快照（非破坏）**
  - Warnings 工具栏「清空」；监听
    `popstate`＋`history.pushState`／`replaceState`，路径变化时重置页面级警告／选中态并
    refresh。
  - 总览不再跨路由整应用累计；卸载时恢复原生 history 方法。

- **P1：`createDeferred` 可选 `timeout`（非破坏）**
  - 第二参 `{ timeout?: number }`：优先
    `requestIdleCallback(fn, { timeout })`，否则 `setTimeout`；省略时仍为历史
    `queueMicrotask` 语义。
  - Effect 重跑／dispose 时 `onCleanup` 取消未触发
    idle／timeout；**不是**可中断调度统一／priority 桥。

- **P2：Switch 注释锚点（非破坏）**
  - `Switch` 插槽改为注释起止锚点（对齐 For keyed），**不再**包
    `span[data-view-switch][display:contents]`。
  - 插槽外兄弟节点不被误删；单测锁定。

- **P2：编译器语料扩真实模式／静态 class 拼接折叠（非破坏）**
  - 语料增至 **42**；补 examples 风格静态 card／`class` join／模板／三元／数组
    join 与 SSR 对齐 fixture。
  - `staticDomOpFreeRatio` 约 **0.7619**；刷新 baseline＋goldens。

- **P2：路由 churn 本地探针（非破坏、非 CI）**
  - `scripts/profiling/route-churn-probe.ts`：A↔B
    往返启发式（订阅／Owner／Effect）；**不**进 `src/` 热路径、**非** Soft Cap。
  - 文档见 P0-1 profiling §2.2。

- **P1：组件重跑／裸 fetch DEV 防护（非破坏 DX）**
  - **运行时：** `jsx` 函数组件 setup 在 `untrack` 下执行，顶层读 Signal
    不再导致 非路由更新整树 remount（测：`component-rerun-guard`）。
  - **Context：** `useContext` 对 Signal getter 经 Proxy 按属性重读，对象型
    `value={signal}` 在 setup `untrack` 后仍细粒度更新（不再依赖整树 remount）。
  - **Context Proxy：** 无 Observer（setup `untrack`）时数据字段 get 返回
    `__VIEW_SIGNAL` thunk，jsx-runtime 急切 `{user.name}` 仍细粒度。

  - `@dreamer/view/devtools`：`noteComponentSetup`／`detectComponentRerun`／
    `clearComponentSetupNotes`；detect／enable oversubscribe 支持 `setupKeys`。
  - 新警告种类 `component-rerun`；wide-subscription／remount-churn
    文案点明失焦与 顶层裸 `fetch` 重发。
  - 文档：[`P1-view-rerun-fetch-guard.md`](./P1-view-rerun-fetch-guard.md)；P0-4
    「勿顶层裸 fetch」。
  - 薄配套：切页取消用 `createResource` 外层 `options.signal` 文档钉清 （Owner
    dispose 与 Suspense fallback 冲突，不作默认 abort）。

### 安全

- **`srcset` 消毒／拒绝 `srcdoc`；SSR `href`／`src`／`srcset` 与 props
  护栏对齐（非破坏）**
  - `sanitizeSrcset`：按候选拆分后对每条 URL 跑
    `sanitizeUrl`（整串消毒挡不住夹带 `javascript:` 的候选）。
  - props 层拒绝写入 `srcdoc`／`srcDoc`（与 `innerHTML` 同级危险面）。
  - SSR DOM `href`／`src`／`srcset` 反射 setter／`setAttribute`
    走同一消毒；危险值删除既有键不写入。
  - 单测：`escape`／`props`／`ssr-dom-element-api`。

### 文档

- **3.0 水合 README／P1-2 试点文对齐
  R1／R3**；分析文档／缺口水印刷新（过时条目标漂移）。
- examples Context 急切 props dogfood；控制流／form radio 示例补全。

### 变更

- **3.0 R1／R3：更严水合默认（破坏性）**
  - 省略 `mismatchMode` → `VIEW_DEV === true` 时为 **`assert`**，否则
    **`remount`**（2.x 恒为 `continue`）。
  - 删除弃用字段 `HydrateOptions.assertMismatch`／`remountOnMismatch`，只保留
    `mismatchMode`。
  - 要 2.x 容忍错位：显式 `mismatchMode: "continue"`。
  - 文档：[`MIGRATION-3.0.md`](./MIGRATION-3.0.md)；单测锁新默认。

### 变更

- **3.0 首刀：主入口瘦身（破坏性，策略 A 落地）**
  - `@dreamer/view` 主 barrel **不再** re-export 路由／表单／Resource。 请改用
    `@dreamer/view/router`、`/form`、`/resource`。
  - 主入口保留核心
    CSR（响应式、mount／hydrate、控制流、Suspense、调度、portal、HMR）。
  - 迁移：[`MIGRATION-3.0.md`](./MIGRATION-3.0.md)／
    [`../en-US/MIGRATION-3.0.md`](../en-US/MIGRATION-3.0.md)。
  - 包版本 **3.0.0**；本版按 §5.6 发 **JSR**（推 `v3.0.0` tag 由 Actions
    发布）。
  - 水合默认见同版 **R1／R3**（省略 → DEV `assert`／生产 `remount`）。
  - 原经主入口拉集成的 consumer-bundle 夹具改走子路径；刷新 size／consumer
    基线。
  - 库主入口 minify **约 44.3 KiB → 约 33.4 KiB**（瘦身＋本战役 DX／安全后已刷
    size 基线）；`export *` 相对 `/reactivity` 溢价约 **3.0×** minify。

### 新增

- **P2：SSR 静态属性折叠对齐 CSR template（非破坏）**
  - `generate: "ssr"` 对 `isStaticExpression`
    属性（`+`／三元／`&&`／`||`／`??`／ `typeof`／`void`／`satisfies`／静态
    style 对象等）用与 CSR 同源的 `serializeStaticAttrValue`
    折进字符串，避免运行期拼接与 style 的 `[object Object]`。
  - 动态属性（如 `class={color()}`）仍保留表达式。
  - 语料 32→**35**；`staticDomOpFreeRatio` 约 **0.7429**（26/35）。

### 新增

- **P2：编译期折叠静态 `true && <JSX>`／假值短路（非破坏）**
  - `true && <JSX>`／非空串／非 0 数字 `&& <JSX>` → 直接 JSX；`false`／`null`／
    `undefined` `&& <JSX>` → 省略；`false`／`0`／`""`／`null` `|| <JSX>` → JSX；
    `true || <JSX>` → 省略（对齐 `insert` 跳过 boolean）。
  - 静态三元 `true ? <A> : <B>` 取分支（无 `memo`）；全静态分支并入 `template`。
  - CSR／SSR 同规则；SSR omit 不写 `+ null`（避免拼出 `"null"` 文本）。
  - **不**折叠：`0 &&`／`"" &&`（运行时为文本节点）、动态条件、`cond() &&`。
  - 语料 28→**32**；`staticDomOpFreeRatio` 约 **0.7188**（23/32）。

### 新增

- **P2：SSR 静态子文本折叠对齐 CSR template（非破坏）**
  - `generate: "ssr"`
    对可提升静态子文本（`+`／模板串／三元／数字等）折成字面量并
    `escapeForText`，与 CSR `template()` 同
    helper（`serializeLiftableStaticTextChild`）。
  - SSR Fragment 也走字符串拼接路径（不再误用 `createDocumentFragment`）。
  - **仍不提升**：`&&`／`||`／`??`、null／boolean、空串 `""`。
  - 语料 26→**28**（`ssr-static-text-concat`／`ssr-static-text-escape`）；
    `staticDomOpFreeRatio` 约 **0.6786**（19/28）。

### 新增

- **P2：编译器静态子文本 `+` 拼接提升进 template（非破坏）**
  - `{"hello" + " world"}`／静态模板串／静态三元／数字字面量等子文本写入
    `template(...)`，省 `walk`+`insert`（及由此产生的 Effect）；`escapeForText`
    转义 `&<>`。
  - **不**提升：`&&`／`||`／`??`、null／boolean、空串 `""`（与 `insert` 空
    Text／占位 路径保持一致，避免 DOM 分叉）。
  - 语料 23→**26**（`static-text-concat`／`static-text-template-ternary`／
    `static-text-mixed`）；`staticDomOpFreeRatio` 基线约 **0.6538**（17/26）。

### 修复

- **编译器：静态 `??` 属性折叠进模板（非破坏）**
  - `null ?? "x"`／`void 0 ?? "x"` 等可静态判定的空值合并，正确序列化为右侧值进
    `template(...)`，不再把 `null ?? …` 原文写进 HTML。
  - `"" ?? "x"` 仍保留空串（`??` 不把空串当 nullish）；用 AST 判定，避免与
    `NullKeyword`→`""` 的序列化混淆。
  - 不改响应式属性路径；Identifier `undefined` 仍走既有非静态路径。

### 新增

- **P0-3 续：编译器静态语料／golden 扩面（度量锁，非破坏）**
  - 语料 19→**23**：补 `static-and-or`／`static-typeof-void`／`static-nullish`／
    `static-satisfies`，锁定已有 `&&`／`||`／`typeof`／`void`／`satisfies`
    与修复后的 `??` 提升；`staticDomOpFreeRatio` 基线约 **0.6522**（15/23）。
  - 刷新 `compiler-coverage-baseline.json` 与 goldens；单测断言语料条数与静态无
    `walk`／`setAttribute`。

### 新增

- **P2：DevTools Owner 树点击高亮 DOM（非破坏）**
  - 点击「树」节点（或
    `selectNode`）会标出选中态（`aria-selected`＋左侧强调条）， 并在页面上画出该
    Owner 对应 DOM 的轮廓。
  - 仅 `VIEW_DEV`：`createRootTracked`／`mountDevtoolsOverlay` 安装
    Owner→元素钩子， `jsx()` 在调用时读取。未安装则不记录、不改应用 DOM。overlay
    仍不引用 `src/i18n.ts`。
  - 关闭面板或卸载会去掉轮廓。纯 Signal 节点显示「没有已连接的 DOM」。

- **P2：DevTools overlay DX+（examples Owner dogfood，非破坏）**
  - `examples/src/main.tsx` 在 `VIEW_DEV` 下用 `createRootTracked` 挂载，打开
    overlay「树」可见真实 Owner 节点（普通 `mount`／`createRoot`
    不会自动登记）。
  - 空树文案说明
    `createRootTracked`／`trackRoot`／`mountDevtoolsOverlay({ owner })`
    （中英跟页面 lang）；过滤无匹配与无根文案区分。
  - 浮动按钮 HMR 绿点用稳定的 ok／warn／err／off class + title。

### 修复

- **DevTools：路由 loading→页面扩张不再误报 REMOUNT-CHURN（非破坏）**
  - `detectOwnerRemountChurn` 豁免一次性「小占位 → 大页面」扩张（路由首屏
    loading 壳→页面）。
  - examples layout 把 `path()`／`theme()` 收到属性
    getter，避免顶层订阅导致切主题整树 remount。
  - 等大壳重建仍告警（预期）。

- **JSR slow types**：`noteRemount`／`detectRemountChurn` 的 `now` 参数补显式
  `number`，通过 `deno publish` 公共 API 检查。

- **DevTools overlay 顶栏**：加强
  `.head { justify-content: space-between;
  width: 100% }`，刷新／关闭在各种布局下仍靠右。

### Fixed

- **DevTools overlay 顶栏**：补 `.head-brand`／`.head-actions`，刷新／关闭靠右；
  `bindDrag` 排除 `button`／表单控件，避免 pointer capture 吞掉点击。

### Added

- **P2：DevTools overlay 中英双语（跟页面语言，非破坏）**
  - 浏览器安全：`src/devtools/overlay-l10n.ts` +
    `src/devtools/locales/{en,zh}.json` 提供面板文案。
  - 跟
    `document.documentElement.lang`／`html[lang]`（MutationObserver＋refresh）；
    **无**语言切换 UI。
  - **不** import `src/i18n.ts`／`$tr`／`@dreamer/runtime-adapter`（避免
    `node:*` 打进浏览器打包）。
  - 仍仅 `VIEW_DEV`；size／consumer-bundle **基线不抬**。

### 变更

- **依赖**：`@dreamer/server` 升至 `^1.3.0`（JSR／npm:@jsr），以使用
  `__DREAMER_HMR__` + `claimUi`（overlay 可藏独立 HMR 胶囊）。

### 新增

- **P2：DevTools overlay 并入 HMR 状态（非破坏）**
  - Overlay 检测 `globalThis.__DREAMER_HMR__`（`@dreamer/server` DEV 客户端），
    `claimUi` 隐藏独立 HMR 胶囊；Overview → HMR 展示连接／更新统计；卸载释放
    claim。
  - 无桥时降级提示，不影响胶囊。仍仅 `VIEW_DEV`；基线**未**抬。
  - 单测 mock 桥；联调使用 `@dreamer/server@^1.3.0`（JSR 已含桥）。

- **P2：DevTools 浮动面板加码（多 tab 探查，非破坏）**
  - 面板 tab：Overview／Tree／Signals／Warnings／Settings；Owner
    树展开＋节点详情； 警告点击跳转 Tree path；Signals
    搜索；`⌘/Ctrl+Shift+D`、Esc、拖拽贴边、 localStorage 记忆。
  - `/devtools`
    探针：`inspectOwnerIndexed`／`flattenIndexedOwner`／`getOwnerByPath`；
    警告可选 `path` 深链。
  - 仍仅 `VIEW_DEV`；基线**未**抬；文档已更新。
  - 禁 JSR／npm；运行时默认语义不变。

- **P2：DEV 浮动 DevTools 面板（对齐 Next 指示器，非破坏）**
  - 新子路径 `@dreamer/view/devtools/overlay`：`mountDevtoolsOverlay`／
    `unmountDevtoolsOverlay`／`getDevtoolsOverlay`——角标＋毛玻璃面板
    （Overview／Warnings／Sources）。需 `VIEW_DEV`，否则不建 DOM。
  - 仅复用 `/devtools` API；**不**进主 barrel／size／consumer-bundle 测量入口
    （基线**未**抬）。examples 在 `examples/src/main.tsx` 的 `if (VIEW_DEV)`
    下挂载。
  - 文档 [`P2-devtools-overlay-ui.md`](./P2-devtools-overlay-ui.md)／
    [`../en-US/P2-devtools-overlay-ui.md`](../en-US/P2-devtools-overlay-ui.md)；
    单测 `tests/unit/devtools/overlay.test.ts`。
  - 禁 JSR／npm；**未**改运行时默认语义。

- **P2：DEV-only 过订阅／卸挂再挂警告（§5.1，非破坏）**
  - 扩展 `@dreamer/view/devtools`：`detectWideSubscriptions`／
    `detectOversubscribe`、`noteRemount`／`detectRemountChurn`、
    `detectOwnerRemountChurn`、`enableOversubscribeWarnings`（显式 opt-in； emit
    需 `VIEW_DEV`）。
  - **无** `createSignal`／`createRoot`／`insert` 挂钩；size／consumer-bundle
    **未**抬基线（仍不进测量入口）。
  - 文档 [`P2-dev-warn-oversubscribe.md`](./P2-dev-warn-oversubscribe.md)／
    [`../en-US/P2-dev-warn-oversubscribe.md`](../en-US/P2-dev-warn-oversubscribe.md)；
    单测 `tests/unit/devtools/oversubscribe-warn.test.ts`。
  - 禁 JSR／npm；**未**改运行时默认语义。

- **P2-4：DEV-only DevTools（Owner 树／订阅数，非破坏）**
  - 新子路径 `@dreamer/view/devtools`：`inspectOwner`／`summarizeOwnerTree`、
    `getTrackedRoots`、`getSignalObserverCount`、`snapshotRegistrySources`、
    `countUpstream`／`countDownstream`（无浏览器扩展／UI 壳）。
  - **无** `createSignal`／`createRoot` 热路径挂钩（探针 Observer＋可选
    `trackRoot`／`createRootTracked`）；**不**从主 barrel／`/reactivity`
    re-export， 故 size／consumer-bundle **未**抬高基线数字。
  - 文档 [`P2-4-devtools.md`](./P2-4-devtools.md)／
    [`../en-US/P2-4-devtools.md`](../en-US/P2-4-devtools.md)；单测
    `tests/unit/devtools/`。
  - 禁 JSR／npm；**未**改运行时默认语义。

### 变更

- **P2：examples 子路径 dogfood（非破坏）**
  - 路由 codegen／`generateHydrationScript` 改走
    `@dreamer/view/router`／`/csr`； examples 手写源优先
    `/reactivity`／`/control-flow`／`/csr`／`/form`／`/resource`／`/ssr`； Bun
    `examples/package.json` 补齐子路径 `imports`。
  - 锁测：`examples-subpath-dogfood`＋codegen／hydrate 断言；文档
    [`P2-examples-subpath-dogfood.md`](./P2-examples-subpath-dogfood.md)／
    [`../en-US/P2-examples-subpath-dogfood.md`](../en-US/P2-examples-subpath-dogfood.md)。
  - 禁 JSR／npm；**未**改／放宽 `size:check`／`consumer:bundle:check` 基线数字。

### 变更

- **P1-4：Router 拆 match／history／Link + SSR 同构加强（非破坏）**
  - 源码边界：`src/integrations/router/{types,match,history,link}.ts`；
    `src/integrations/router.ts` 仍为 barrel，公开 API／行为不变。
  - SSR：补测 `matchRoute` ↔
    `createRouter({ssr:true}).match`（splat／notFound）、 `start()` 可在 SSR
    实例上显式开启、`renderRouterToString` 与 match 同 pattern； 文档
    [`P1-4-router-split-ssr.md`](./P1-4-router-split-ssr.md)／
    [`../en-US/P1-4-router-split-ssr.md`](../en-US/P1-4-router-split-ssr.md)。
  - 禁 JSR／npm；**未**放宽 `size:check`／`consumer:bundle:check`／E2E 断言。

### 变更

- **P0-hotfix：gallery E2E 缩放点击被放大预览拦截（CI）**
  - 根因：先点 `＋` 后，Playwright 命中测试把 transform 后的预览
    （`cursor-grab`／img）当成挡住 `－`（ubuntu CI
    视口；`subtree intercepts
    pointer events`，60s）。本地常绿。
  - 修复：examples 控制条 `relative z-10`＋列 `overflow-hidden`；E2E 先 `－` 再
    `＋`（仍覆盖两按钮；断言 % 离开／回到
    100），限定在预览层内。**未**放宽断言； 禁 JSR／npm。

- **P0-hotfix：`e2e-examples` 钉 ubuntu-24.04（Playwright 1.59.1）**
  - CI 红因：`ubuntu-latest` 已是
    **26.04**；`playwright@1.59.1 install --with-deps chromium` 报
    `does not support chromium on ubuntu26.04-x64`。job 改钉
    **`ubuntu-24.04`**； deno cache 去掉 `examples/`（`routers.tsx` 由 E2E
    `beforeAll` 生成）。
  - 断言未放宽；禁 JSR／npm。

- **P0：examples 浏览器 E2E 入 CI（非破坏）**
  - 新增仅 ubuntu-24.04 的 workflow job `e2e-examples`：安装 Playwright Chromium
    `1.59.1`（`--with-deps`）并跑 `deno task test:e2e`；失败即红。**未**放宽断言
    （含 form `agree`）。
  - 9-job Deno／Bun／Node × OS **unit＋integration** 矩阵保持无浏览器；注释写明
    为何不把 E2E 塞进 Windows／无浏览器 runner。
  - 文档：[`P0-e2e-into-ci.md`](./P0-e2e-into-ci.md)／
    [`../en-US/P0-e2e-into-ci.md`](../en-US/P0-e2e-into-ci.md)；README／
    TEST_REPORT 写清本地 `deno task test:e2e`／`deno test -A tests` 与 CI 关系。
  - 禁 JSR／npm；**未**放宽 `size:check`／`consumer:bundle:check`。

### 文档

- **P1-2：水合质量 opt-in 试点（`mismatchMode` · 2.x 加法，非破坏）**
  - 新增 [`P1-2-hydration-opt-in-pilot.md`](./P1-2-hydration-opt-in-pilot.md)／
    [`../en-US/P1-2-hydration-opt-in-pilot.md`](../en-US/P1-2-hydration-opt-in-pilot.md)：
    文档化 `continue`／`assert`／`remount`
    与推荐用法；说明渐进／分片水合钩子**尚未**提供。
  - `/csr` 加法导出类型 `HydrationMismatchMode` 与
    `resolveMismatchMode`（主入口本已 `export *` hydration）；单测锁死默认
    **`continue`**；examples `/runtime` 三档试点。
  - **未**改生产默认 `mismatchMode`（仍 `continue`）；禁 JSR／npm；**未**放宽
    `size:check`／`consumer:bundle:check`／E2E 断言。

### 修复

- **P0-hotfix：examples form E2E `page.evaluate` 宿主超时（非破坏）**
  - 根因：`/form` 示例 `createForm` 规则要求勾选 `agree`；E2E
    未勾选即点「立即提交」， `handleSubmit` 不进入 onValid →
    「提交成功」永不出现。`t.browser.waitFor` 宿主 timeout 与 Playwright
    `waitForFunction` 同值，条件不成立时易误报 `page.evaluate` 宿主超时
    （非业务主线程卡死／非 CDP 必挂）。
  - 修复：勾选「我已阅读并同意服务条款」后再提交；用 Playwright heading locator
    等待 「提交成功」；重置后断言用户名恢复为初始值
    `dreamer`。**未**放宽断言；E2E **未**入 CI 矩阵。
  - 禁 JSR／npm。

### 修复

- **P0-hotfix：examples 从 `/reactivity` 导入 `batch` 失败（非破坏）**
  - 根因：`batch` 实现在 `scheduler/batch`，主入口／`/scheduler`／`/csr`
    已导出，但 `src/reactivity/mod.ts` **未** re-export；README §7.4 与
    `examples/.../signal` 却从 `@dreamer/view/reactivity` 导入 → `deno task dev`
    报 `No matching export ... "batch"`。
  - 修复：在 `/reactivity` **便利 re-export** `batch`（规范入口仍为
    `/scheduler`）；同步 README（根／zh／en）子路径表说明。
  - **无**运行时语义变更；禁 JSR／npm；**未**放宽
    `size:check`／`consumer:bundle:check`。

### 文档

- **P1-1：主入口 barrel 弃用预告（策略 A · 2.x 加法，非破坏）**
  - 新增
    [`P1-1-main-entry-deprecation-preview.md`](./P1-1-main-entry-deprecation-preview.md)／
    [`../en-US/P1-1-main-entry-deprecation-preview.md`](../en-US/P1-1-main-entry-deprecation-preview.md)：
    子路径优先、迁移步骤、与 P0／P0-2 体积关系；**不**删
    export、**不**改运行时默认。
  - `src/mod.ts` 模块级 JSDoc `@deprecated`（**无**运行时 `warn`／副作用）。
  - README（根／zh／en）「便捷全家桶」与架构 §
    标明弃用预告并互链；分析索引更新。
  - **未**放宽 `size:check`／`consumer:bundle:check` 基线；禁 JSR／npm；**非**
    3.0 瘦身落地。

### 新增

- **P0-2：消费方／examples bundle analyze + 独立体积预算（非破坏）**
  - 新增
    `scripts/consumer-bundle/`：夹具覆盖具名导入、`export *`／namespace、examples
    主入口镜像与 API 并集； `measure.mjs --write` →
    `consumer-bundle-baseline.json`；
    `check.mjs`／`deno task consumer:bundle:check` 默认 **+5%**；CI ubuntu
    `consumer-bundle-check`。
  - 关键结论（esbuild）：具名从主入口 vs 子路径 minify **Δ≈0**；`export *`
    主入口相对 `/reactivity` 约 **+34 KiB minify（~4.26×）**／**+12 KiB gzip**。
  - 文档：[`P0-2-consumer-bundle-analyze.md`](./P0-2-consumer-bundle-analyze.md)／
    [`../en-US/P0-2-consumer-bundle-analyze.md`](../en-US/P0-2-consumer-bundle-analyze.md)。
  - **未**放宽既有
    `size:check`／`bundle-size-baseline.json`；**无**运行时语义变更；禁
    JSR／npm。

### 文档

- **P0-4：组件作者指南（Memo／ref／订阅边界，非破坏）**
  - 新增 [`P0-4-component-author-guide.md`](./P0-4-component-author-guide.md)／
    [`../en-US/P0-4-component-author-guide.md`](../en-US/P0-4-component-author-guide.md)：
    心智模型（setup 一次）、**勿顶层读 Signal 致整段替换**、Memo
    何时用／勿当稳定仓库、 `ref(null)` 瞬态与 `isConnected`、Effect
    订阅边界、`Context` 勿传裸函数 value、 受控 props 传
    Signal／getter；沉淀自分析 P0-4 与 ui-view 踩坑注释。
  - README §二十二／§二十五互链；**无**运行时语义变更；禁 JSR／npm。

### 修复

- **CI：消除 Node 20 动作在 Node 24 runner 上的弃用警告**
  - `actions/checkout@v4` → `@v5`，`actions/setup-node@v4` → `@v5`（均
    `runs.using: node24`）。
  - 去掉 workflow 级
    `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24`（升版后不再需要强制）。
  - **未**改业务测 Node 矩阵（仍为 22）；禁 JSR／npm。

### 新增

- **P0-3：编译器静态子树覆盖率基线 + golden（非破坏）**
  - `scripts/compiler-coverage/`：19 条 JSX 语料；`measure.ts --write` →
    `compiler-coverage-baseline.json` + `goldens/*.out.txt`；
    `check.ts`／`deno task compiler:coverage:check` 精确对齐指标与 golden 全文。
  - 指标（compile
    body）：`template`／`walk`／`insert`／`setAttribute`／`setProperty`／
    `spread`／`memo`／path；`staticDomOpFreeRatio` 基线约 **0.5789**（11/19）。
  - 单测 `tests/unit/compiler/golden.test.ts`；CI ubuntu
    `compiler-coverage-check`。
  - 文档：[`P0-3-compiler-static-coverage-and-golden.md`](./P0-3-compiler-static-coverage-and-golden.md)／
    [`../en-US/P0-3-compiler-static-coverage-and-golden.md`](../en-US/P0-3-compiler-static-coverage-and-golden.md)。
  - **无**默认编译／运行时语义变更；禁 JSR／npm。

### 修复

- **P0-3 CI：golden 单测跨 Deno／Bun／Node**
  - `tests/unit/compiler/golden.test.ts` 不再使用
    `jsr:@std/path`／`Deno.readTextFile`； 改为 `@dreamer/runtime-adapter` 的
    `dirname`／`fromFileUrl`／`join`／`readTextFile`， 与既有 unit（如
    `version.test.ts`／`routers-codegen.test.ts`）一致。断言与覆盖率指标不变。

### 新增

- **P0-1：真实页 Profiling 对照 + Signal／Effect／For／insert bench 入
  CI（非破坏）**
  - 新增 `tests/bench/insert.bench.ts`（静态文本／Signal
    thunk／数组子节点）；既有 `signal.bench.ts`（含 Effect）与 `for.bench.ts`
    一并纳入门禁。
  - `scripts/bench-baseline/`：`measure.mjs --write` → `bench-baseline.json`；
    `check.mjs`／`deno task bench:check` 按 **avgNs ≤ 基线 +100%**（可调）； CI
    ubuntu `bench-check` 使用 `BENCH_BUDGET_PCT=300` 防数量级回退、减 flake。
  - 文档：[`P0-1-profiling-and-bench-ci.md`](./P0-1-profiling-and-bench-ci.md)／
    [`../en-US/P0-1-profiling-and-bench-ci.md`](../en-US/P0-1-profiling-and-bench-ci.md)；
    可选本地探针 `scripts/profiling/local-probe-example.ts`（**不进** `src/`
    热路径）。
  - **无**运行时默认语义变更；禁 JSR／npm。

### 文档

- **分析文档治理（P1-6，仅文档）**
  - 入库现行
    [`view-framework-analysis.md`](./view-framework-analysis.md)（v2.2.0／2026-11-03）。
  - 新增
    [`分析文档状态.md`](./分析文档状态.md)／[`../en-US/analysis-doc-status.md`](../en-US/analysis-doc-status.md)：标明本地
    `analysis/`（gitignore）中 v1／早期架构文为过时／漂移，并指向现行分析与
    README。
  - 本地 `analysis/` 对应旧文加水印；修订
    [`3.0.0-规划分析.md`](./3.0.0-规划分析.md) 相关链接；中英 README §25
    增加入口。
  - **无**运行时／导出变更；禁 JSR／npm。

### 修复

- **体积门禁：压 `/form` 入口（不改阈值、不刷基线）**
  - Form `field(as)`／`messageFromSafeParse` 胶水保留；收紧 `field` 实现（统一
    `onChange`、省略默认 `"text"` 字面量等），使 `@dreamer/view/form`
    minify／gzip 回到基线 **+5%** 内。
  - **未**放宽 `size:check` 阈值、**未**改 CI job、**未**刷新
    `bundle-size-baseline.json`；禁 JSR／npm。

### 新增

- **Form checkbox／select／schema 桥（2.x 加法）**
  - `field(name, { as? })`：可选
    `checkbox`／`select`／`textarea`／`number`；省略第二参时与旧版文本绑定兼容。
  - 导出 `messageFromSafeParse`：把类 Zod `safeParse` 结果映射为 `rules`
    文案（无 schema 运行时依赖）。
  - 示例页 `examples/src/views/form` 覆盖 checkbox／select／schema 桥；中英
    README §16 同步。
  - 单测补 checkbox／select／`messageFromSafeParse`。**禁** JSR／npm 发版。

### 新增

- **体积 CI 门禁（2.x 非破坏）**
  - `scripts/size-baseline/check.mjs`＋`deno task size:check`：对照已提交
    `bundle-size-baseline.json`，主入口与关键子路径的 **minify／gzip(min)**
    不得超过基线 **+5%**（`Math.ceil`）；超限非 0 退出，可供 CI／本地
    preflight。
  - 阈值可用 `--budget-pct` 或 `SIZE_BUDGET_PCT` 覆盖；故意涨包则
    `deno task size:baseline` 刷新 JSON 并入库。
  - 基线已按 Resource
    Abort（`b0c8786`）后的当前体积重打（resource／主入口等随之更新）。
  - CI 增加 ubuntu `size-check` job。**无**运行时默认行为变更；禁 JSR／npm
    发版。

### 新增

- **Resource 可选 AbortSignal＋inflight 去重文档（2.x 加法）**
  - `createResource` 每次 load 向 fetcher 传入第二参 `{ signal: AbortSignal }`；
    source 变化／`refetch` 会 abort 上一趟；可选第三参 `{ signal }`
    供路由离开等外层取消。不传／不用 signal 时默认行为与现网一致； abort
    **不**写入 `error`。
  - 导出 `createInflightDedupe()`（按 key 复用 in-flight Promise；**非** HTTP
    缓存）。
  - 中英 README §11 同步 Abort／去重用法；补 `resource-abort` 单测。

### 文档

- **强推子路径导入（2.x 非破坏）**
  - 中英 README／入门默认示例改为优先
    `@dreamer/view/reactivity`／`/csr`／`/ssr`／`/router`／`/form`／`/resource`
    等； 主入口仅保留「便捷全家桶」小节，并引用 P0 体积数字（minify 主入口 ~43.5
    KiB vs `/reactivity` ~10.5 KiB）。
  - 修正架构说明中「不存在 /router／/csr」的过时表述；同步
    `docs/en-US/README.md`。
  - 仓库 `examples/` 与 `view-cli init`
    脚手架导入改为子路径；**无**运行时／导出破坏。

### 新增

- **P0 工程基线（体积／性能，非破坏）**
  - `scripts/size-baseline/`：用本仓库 esbuild 测量主入口与子路径
    （`reactivity`／`csr`／`ssr`／`router`／`form`／`resource`）的
    raw／minify／gzip； 命令 `node scripts/size-baseline/measure.mjs --write` 或
    `deno task size:baseline`。
  - `scripts/size-baseline/bundle-size-baseline.json`、`docs/zh-CN/P0-bench-baseline.md`、
    `analysis/P0-基线-体积与性能.md`（gitignore
    工作副本）／`docs/zh-CN/P0-基线-体积与性能.md`（入库）：可复现数字与「下一条
    2.x 优化」建议 （文档强推子路径导入）。
  - `deno task size:baseline`／`bench:baseline` 任务入口。

### 说明

- **无运行时／API 行为变更**；未发 JSR／npm；响应式内核未改。
- 真实页 Effect／DOM 计数：见报告「如何测」——本刀不向核心加计数器。

---

### 本版刻意不做

- **产品级渐进／分片水合**、**默认可中断 batch＋priority
  调度统一**、**每请求并发 SSR 隔离（ALS）**：仍 HOLD／禁默认时间分片。
- **虚拟列表进核心**、**重写响应式内核**。
- 战役内已落地编译器静态化续作、主入口瘦身（P2-1）与更严水合默认（P2-3）；上列
  SKIP 条作废。

## [2.2.0] - 2026-07-23

### 新增

- **Node.js 22+ 兼容** — `@dreamer/view` 现可运行于 Deno 2.9+、Bun 1.3+、
  Node.js 22+，核心运行时/编译器/响应式源码零改动。
  - `package.json`：`engines.node >= 22`，`test:node` 脚本经 tsx 执行。
  - `test-node.mjs`：Node 测试运行器——每文件在主进程执行（无 `--test`
    fork/IPC），规避测试向 stdout 输出时 "Unable to deserialize cloned data"
    问题。排除 E2E 与 Deno 专属集成测试。
  - `tsconfig.json`：Bundler 模块解析 + `dom` lib，跨运行时类型一致。
  - CI：9-job 矩阵（3 Deno v2.9 + 3 Bun + 3 Node 22，无 Chromium）。
- **CLI Node 支持**：`upgrade` 命令在 Node 上用 `npx jsr run`；`update` 命令 在
  Node 上用 `npm update`。`getRuntime()` 不再对 Node 抛错。

### 变更

- **deno.json**：全部 `@dreamer/*` 依赖升至 Node 兼容版本 （runtime-adapter
  ^1.2.2、i18n ^1.1.2、console ^1.1.0、esbuild ^1.3.0 等）；
  `compilerOptions.lib` 加 `deno.ns` 以在 `nodeModulesDir: "auto"` 加载
  `@types/node` 时保留 `import.meta.main`；`minimumDependencyAge: "0"`。
- **publish.yml**：移除 `deno check` 门槛（JSR 发布内部用 `--no-check`）； Deno
  升至 v2.9。

### 测试

- **Deno** 单元+集成 **394** / **Bun** **326** / **Node.js 22** **65/65 文件** —
  三端 0 失败。
- 排除 `tests/integration/dweb-import-ssr.test.ts` 于 Node CI（起 Deno 子进程，
  依赖 dweb 项目的 `deno.json`）。

---

## [2.1.0] - 2026-07-22

### 新增

- **按需子路径（tree-shake 友好，主入口仍完整 re-export）**：
  - `@dreamer/view/reactivity` — Signal / Effect / Memo / Owner / Store /
    Context
  - `@dreamer/view/scheduler` — `batch` / 优先级调度
  - `@dreamer/view/router` — `createRouter` / `Link` / …
  - `@dreamer/view/form` — `createForm`
  - `@dreamer/view/resource` — `createResource`
  - `@dreamer/view/control-flow` — `Show` / `For` / `Switch` / `ErrorBoundary`
    等
  - `@dreamer/view/csr` — CSR 聚合（signal + mount/hydrate + 控制流 +
    Suspense，无 SSR/router）
- **水合选项
  `HydrateOptions`**（第三参可为数组绑定表，或对象；**兼容**旧数组写法）：
  - `bindings` / `warnMismatch` / `onMismatch`
  - **`mismatchMode`**：`continue`（默认）| `assert` | `remount`
  - `getHydrationMismatches()` 读取本轮错位
- **`package.json` `sideEffects: false`**：利于 bundler 摇树。

### 变更

- **编译器**：组件静态/非响应式 props 不再包 `() => …`；静态 `&&` / `||`
  可折叠进 模板。
- **文档**：中英文 README 子路径表与示例；推荐按需导入写法。

### 测试

- 增补 `subpaths`、hydration assert/remount、编译器逻辑与/或 等用例。
- **Deno** 单元+集成 **394** / **Bun** 单元+集成 **326**，0 失败。

### 说明

- **无破坏性变更**：既有 `import { … } from "@dreamer/view"` 与
  `hydrate(fn, el, bindings[])` 仍有效。
- 主入口删除 re-export 瘦身属未来 **3.0** 议题，不在本版。

---

## [2.0.6] - 2026-07-22

### 安全

- **`setProperty` / URL 属性**：`href` / `src` / `action` 等经 `sanitizeUrl`
  消毒； 拦截 `javascript:` / `vbscript:` /
  `data:text/html`（含零宽字符与空白混淆）。
- **事件 handler**：仅接受函数；字符串 `onClick="..."` 等不再写入。
- **`on*` 判定**：第三字符须为大写（`onClick`），避免误伤 `open` / `once`
  等属性。
- **内联 style**：剥离 `expression(` / `javascript:`。
- **props 拒绝** `innerHTML` / `outerHTML` 直接写入（控制台警告）。

### 变更（性能 / 精简，公共 API 不变）

- **For + key 重排**：基于当前 DOM 行序的 **LIS** 最小移动；整序正确仍为 no-op；
  错位有安全兜底。
- **`insert`**：Signal 专用 Effect 快路径；数组插入统一 `isDomNode`。
- **escape / SSR**：`escapeForText` / `escapeForAttr` 单路径实现， `ssr-dom`
  复用共享转义。
- **编译器**：扩大静态表达式（`void` / `typeof` 字面量 / `satisfies` 等），
  更多属性进模板、更少 Effect；`isStaticExpression` 集中复用。
- **依赖**：`@dreamer/runtime-adapter` ^1.1.0、`@dreamer/test` ^1.1.10 等对齐。

### 测试 / 工程

- Bun：`bunfig.toml` 默认 preload `tests/unit/dom-setup.ts`（与 `package.json`
  test 脚本一致，避免隔离环境缺 DOM）。
- 增补：For 反转/洗牌与中间插入、props 安全、escape URL 混淆、编译器
  typeof/void、`for.bench.ts` 等。
- **Deno** 单元+集成 **384** / **Bun** 单元+集成 **317**，0 失败。

### 说明

- **无** 公共 API / `exports` 破坏性变更；适合作为 2.0.x 的 patch。
- Tree-shake 子路径已在 **2.1.0** 落地。

---

## [2.0.5] - 2026-07-10

### 修复

- **SSR 伪 DOM（Deno/Bun 无 document）**：`SsrElement` 补齐 **`hasAttribute`** /
  **`toggleAttribute`**；`style` 支持 **`removeProperty` / `setProperty` /
  `getPropertyValue`**；同步 **`id`** getter/setter。修复 dweb hybrid 等在
  `setProperty` 属性分支对 `null`/`undefined` props 时
  `TypeError: el.hasAttribute is not a function`。
- **`setProperty` 防御**：attribute 分支在宿主无 `hasAttribute` 时回退
  `getAttribute`，避免非 Element 宿主再次硬崩。

### 变更（SSR 伪 DOM 补全）

- **节点基类**：`nodeName`、`parentElement`、`isConnected`、`contains`、
  `hasChildNodes`、`lastChild`、`getRootNode`、`dispatchEvent`。
- **元素**：`classList`、`dataset`、`matches` / `closest`、
  `querySelector(All)`、`children` / `firstElementChild` / `lastElementChild`、
  `append` / `prepend` / `before` / `after` / `replaceWith`、NS 属性、
  `name`/`type`/`href`/`src`/`disabled`/`tabIndex`、`focus`/`blur` 空操作。
- **document**：惰性 `head` / `body`、`querySelector(All)`、`importNode`、
  `defaultView`。
- **简易选择器**：`*`、tag、`#id`、`.class`、`[attr]`、`[attr=value]`、空格后代、逗号
  OR。

### 测试

- 新增并扩展 `tests/unit/runtime/ssr-dom-element-api.test.ts`（**18** 条）：
  属性/NS、style、setProperty null、classList 全套、dataset、matches/closest/
  query（含后代与逗号）、节点关系、Text/Comment、append/before/after/replaceWith、
  反射属性、innerHTML、document.head/body/importNode、Fragment、renderToString。
- **Deno + Bun** 均通过。

---

## [2.0.4] - 2026-07-10

### 新增

- **路由 SSR 同构**：`CreateRouterOptions.url` / `ssr`、`parseRouterUrl`、
  `matchRoute`；`@dreamer/view/ssr` 的 `renderRouterToString` 一站式渲染。
- **路由 render**：带 `params`/`query` 的同步页面组件不再误走异步 Resource
  （避免 SSR 空 HTML）。
- **编译器**：扩大静态表达式提升（三元、模板串、`as`/非空断言）；模块级 `walk`
  路径常量 `_path$N`；明显静态属性更少 Effect。
- **受控输入**：IME 组合期禁止回写 `value`；与 DOM 按字符串比较；必要时尽量
  恢复选区。
- **Bench**：`tests/bench/signal.bench.ts` 与 `deno task bench`。
- **测试**：Router SSR、焦点/IME、escape、For 键控无壳、编译器静态用例等。

### 变更

- **For + key**：注释锚点替代 `span` 壳；顺序正确时跳过重排；仅追踪 item 以便
  纯重排复用节点。
- **Signal**：生产环境匿名信号不进全局 registry；`VIEW_DEV` 下仍注册以支持 HMR。
- **Store**：匿名 id 不再使用 `Error().stack`；代理 set 使用 `Object.is`。
- **运行时微优化**：mount 清空、template 有界缓存、className/cssText 同值跳过、
  priority drain 缓冲、path 分段、form errors 初值、SSR stringify、cleanNode
  等热路径分配收敛。
- **文档**：中英文 `TEST_REPORT.md` 更新（Deno 单元+集成 359 通过）。

### 修复

- **失焦/丢光标**：number Signal 与 DOM 字符串 `value` 不再每键强制赋值；IME
  组合期间不冲刷输入框。

---

## [2.0.3] - 2026-07-06

### 变更

- **依赖**：`@dreamer/esbuild` 由 `^1.1.9` 升至 `^1.2.0`（`deno.json` 与
  `package.json` 同步），获得 jsr: 运行时回退与动态 `import()` 缓存覆盖。

### 新增

- **响应式（`signal.ts`）**：`Observer` 新增 `hasObservers` 标记，替代 `notify`
  / `notifyCheck` 中的 `"observers" in` 运行时检查，避免原型链遍历 开销。
- **响应式（`signal.ts`）**：`cleanupObserver` 断开订阅时清理 `Subscription`
  节点的交叉引用（source/observer/prev/next 指针），辅助 GC 回收。
- **响应式（`owner.ts`）**：`adoptChild` 用 `Set` 做 O(1) 包含检查替代
  `Array.includes` O(n)；`cleanNode` 移除时同步清理 Set。
- **调度器（`batch.ts`）**：`runPendingSlice` 原地交换 pending 数组，不再
  `[...core.pending]` 展开，避免每次 flush 分配新数组。
- **测试**：新增 `cycle-detection`、`signal-optimization`、`insert-reactive`
  单元测试。

### 修复

- **响应式（`effect.ts`、`memo.ts`）**：Memo 上游检测由 `"run" in sub.source`
  改为 `typeof run === 'function'`，避免非 Memo 源恰好有 `run` 属性时的误判。

---

## [2.0.2] - 2026-04-18

### 变更

- **依赖**：`deno.json` 中 JSR 版本区间上调 — `@dreamer/server` 至 `^1.1.2`、
  `@dreamer/test` 至 `^1.1.3`、`@dreamer/plugins` 至 `^1.1.0`；`package.json` 中
  npm 别名与之对齐。
- **示例**：`examples/package.json` 与 `examples/deno.json` 中将
  `@dreamer/plugins` 调至 `^1.1.0`、`@dreamer/esbuild` 调至 `^1.1.6`。

## [2.0.1] - 2026-04-10

### 新增

- **`RefObject<T>`**：**`current`** 必存在（初始可为 `null`）；**`createRef`**
  现返回 **`RefObject<T>`**，便于类型收窄。
- **`MaybeAccessor<T>`** 与 **`readAccessor`**：控制流入参可为**静态值**、**零参
  getter** 或 **`createSignal` 元组 getter**；用于
  **`Show`**、**`For`**、**`Index`**、**`Match`**、
  **`ErrorBoundary.resetKeys`**。
- 主包再导出 **`isSignal`**、**`readAccessor`**、**`unwrap`**，供组件库与
  `insert` 对 Signal/函数的判定保持一致。
- **`@dreamer/view/jsx-runtime`** 与 **`jsx` 一并再导出 **`createRef`**、**
  `getDocument`**， 仅打 JSX 子路径时也可使用 ref 容器。
- **`createRef` / `getDocument` JSDoc** 与 **`mod.ts`** 架构说明补充。

### 修复

- **`insert`（数组）**：子项**依次插入真实父节点**，不再经
  **`DocumentFragment`** 中转（fragment 进文档后会被搬空，Effect
  仍指向已脱离文档的 fragment，导致多节点场景 如密码多行不可见等问题）。
- **数组段**：尾锚注释 **`<!--view:array-end-->`** + **`WeakMap`**
  记录首节点，响应式重跑时 整段摘除/替换；文档说明勿再套 **`display:contents`
  壳**（会破坏 Tailwind **`space-y-*`**、 **`:first-child`**
  等）；**`<details>`** 多子路径保证 **`summary`** 为首个**元素**子节点，
  满足内容模型。
- **事件委托**：**`onMouseEnter` / `onMouseLeave` / `onPointerEnter` /
  `onPointerLeave`** 改为元素上 **直连 `addEventListener`**（上述事件不冒泡到
  `document`**）。
- **DOM 属性**：**`id`**、**`name`**、**`for`** 等在值为 **`undefined` /
  `null`** 时 **移除特性**，避免浏览器写成字面量 **`"undefined"`**（破坏 label
  与表单语义）。

### 变更

- **`ViewRefObject`**：标明为宽松形态（**`current`** 可选）；**`RefObject`** 为
  **`createRef`** 的严格返回类型。

### 测试

- 补充
  **`insert`**（数组、**`<details>`**）、**`props`**（非冒泡事件、移除属性）、
  **`dom`/ref**、**控制流 `MaybeAccessor`** 等单元测试。

## [2.0.0] - 2026-04-06

本版本将 **2.0.0** 作为文档与发布基线。下文按能力维度**汇总框架提供的功能**（与
1.x 逐条差异无关）。

### 响应式与状态

- **Signal**：同一返回值支持 **`.value`**、调用式 **`s()` / `s(x)`**、元组解构
  **`const [get, set] = createSignal(initial)`**；可选**具名信号**便于
  HMR/调试。
- **Effect**：**`createEffect`**、偏同步的 **`createRenderEffect`**（响应式 DOM
  属性等）；依赖收集与 Owner 上的清理。
- **Memo**：**`createMemo`** 与别名 **`memo`**。
- **批处理与调度**：**`batch`**、**`untrack`**，以及 **`scheduler/batch`**、
  **`scheduler/priority`** 的微任务/优先级排空。
- **生命周期与错误**：**`onMount`**、**`onCleanup`**、**`onError`**、
  **`catchError`**，与 **ErrorBoundary**、Owner 冒泡配合。
- **延迟与过渡**：**`createDeferred`**、**`useTransition`**、
  **`startTransition`**。
- **Selector**：**`createSelector`**，列表选中态等按 key 缓存，避免整表重算。
- **Context**：**`createContext`**、**`Provider`**、**`useContext`**（透明
  Provider，不新建 Owner）。
- **Store**：深度代理、**`setState`**、**`produce`**、**`reconcile`**，可选
  **具名单例**与 **persist**（**`key`**、**`storage`**、**`serialize`** /
  **`deserialize`**）；数组根状态有独立更新路径。

### 运行时与 DOM

- **无虚拟 DOM**：JSX 为 Thunk；**`insert(parent, value, current?, before?)`**
  做细粒度 DOM 更新与订阅。
- **`template` / `walk`**：静态 HTML 克隆与路径寻址，供编译产物与高级用法。
- **属性与事件**：**`setProperty`**、**`spread`**、**`setAttribute`**，委托事件与
  受控输入；**`getDocument`**、**`createRef`** 安全访问文档与 ref。
- **挂载**：**`mount`**（清空容器、处理 **`data-view-cloak`**）、**`hydrate`**
  （可选编译器 **binding map**）；**`createRoot` + `insert`** 拿 **`dispose`**
  做整树卸载。

### 控制流与异步 UI

- **组件**：**`Show`**、**`For`**、**`Index`**、**`Switch` / `Match`**、
  **`Dynamic`**、**`lazy`** + **`Suspense`**。
- **异步数据**：**`Suspense`**、**`createResource`**（含 **`source + fetcher`**
  重载），loading/error、**`mutate` / `refetch`**；含 **ErrorBoundary** 恢复后
  对新边界的再注册。
- **错误边界**：**`ErrorBoundary`**，**`fallback`**、**`reset`**、**`resetKeys`**。
- **传送门**：声明式 **`Portal`** 与命令式 **`createPortal`**（亦可从
  **`@dreamer/view/portal`** 单独引用）。

### 路由、配置与 CLI

- **SPA 路由**：**`createRouter`**、**`mountWithRouter`**、**`Link`**、
  **`useRouter`**、**`navigate` /
  `replace`**，动态段、尾缀捕获、**`beforeEach`**、
  **`basePath`**、滚动行为、可选同源 **`a`** 委托、**`router.render()`** 做布局
  嵌套。
- **文件式工程**（**`view-cli init`**）：**`view.config.ts`**、**`src/views/`**
  约定（**`_app`**、**`_layout`**、**`_loading`**、**`_404`**、**`_error`**），由
  扫描生成的 **`src/router/routers.tsx`**，支持
  **`routePath`**、**`metadata`**、 **`inheritLayout`**、**`loading`**
  等静态解析（扫描器不依赖 JSX 环境的动态 **`import()`**）。
- **服务端辅助**：**`loadViewConfig`**、布局链、**`generateRoutersFile`**、
  **`createApp`**，dev/prod 服务与构建编排（见 **`server/core`**）。
- **全局 CLI**：安装 **`deno run -A jsr:@dreamer/view/setup`** 后使用
  **`view-cli init | dev | build | start | upgrade | update | version`**；CLI
  与框架文案内置 **i18n**。
- **CSR 客户端构建映射**：**`toClientConfig`** 将 **`view.config` 的
  `build.sourcemap`** （**`boolean` 或对象**）传入 **`@dreamer/esbuild` 的
  `ClientConfig.sourcemap`**； 仅在布尔或未配置时写入
  **`bundle.sourcemap`**，避免对象形式的 map 配置被压成 **`true`**，保证生产构建
  source map 选项生效（**`dev`** 仍为 HMR 强制 sourcemap）。

### 表单

- **`createForm`**：**`field(name)`**（**`value` + `onInput`**），可选
  **`rules`**、 **`validate` / `validateField`**、**`validateOn`**（**`submit` /
  `change` / `blur`**）、**`handleSubmit`**、**`reset`**，Store 型 **`data` /
  `errors`**，**`produce`** 更新。

### 编译器、优化与 SSR

- **`@dreamer/view/compiler`**：**`compileSource`**、**`transformJSX`**，DOM/SSR
  生成、水合标记、HMR 包装注入，分析器与路径生成、指令转换等。
- **`@dreamer/view/optimize`**：**`optimize`** 压缩 **`template("…")`** 字面量，
  **`createOptimizePlugin`** 接入 esbuild。
- **`@dreamer/view/ssr`**：**`renderToString`**、**`renderToStringAsync`**、
  **`renderToStream`**、**`generateHydrationScript`**，极简 SSR **`document`**
  与 **`enterSSRDomScope` / `leaveSSRDomScope`**、**`queueSsrAsyncTask`**、
  **`registerSSRPromise`**、**`isServer`** 等。

### 开发体验

- **HMR**：**`createHMRProxy`**（**`VIEW_DEV`** 下由 CLI/编译注入为主）。
- **JSX 运行时**：**`jsx` / `jsxs` / `Fragment`** 与 dev 入口，兼容 Deno/Bun 对
  **`jsxDEV`** 的解析需求。
- **类型**：**`@dreamer/view/types`** 导出 **`VNode`**、**`JSXRenderable`**
  等公共类型。

### 已发布的子路径（与 JSR `deno.json` 一致）

**`.`**、**`./types`**、**`./cli`**、**`./setup`**、**`./jsx-runtime`**、
**`./jsx-dev-runtime`**、**`./portal`**、**`./compiler`**、**`./optimize`**、
**`./ssr`**。除单独子路径说明外，上述能力均可从**主入口**使用。

### 破坏性变更

- **npm `package.json` 的 `exports`**：移除
  **`./csr`**、**`./hybrid`**（仅指向主 入口的别名），请改用主包导出；新增
  **`./portal`** 与 JSR 对齐。
