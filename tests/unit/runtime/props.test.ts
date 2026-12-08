import "../dom-setup.ts";
import { describe, expect, it } from "@dreamer/test";
import { setAttribute, setProperty, spread } from "@dreamer/view";
import { createSignal } from "../../../src/reactivity/signal.ts";

describe("runtime/props", () => {
  it("静态属性：应当正确设置 className 和 style", () => {
    const el = document.createElement("div");
    setProperty(el, "className", "box");
    setProperty(el, "style", { color: "red", marginTop: "10px" });

    expect(el.className).toBe("box");
    expect((el as HTMLElement).style.color).toBe("red");
    expect((el as HTMLElement).style.marginTop).toBe("10px");
  });

  it("className 同值重复设置仍保持正确", () => {
    const el = document.createElement("div");
    setProperty(el, "className", "box");
    setProperty(el, "className", "box");
    expect(el.className).toBe("box");
    setProperty(el, "class", "card");
    expect(el.className).toBe("card");
    setProperty(el, "className", null);
    expect(el.className).toBe("");
  });

  it("普通属性 / setAttribute 同值重复设置保持正确", () => {
    const el = document.createElement("div");
    setProperty(el, "id", "a");
    setProperty(el, "id", "a");
    expect(el.id).toBe("a");
    setProperty(el, "title", "t1");
    setProperty(el, "title", "t1");
    expect(el.getAttribute("title")).toBe("t1");
    setProperty(el, "title", "t2");
    expect(el.getAttribute("title")).toBe("t2");
    setProperty(el, "title", null);
    expect(el.hasAttribute("title")).toBe(false);
  });

  it("spread(null/undefined) 不抛错", () => {
    const el = document.createElement("div");
    spread(el, null);
    spread(el, undefined);
    expect(el.attributes.length).toBe(0);
  });

  it("style 对象更新：省略的键应从内联样式移除", () => {
    const el = document.createElement("div");
    setProperty(el, "style", { color: "red", marginTop: "8px" });
    expect((el as HTMLElement).style.color).toBeTruthy();
    expect((el as HTMLElement).style.marginTop).toBe("8px");

    setProperty(el, "style", { marginTop: "12px" });
    expect((el as HTMLElement).style.color).toBe("");
    expect((el as HTMLElement).style.marginTop).toBe("12px");
  });

  it("响应式属性：应当随 Signal 自动更新", async () => {
    const el = document.createElement("button");
    const [disabled, setDisabled] = createSignal(false);

    setAttribute(el, "disabled", () => disabled());

    // 初始 flush
    await Promise.resolve();

    expect((el as HTMLButtonElement).disabled).toBe(false);
    setDisabled(true);
    await Promise.resolve();
    expect((el as HTMLButtonElement).disabled).toBe(true);
  });

  it('可选 id/name：undefined 时不应写成字面量 "undefined"', () => {
    const input = document.createElement("input");
    const btn = document.createElement("button");
    setProperty(input, "name", undefined);
    setProperty(btn, "id", undefined);
    expect(input.getAttribute("name")).toBeNull();
    expect(btn.getAttribute("id")).toBeNull();
    expect(input.name).toBe("");
    expect(btn.id).toBe("");
  });

  /**
   * `mouseenter` / `mouseleave` 不冒泡：`document` 委托收不到子树触发，必须在绑定节点上直连监听。
   */
  it("onMouseEnter：应在元素上直连监听并能触发", async () => {
    const el = document.createElement("span");
    document.body.appendChild(el);

    let entered = 0;
    setProperty(el, "onMouseEnter", () => {
      entered++;
    });

    el.dispatchEvent(
      new MouseEvent("mouseenter", { bubbles: false }),
    );
    await Promise.resolve();
    expect(entered).toBe(1);

    setProperty(el, "onMouseEnter", () => {
      entered += 10;
    });
    el.dispatchEvent(
      new MouseEvent("mouseenter", { bubbles: false }),
    );
    await Promise.resolve();
    expect(entered).toBe(11);

    setProperty(el, "onMouseEnter", null);
    el.dispatchEvent(
      new MouseEvent("mouseenter", { bubbles: false }),
    );
    await Promise.resolve();
    expect(entered).toBe(11);
  });

  it("安全：javascript: href 应被拒绝且不写入", () => {
    const a = document.createElement("a");
    setProperty(a, "href", "https://ok.example/");
    expect(a.getAttribute("href")).toContain("ok.example");
    setProperty(a, "href", "javascript:alert(1)");
    expect(a.getAttribute("href")).toBeNull();
  });

  it("安全：字符串 onClick 应被忽略；函数 onClick 仍有效", async () => {
    const btn = document.createElement("button");
    document.body.appendChild(btn);
    let n = 0;
    setProperty(btn, "onClick", "alert(1)" as unknown as () => void);
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    expect(n).toBe(0);
    setProperty(btn, "onClick", () => {
      n++;
    });
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    expect(n).toBe(1);
  });

  it("安全：危险 srcset 应被拒绝；安全 srcset 保留", () => {
    const img = document.createElement("img");
    setProperty(img, "srcset", "/a.jpg 1x, /b.jpg 2x");
    expect(img.getAttribute("srcset")).toContain("/a.jpg");
    expect(img.getAttribute("srcset")).toContain("/b.jpg");
    setProperty(img, "srcset", "javascript:alert(1)");
    expect(img.getAttribute("srcset")).toBeNull();
    setProperty(img, "srcset", "/ok.jpg 1x, javascript:alert(1) 2x");
    expect(img.getAttribute("srcset")).toBeNull();
  });

  it("安全：srcdoc / srcDoc 应被拒绝且不写入", () => {
    const iframe = document.createElement("iframe");
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...args: unknown[]) => {
      warns.push(String(args[0] ?? ""));
    };
    try {
      setProperty(iframe, "srcdoc", "<script>alert(1)</script>");
      expect(iframe.getAttribute("srcdoc")).toBeNull();
      setProperty(iframe, "srcDoc", "<p>x</p>");
      expect(iframe.getAttribute("srcdoc")).toBeNull();
      expect(warns.some((w) => w.includes("srcdoc") || w.includes("srcDoc")))
        .toBe(
          true,
        );
    } finally {
      console.warn = orig;
    }
  });

  it("open 属性不应被当成 on* 事件", () => {
    const d = document.createElement("details");
    setProperty(d, "open", true);
    expect((d as HTMLDetailsElement).open).toBe(true);
  });

  it("安全：innerHTML / srcdoc 大小写变体应被拒绝", () => {
    const el = document.createElement("div");
    const iframe = document.createElement("iframe");
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...args: unknown[]) => {
      warns.push(String(args[0] ?? ""));
    };
    try {
      setProperty(el, "INNERHTML", "<script>alert(1)</script>");
      expect(el.innerHTML).not.toContain("script");
      setProperty(el, "innerhtml", "<b>x</b>");
      expect(el.innerHTML).not.toContain("<b>");
      setProperty(iframe, "SRCDOC", "<script>alert(1)</script>");
      expect(iframe.getAttribute("srcdoc")).toBeNull();
      expect(warns.length).toBeGreaterThan(0);
    } finally {
      console.warn = orig;
    }
  });

  it("安全：小写 onclick 与非法属性名不得写入", () => {
    const el = document.createElement("div");
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...args: unknown[]) => {
      warns.push(String(args[0] ?? ""));
    };
    try {
      setProperty(el, "onclick", "alert(1)");
      expect(el.getAttribute("onclick")).toBeNull();
      expect(
        (el as HTMLElement & { onclick?: unknown }).onclick == null ||
          typeof (el as HTMLElement).onclick !== "string",
      ).toBe(true);
      setProperty(el, 'foo" onclick="alert(1)', "x");
      expect(el.outerHTML).not.toContain("onclick");
      expect(el.getAttribute("foo")).toBeNull();
      const dialog = document.createElement("dialog");
      setProperty(dialog, "open", true);
      expect((dialog as HTMLDialogElement).open).toBe(true);
    } finally {
      console.warn = orig;
    }
  });

  it("委托事件应沿路径冒泡到父级 onClick", async () => {
    const parent = document.createElement("div");
    const child = document.createElement("button");
    parent.appendChild(child);
    document.body.appendChild(parent);
    const order: string[] = [];
    setProperty(child, "onClick", (e: Event) => {
      order.push("child");
      expect((e as Event).currentTarget).toBe(child);
    });
    setProperty(parent, "onClick", (e: Event) => {
      order.push("parent");
      expect((e as Event).currentTarget).toBe(parent);
    });
    child.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    expect(order).toEqual(["child", "parent"]);
    parent.remove();
  });

  it("委托事件 stopPropagation 应阻止父级 handler", async () => {
    const parent = document.createElement("div");
    const child = document.createElement("button");
    parent.appendChild(child);
    document.body.appendChild(parent);
    let parentFired = 0;
    setProperty(child, "onClick", (e: Event) => {
      e.stopPropagation();
    });
    setProperty(parent, "onClick", () => {
      parentFired++;
    });
    child.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    expect(parentFired).toBe(0);
    parent.remove();
  });

  it("委托事件 stopImmediatePropagation 应阻止父级 handler", async () => {
    const parent = document.createElement("div");
    const child = document.createElement("button");
    parent.appendChild(child);
    document.body.appendChild(parent);
    let parentFired = 0;
    setProperty(child, "onClick", (e: Event) => {
      e.stopImmediatePropagation();
    });
    setProperty(parent, "onClick", () => {
      parentFired++;
    });
    child.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    expect(parentFired).toBe(0);
    parent.remove();
  });

  it("style 对象应丢掉 expression / javascript: / behavior，并跳过 __proto__", () => {
    const el = document.createElement("div");
    const style = JSON.parse(
      '{"color":"red","background":"expression(alert(1))","backgroundImage":"url(javascript:alert(1))","behavior":"url(#default#VML)","__proto__":{"polluted":true}}',
    );
    setProperty(el, "style", style);
    expect(el.style.color).toBe("red");
    expect(el.style.background).not.toContain("expression");
    expect(el.style.backgroundImage).not.toContain("javascript:");
    expect((el.getAttribute("style") ?? "").toLowerCase()).not.toContain(
      "behavior",
    );
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it("style cssText 应丢掉危险声明，保留安全项", () => {
    const el = document.createElement("div");
    setProperty(
      el,
      "style",
      "color: blue; behavior: url(#x); width: 10px; background: url(javascript:alert(1))",
    );
    const css = el.style.cssText.toLowerCase();
    expect(css).toContain("color");
    expect(css).toContain("width");
    expect(css).not.toContain("behavior");
    expect(css).not.toContain("javascript:");
  });

  it("ping 与 object data 的 javascript: 应被拒绝", () => {
    const a = document.createElement("a");
    setProperty(a, "ping", "javascript:alert(1)");
    expect(a.getAttribute("ping")).toBeNull();
    setProperty(a, "ping", "https://example.com/p");
    expect(a.getAttribute("ping")).toBe("https://example.com/p");

    const obj = document.createElement("object");
    setProperty(obj, "data", "javascript:alert(1)");
    expect(obj.getAttribute("data")).toBeNull();
    setProperty(obj, "data", "https://example.com/file.svg");
    expect(obj.getAttribute("data")).toBe("https://example.com/file.svg");
  });

  it("form 属性：表单关联元素写入 form 内容属性，不抛只读 getter 错误", () => {
    for (
      const tag of [
        "button",
        "input",
        "select",
        "textarea",
        "label",
        "output",
        "fieldset",
        "object",
      ]
    ) {
      const el = document.createElement(tag);
      setProperty(el, "form", "add-runner-form");
      expect(el.getAttribute("form")).toBe("add-runner-form");
      setProperty(el, "form", "other-form");
      expect(el.getAttribute("form")).toBe("other-form");
      setProperty(el, "form", null);
      expect(el.hasAttribute("form")).toBe(false);
    }
  });

  it("form 属性：响应式函数值更新也写入 attribute", async () => {
    const btn = document.createElement("button");
    const [formId, setFormId] = createSignal("f1");
    setProperty(btn, "form", () => formId());
    await Promise.resolve();
    expect(btn.getAttribute("form")).toBe("f1");
    setFormId("f2");
    await Promise.resolve();
    expect(btn.getAttribute("form")).toBe("f2");
  });
}, { sanitizeOps: false, sanitizeResources: false });
