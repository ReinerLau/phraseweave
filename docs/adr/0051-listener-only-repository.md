# 0051 仓库只保留单句循环

## 状态

已采纳。

## 背景

仓库此前同时包含练习应用（`apps/api`、`apps/client`、`apps/cli`、`apps/desktop`）、共享包（`packages/*`）、拆句工具（`tools/*`）和单句循环 PWA（`apps/listener`）。发布链路分散在 GitHub Packages npm 包、macOS 桌面安装包和 GitHub Pages 三条工作流上，维护成本远高于实际使用范围。

用户明确表示其余应用都不再需要，只要单句循环。listener 本身是自包含的静态 PWA：不依赖 `packages/*`，只依赖 `vue` 和 `fflate`；它唯一的外部依赖是课程包生成器使用的 Kokoro Python 工程，而该工程原先位于 `tools/lexical_chunks`，经 `apps/cli` 构建时复制到被忽略的 `apps/cli/runtime`。

## 决策

1. 删除 `apps/api`、`apps/client`、`apps/cli`、`apps/desktop`、`apps/browser-extension`、`apps/signal-worker`、`packages/*`、`tools/*`、`assets/`、`docker-compose.yml` 及只服务它们的文档和 ADR（保留 0043–0050 等 listener 记录）。
2. 删除 npm 发布、桌面端构建和自动打 tag 的工作流，只保留 `.github/workflows/listener-pages.yml`；删除 `skills/phraseweave`（依赖被删的 CLI）。
3. 把生成器需要的 Python 工程（`tts.py`、`tts_worker.py`、`pyproject.toml`、`uv.lock`）原样移入 `apps/listener/tts/`，不再经过 CLI 构建产物；`uv.lock` 逐字节不变，沿用原有的虚拟环境缓存键。
4. 生成器改用 `PATH` 中的 `uv`，不再内置 uv 二进制；`--dry-run` 不依赖 uv。
5. 课程内容（`outputs/`）继续不进入仓库；仓库和 Pages 只有应用壳。

## 后果

- 仓库只剩一个应用、一个 Skill 和一份 Pages 工作流，检查与部署只跑 listener 的测试和构建。
- GitHub Packages 上已发布的 `@reinerlau/phraseweave` 旧版本和既有 Release 安装包保留，但不再有新版本；使用它们的用户不会被自动升级。
- 生成课程包多了一个前置条件：本机 `PATH` 需要有 `uv`（此前由 CLI 构建产物内置）。
- 删除的文件仍可从 git 历史恢复；`main` 分支保持原样，作为可选归档。

## 备选方案

- **只停用发布、保留代码**：仍需维护多套依赖和测试，且 `pnpm install`、格式化配置和文档都要继续照顾它们。
- **保留 CLI 只为课程生成**：需要继续维护 Nuxt 客户端、Python 服务与 npm 打包脚本；把 4 个 Python 文件移入 listener 更小。
- **把 listener 提到仓库根**：改动 Pages 工作流和全部文档路径，收益只是少一层目录。
