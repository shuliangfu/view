import { describe, expect, it } from "@dreamer/test";
import {
  createEffect,
  createMemo,
  createRoot,
  createSignal,
} from "@dreamer/view";

describe("reactivity/single-subscriber", () => {
  it("一条 effect 对一个 signal 的更新仍然送达", async () => {
    const seen: number[] = [];
    const [n, setN] = createSignal(1);
    createRoot(() => {
      createEffect(() => {
        seen.push(n());
      });
    });
    expect(seen).toEqual([1]);
    setN(2);
    await Promise.resolve();
    expect(seen).toEqual([1, 2]);
    setN(2);
    await Promise.resolve();
    expect(seen).toEqual([1, 2]);
  });

  it("两个 effect 订同一个 signal 都会更新", async () => {
    const a: number[] = [];
    const b: number[] = [];
    const [n, setN] = createSignal(0);
    createRoot(() => {
      createEffect(() => {
        a.push(n());
      });
      createEffect(() => {
        b.push(n());
      });
    });
    setN(1);
    await Promise.resolve();
    expect(a).toEqual([0, 1]);
    expect(b).toEqual([0, 1]);
  });

  it("effect 换依赖后旧 signal 不再触发", async () => {
    const seen: number[] = [];
    const [useA, setUseA] = createSignal(true);
    const [a, setA] = createSignal(1);
    const [b, setB] = createSignal(10);
    createRoot(() => {
      createEffect(() => {
        seen.push(useA() ? a() : b());
      });
    });
    expect(seen).toEqual([1]);
    setUseA(false);
    await Promise.resolve();
    expect(seen).toEqual([1, 10]);
    setA(2);
    await Promise.resolve();
    expect(seen).toEqual([1, 10]);
    setB(11);
    await Promise.resolve();
    expect(seen).toEqual([1, 10, 11]);
  });

  it("菱形 memo：共享上游只算一次，下游读到新值", async () => {
    const seen: number[] = [];
    let bRuns = 0;
    let cRuns = 0;
    const [a, setA] = createSignal(1);
    createRoot(() => {
      const b = createMemo(() => {
        bRuns++;
        return a() + 1;
      });
      const c = createMemo(() => {
        cRuns++;
        return a() + 2;
      });
      const d = createMemo(() => b() + c());
      createEffect(() => {
        seen.push(d());
      });
    });
    expect(seen).toEqual([5]);
    const bBefore = bRuns;
    const cBefore = cRuns;
    setA(2);
    await Promise.resolve();
    expect(seen).toEqual([5, 7]);
    expect(bRuns).toBe(bBefore + 1);
    expect(cRuns).toBe(cBefore + 1);
  });
});
