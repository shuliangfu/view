/**
 * 运行时工具：处理 Deno 2.9 的依赖年龄限制（与 dweb / foundry 同一套做法）
 *
 * @module
 */

import {
  exists,
  getEnv,
  IS_DENO,
  join,
  readTextFile,
  writeTextFile,
} from "@dreamer/runtime-adapter";

/**
 * Deno 2.9 起默认拒绝 24 小时内新发布的 JSR/npm 版本。
 * 升级刚发布的 view 时要显式关掉，否则 `deno run` / `deno install` 选不到新版本。
 */
export const DENO_FRESH_DEP_ARG = "--minimum-dependency-age=0";

/**
 * 在 Deno 参数列表的入口说明符前插入 {@link DENO_FRESH_DEP_ARG}。
 * Bun / Node 原样返回。
 *
 * 注意：调用前要先把 `--config <path>` 和入口说明符都追加完，
 * 否则可能把年龄参数插到某个选项和它的值之间。
 */
export function withFreshDependencyAge(args: string[]): string[] {
  if (!IS_DENO) return args;
  if (
    args.some((arg) =>
      arg.startsWith("--minimum-dependency-age") ||
      arg.startsWith("--min-dep-age")
    )
  ) {
    return args;
  }
  const last = args[args.length - 1];
  if (last && !last.startsWith("-")) {
    return [...args.slice(0, -1), DENO_FRESH_DEP_ARG, last];
  }
  return [...args, DENO_FRESH_DEP_ARG];
}

/**
 * 让全局 view-cli wrapper 启动时允许刚发布的 view 版本。
 *
 * 与 foundry 相同、与 dweb 不同：view **保留** wrapper 里的 `--config`。
 * 实测 `deno install -g`（远程 JSR 与本地）都会在 wrapper 里写入
 * `--config ~/.deno/bin/.view-cli/deno.json`；远程安装生成的隔离配置只有
 * `{"workspace": []}`，没有 minimumDependencyAge。隔离目录里的 deno.lock 固定了版本时
 * 虽然能启动，但 lock 缺失时会被 24 小时策略挡住。保留 `--config`（隔离配置避免受
 * 当前目录 deno.json 影响），在命令行补上年龄参数，lock 缺失时也能启动刚发布的版本。
 */
export function allowFreshDepsInDenoWrapper(content: string): string {
  if (
    content.includes("--minimum-dependency-age") ||
    content.includes("--min-dep-age")
  ) {
    return content;
  }
  return content.replace(
    /(deno(?:\.exe)?\s+run\b)/i,
    `$1 ${DENO_FRESH_DEP_ARG}`,
  );
}

/**
 * 安装成功后改写 ~/.deno/bin（或 DENO_INSTALL_ROOT/bin）下的 view-cli wrapper，
 * 写入年龄参数（保留 --config）。仅处理 Deno 生成的 wrapper；失败时忽略，不阻塞安装流程。
 */
export async function allowFreshDepsInGlobalCliWrapper(
  cliName = "view-cli",
): Promise<void> {
  if (!IS_DENO) return;
  try {
    const installRoot = getEnv("DENO_INSTALL_ROOT") ||
      (getEnv("HOME") ? join(getEnv("HOME")!, ".deno") : undefined) ||
      (getEnv("USERPROFILE")
        ? join(getEnv("USERPROFILE")!, ".deno")
        : undefined);

    if (!installRoot) return;

    const binDir = join(installRoot, "bin");
    const candidates = [
      join(binDir, cliName),
      join(binDir, `${cliName}.cmd`),
      join(binDir, `${cliName}.ps1`),
    ];

    for (const file of candidates) {
      if (await exists(file)) {
        const content = await readTextFile(file);
        if (!/\bdeno(?:\.exe)?\s+run\b/i.test(content)) continue;
        const updated = allowFreshDepsInDenoWrapper(content);
        if (updated !== content) {
          await writeTextFile(file, updated);
        }
      }
    }
  } catch {
    // 忽略改写异常，不阻塞主流程
  }
}
