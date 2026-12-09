/**
 * view upgrade 命令
 *
 * 职责：
 * - 检查并升级 @dreamer/view 到最新版本
 * - 从 JSR 获取最新版本信息
 * - 发现新版本时自动重新执行 setup 安装 view-cli
 * - 支持 --beta：默认仅升级稳定版，--beta 时可升级到 beta 最新版
 *
 * 运行方式：
 * - view-cli upgrade          # 仅升级到稳定版
 * - view-cli upgrade --beta   # 可升级到 beta 最新版
 */

import {
  error,
  failSpinner,
  info,
  startSpinner,
  succeedSpinner,
  success,
} from "@dreamer/console";
import {
  createCommand,
  exit,
  IS_BUN,
  IS_DENO,
  IS_NODE,
} from "@dreamer/runtime-adapter";
import { $tr } from "../i18n.ts";
import {
  compareVersions,
  fetchLatestViewVersionFromJsr,
  getViewVersion,
  writeVersionCache,
} from "../server/utils/version.ts";
import { withFreshDependencyAge } from "../utils/runtime.ts";

/**
 * 获取当前运行时名称（deno / bun / node），供 createCommand 使用
 */
function getRuntime(): "deno" | "bun" | "npx" {
  if (IS_DENO) return "deno";
  if (IS_BUN) return "bun";
  if (IS_NODE) return "npx";
  throw new Error($tr("error.runtimeUnsupported"));
}

/**
 * 获取执行 deno run / bun run / npx jsr run 脚本的参数字段
 * - Deno: ["run", "-A", spec]
 * - Bun: ["run", spec]
 * - Node: ["jsr", "run", spec]（经 npx 调用 jsr CLI）
 */
function getRunArgs(spec: string): string[] {
  if (IS_DENO) return ["run", "-A", spec];
  if (IS_BUN) return ["run", spec];
  if (IS_NODE) return ["jsr", "run", spec];
  return ["run", "-A", spec];
}

/**
 * upgrade 命令主入口
 *
 * @param _args 命令行参数（未使用）
 * @param options 解析后的选项，options.beta 为 true 时升级到 beta 最新版
 */
export async function main(
  _args: string[],
  options: Record<string, unknown>,
): Promise<void> {
  const useBeta = options?.beta === true;
  const runtime = getRuntime();
  const current = await getViewVersion(false);
  info($tr("cli.upgrade.currentVersion", { current }));
  info($tr("cli.upgrade.checkingLatest"));

  const latest = await fetchLatestViewVersionFromJsr(useBeta);
  if (!latest) {
    if (!useBeta) {
      error($tr("cli.upgrade.noStableRelease"));
    } else {
      error($tr("cli.upgrade.fetchFailed"));
    }
    return;
  }

  if (current === latest || compareVersions(latest, current) <= 0) {
    success($tr("cli.upgrade.alreadyLatest", { current }));
    return;
  }

  success($tr("cli.upgrade.newVersionAvailable", { latest }));

  const setupSpec = `jsr:@dreamer/view@${latest}/setup`;
  const cmd = createCommand(runtime, {
    // Deno 2.9 默认跳过 24 小时内的新版本，升级刚发布的包必须关掉（仅 Deno，与 dweb / foundry 一致）。
    args: withFreshDependencyAge(getRunArgs(setupSpec)),
    stdout: "null",
    stderr: "null",
    // Use "null" so the child (setup -> deno install) does not inherit terminal stdin and hang waiting for input
    stdin: "null",
  });
  startSpinner($tr("cli.upgrade.installing"));
  const child = cmd.spawn();
  const status = await child.status;
  child.unref(); // 等待 status 后再 unref，与 setup.ts 一致，避免 Deno 下依赖其它 ref 才能不提前退出

  if (status.success) {
    succeedSpinner($tr("cli.upgrade.upgradedTo", { latest }));
    await writeVersionCache(latest);
    console.log("");
    exit(0); // 主流程结束显式退出，避免子进程 ref 导致 CLI 不退出
  } else {
    failSpinner($tr("cli.upgrade.autoInstallFailed"));
    error($tr("cli.upgrade.installManually"));
    info($tr("cli.upgrade.installCommand", { spec: setupSpec }));
    info($tr("cli.upgrade.installExample"));
    console.log("");
    exit(1);
  }
}
