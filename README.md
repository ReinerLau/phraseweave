# Phraseweave

Phraseweave：一个只做一件事的静态 PWA。把拆句 Markdown 里的**完整句和全部分句**做成循环朗读，直到点“下一句”才切换；最后一句之后回到第一句，没有完成态。课程音频在电脑上用 Kokoro 预生成，手机只播放本地文件——没有服务器、账号或数据库。

仓库只包含这一个应用：

- `apps/phraseweave/`：PWA 源码、拆句解析器、课程包生成器（含 Kokoro 合成用的 Python 工程）。
- `skills/phraseweave/`：把英文材料整理成双语拆句 Markdown，并调用生成器打包的 Skill。

## 使用流程

```sh
# 1. 用 phraseweave Skill 整理材料，或在仓库根目录手动生成课程包
pnpm phraseweave:generate -- --input outputs/foo.md --title "课程标题" --slug foo

# 2. 生成物在 outputs/phraseweave/foo.phraseweave.zip
# 3. AirDrop 或 iCloud Drive 传到 iPhone，在应用内“导入课程包”
```

升级后首次打开会自动迁移旧版本已导入的课程、音频、进度和设置；旧版 `.listener.zip` 仍可导入。

iPhone 安装、课程包格式、`--dry-run` 等参数和 iOS 前台限制见 [`apps/phraseweave/README.md`](apps/phraseweave/README.md)，设计取舍见 [ADR 0043](docs/adr/0043-listener-local-packs.md)。

课程内容（原文、译文、音频、进度）只留在电脑的 `outputs/` 和手机本地，不进入仓库，也不进入 GitHub Pages。

## 本地开发

```sh
pnpm install
pnpm phraseweave:dev        # http://localhost:5174
pnpm phraseweave:test
pnpm phraseweave:build
pnpm format-check
```

生成课程包需要 macOS、`PATH` 中的 `uv`（例如 `brew install uv`）和可用的 Kokoro 运行环境；首次合成会自动创建虚拟环境并下载模型。

## 部署

GitHub Pages 只发布 `apps/phraseweave/dist` 的应用壳，工作流为 [`.github/workflows/phraseweave-pages.yml`](.github/workflows/phraseweave-pages.yml)：推送 `dev` 且改动 `apps/phraseweave/**` 或 `pnpm-lock.yaml` 时自动部署，也可手动触发。仓库 Settings → Pages 的 Source 需设为 **GitHub Actions**。

部署地址默认 `https://reinerlau.github.io/phraseweave/`。

## Skill

把仓库的 `skills/phraseweave` 链接到 Codex：

```sh
ln -s "$PWD/skills/phraseweave" ~/.codex/skills/phraseweave
```

新开 Codex 会话后即可调用；Skill 自己完成拆句、翻译和课程包生成。

## 文档

- 领域词汇：[`CONTEXT.md`](CONTEXT.md)
- 决策记录：[`docs/adr/`](docs/adr/)
- 交付流程：[`docs/agents/delivery-workflow.md`](docs/agents/delivery-workflow.md)
