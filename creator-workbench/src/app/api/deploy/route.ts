import { exec, execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

export async function POST() {
  const settings = getSettings();
  const postsDir =
    settings.local_posts_dir ||
    path.resolve(process.cwd(), "..", "testedriglab", "content", "posts");
  const siteRoot = path.resolve(postsDir, "..", "..");
  const buildScript = path.join(siteRoot, "build.py");
  const distDir = path.join(siteRoot, "dist");

  if (!fs.existsSync(buildScript)) {
    return NextResponse.json(
      { ok: false, error: `未找到构建脚本：${buildScript}` },
      { status: 400 }
    );
  }

  try {
    // 1. Always run fresh build before publishing
    const pythonBin = process.platform === "win32" ? "python" : "python3";
    await execFileAsync(pythonBin, [buildScript], {
      cwd: siteRoot,
      timeout: 30000,
    });

    // 2. If user configured a custom deploy shell command (e.g. rsync / lftp / git push), run it
    const customCmd = process.env.SITE_DEPLOY_COMMAND || "";
    if (customCmd) {
      await execAsync(customCmd, { cwd: siteRoot, timeout: 60000 });
      return NextResponse.json({
        ok: true,
        deployed: true,
        liveUrl: "https://testedriglab.com/",
        message: "已通过部署命令发布到正式网站 https://testedriglab.com/！",
      });
    }

    // 3. Otherwise package dist/ into a clean zip ready for Hostinger hPanel or Antigravity MCP one-click deploy
    const zipPath = path.join(siteRoot, "testedriglab-dist-latest.zip");
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    await execFileAsync("zip", ["-rq", zipPath, "."], {
      cwd: distDir,
      timeout: 30000,
    });

    return NextResponse.json({
      ok: true,
      deployed: false,
      zipPath,
      liveUrl: "https://testedriglab.com/",
      message:
        "最新 5 国语言 dist/ 已构建并打包至 testedriglab-dist-latest.zip！可在对话框直接对我说「发布 testedriglab 上线」通过 Hostinger 一键直推正式站，或直接上传该 zip 到 Hostinger hPanel。",
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: `发布准备失败：${err instanceof Error ? err.message : String(err)}`,
    });
  }
}
