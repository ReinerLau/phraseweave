import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { LessonItem, PackLesson } from "../src/lib/types";

import { strToU8, zipSync } from "fflate";

import { limitParsedGroups, parsedStats, parseJulebuMarkdown } from "../src/lib/julebu";
import { validatePackLesson } from "../src/lib/pack";
import { spokenEnglish } from "../src/lib/spoken";
import { PACK_FORMAT } from "../src/lib/types";

const REPO_ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../../..");
const DEFAULT_OUT = path.join(REPO_ROOT, "outputs/listener");

interface WorkingItem extends Omit<LessonItem, "audio"> {
  audio: string;
}

function usage() {
  console.log(`用法:
  pnpm listener:generate -- --input <lesson.md> [选项]

选项:
  --input <path>    拆句 Markdown（相对仓库根目录或绝对路径）
  --title <text>    课程标题，默认取文件名
  --slug <id>       课程 id，默认从文件名生成；只允许 [a-z0-9-]
  --out <dir>       输出目录，默认 outputs/listener
  --limit <n>       只处理前 n 个原句，便于试听
  --force           重新合成已有音频
  --dry-run         只解析并打印两种模式的统计，不合成音频
  --open            生成后在 Finder 中打开输出目录
  --help            显示帮助

示例:
  pnpm listener:generate -- --input outputs/gta-6.md --title "GTA 6" --slug gta-6
  pnpm listener:generate -- --input outputs/gta-6.md --dry-run`);
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 64);
}

function fallbackSlug(title: string) {
  const hash = createHash("sha256").update(title).digest("hex").slice(0, 8);
  return `lesson-${hash}`;
}

function resolveFromRoot(value: string) {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function printDryRun(lesson: PackLesson) {
  const stats = {
    items: lesson.items.length,
    sentences: lesson.items.filter((item) => item.kind === "sentence").length,
    segments: lesson.items.filter((item) => item.kind === "segment").length,
  };
  console.log(
    `解析完成：${stats.sentences} 个完整句，${stats.segments} 个片段，${stats.items} 个条目。`,
  );
  const limit = 120;
  for (const [index, item] of lesson.items.entries()) {
    if (index >= limit) {
      console.log(`… 其余 ${lesson.items.length - limit} 个条目已省略（用 --limit 缩小范围）`);
      break;
    }
    const label =
      item.kind === "sentence"
        ? "完整句"
        : `片段 ${item.segmentIndex ?? "?"}/${item.segmentCount ?? "?"}`;
    console.log(`${String(index + 1).padStart(3, "0")} [${label}] ${item.english}`);
    if (item.spoken) console.log(`    朗读：${item.spoken}`);
  }
}

async function runSynthesizer(
  lessonJsonPath: string,
  audioDir: string,
  force: boolean,
): Promise<void> {
  const pythonProject = path.join(REPO_ROOT, "apps/listener/tts");
  const uv = "uv";
  const lock = await fs.readFile(path.join(pythonProject, "uv.lock"));
  const lockHash = createHash("sha256").update(lock).digest("hex").slice(0, 16);
  const venv = path.join(os.homedir(), ".cache/phraseweave/lexical-chunks", `venv-${lockHash}`);
  const script = path.join(REPO_ROOT, "apps/listener/scripts/synthesize.py");
  const args = [
    "run",
    "--project",
    pythonProject,
    "python",
    script,
    "--input",
    lessonJsonPath,
    "--audio-dir",
    audioDir,
  ];
  if (force) args.push("--force");

  const env = {
    ...process.env,
    UV_PROJECT_ENVIRONMENT: venv,
  };

  await new Promise<void>((resolve, reject) => {
    const child = spawn(uv, args, { cwd: REPO_ROOT, env, stdio: ["ignore", "pipe", "inherit"] });
    let buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const record = JSON.parse(line) as {
            type?: string;
            done?: number;
            total?: number;
            message?: string;
            state?: string;
          };
          if (record.type === "progress") {
            const current = String(record.done ?? "?").padStart(3, " ");
            const total = record.total ?? "?";
            console.log(`  ${current}/${total}  ${record.message ?? ""}`.trimEnd());
          } else if (record.type === "status") {
            console.log(`  ${record.message ?? record.state ?? ""}`.trim());
          } else if (record.type === "error") {
            console.error(`  ${record.message ?? "合成失败"}`);
          }
        } catch {
          console.log(line);
        }
      }
    });
    child.on("error", (error) =>
      reject(new Error(`无法启动 Python 合成器：${error.message}。请先在 PATH 中安装 uv。`)),
    );
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Python 合成器退出，代码 ${code}。`));
    });
  });
}

async function cleanupAudio(audioDir: string, referenced: Set<string>) {
  let entries: string[];
  try {
    entries = await fs.readdir(audioDir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!referenced.has(`audio/${entry}`)) {
      await fs.rm(path.join(audioDir, entry), { force: true });
    }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "--") argv.shift();
  const { values } = parseArgs({
    args: argv,
    options: {
      input: { type: "string" },
      title: { type: "string" },
      slug: { type: "string" },
      out: { type: "string" },
      limit: { type: "string" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      open: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });

  if (values.help || !values.input) {
    usage();
    process.exit(values.input ? 0 : 1);
  }

  const inputPath = resolveFromRoot(values.input);
  const markdown = await fs.readFile(inputPath, "utf8").catch(() => {
    throw new Error(`读不到输入文件：${inputPath}`);
  });
  let parsed = parseJulebuMarkdown(markdown);
  if (values.limit) {
    const limit = Number(values.limit);
    if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit 必须是正整数。");
    parsed = limitParsedGroups(parsed, limit);
  }

  const stem = path.basename(inputPath, path.extname(inputPath));
  const title = values.title?.trim() || stem;
  let slug = values.slug?.trim() || slugify(stem) || fallbackSlug(title);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
    throw new Error("--slug 只允许小写字母、数字和连字符，且必须以字母或数字开头。");
  }
  if (!parsed.items.length) throw new Error("没有解析出任何条目。");

  const working: PackLesson = {
    format: PACK_FORMAT,
    id: slug,
    title,
    createdAt: new Date().toISOString(),
    voice: { model: "hexgrad/Kokoro-82M", name: "af_heart", baseRate: 1 },
    items: parsed.items.map((item) => {
      const spoken = spokenEnglish(item.english);
      return {
        ...item,
        ...(spoken !== item.english ? { spoken } : {}),
        audio: "",
      };
    }) as WorkingItem[],
  };

  if (values["dry-run"]) {
    printDryRun(working);
    return;
  }

  const outRoot = resolveFromRoot(values.out ?? DEFAULT_OUT);
  const lessonDir = path.join(outRoot, slug);
  const audioDir = path.join(lessonDir, "audio");
  await fs.mkdir(audioDir, { recursive: true });
  const lessonJsonPath = path.join(lessonDir, "lesson.json");
  await fs.writeFile(lessonJsonPath, `${JSON.stringify(working, null, 2)}\n`, "utf8");

  console.log(`课程：${title}（${slug}）`);
  console.log(`准备合成 ${working.items.length} 个条目；首次使用会下载/加载 Kokoro 模型。`);
  await runSynthesizer(lessonJsonPath, audioDir, values.force === true);

  const updatedRaw = await fs.readFile(lessonJsonPath, "utf8");
  let updated: unknown;
  try {
    updated = JSON.parse(updatedRaw);
  } catch {
    throw new Error("合成器写回的 lesson.json 不是有效 JSON。");
  }
  const validation = validatePackLesson(updated);
  if (!validation.ok) throw new Error(`生成的课程包不合法：${validation.error}`);

  const referenced = new Set(validation.lesson.items.map((item) => item.audio));
  for (const audioPath of referenced) {
    const filePath = path.join(lessonDir, audioPath);
    const stat = await fs.stat(filePath).catch(() => undefined);
    if (!stat?.isFile() || stat.size === 0) throw new Error(`音频缺失或为空：${audioPath}`);
  }
  await cleanupAudio(audioDir, referenced);

  const files: Record<string, Uint8Array> = {
    "lesson.json": strToU8(`${JSON.stringify(validation.lesson, null, 2)}\n`),
  };
  for (const audioPath of referenced) {
    files[audioPath] = new Uint8Array(await fs.readFile(path.join(lessonDir, audioPath)));
  }
  const zip = zipSync(files, { level: 6 });
  const zipPath = path.join(outRoot, `${slug}.listener.zip`);
  await fs.writeFile(zipPath, zip);

  const stats = parsedStats({
    groups: parsed.groups,
    items: validation.lesson.items,
  });
  const sizeMb = (zip.byteLength / (1024 * 1024)).toFixed(1);
  console.log("");
  console.log(
    `完成：${stats.sentenceCount} 个完整句，${stats.segmentCount} 个片段，${stats.itemCount} 个条目。`,
  );
  console.log(`课程包：${zipPath}（${sizeMb} MB）`);
  console.log("");
  console.log("下一步：");
  console.log("  1. 用 AirDrop 或 iCloud Drive 把 zip 传到 iPhone。");
  console.log("  2. 在 iPhone 的“文件”里找到它。");
  console.log("  3. 打开单句循环 PWA，点“导入课程包”。");
  if (values.open && process.platform === "darwin") {
    spawn("open", [outRoot], { stdio: "ignore", detached: true }).unref();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
