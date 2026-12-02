# 手动迭代流程

本仓库只包含 Phraseweave PWA（`apps/phraseweave`）和它的 Skill（`skills/phraseweave`），采用 `dev` 开发并直接推送 → 整合检查 → 推送自动部署的流程。没有 npm 包、桌面安装包和版本标签发布。

## 开发与整合

1. 明确目标，并在需要时先整理简短计划。检查主目录状态并获取远程更新；主目录干净时在 `dev` 执行 `git pull --ff-only`。保留已有未提交改动。
2. 默认在主目录 `dev` 开发，按改动风险运行检查：
   - 改了 `apps/phraseweave` 或 `pnpm-lock.yaml`：`pnpm install`、`pnpm phraseweave:test`、`pnpm phraseweave:build`。
   - 改了文档或配置：`pnpm format-check`。
   - 改了生成器或 `apps/phraseweave/tts`：额外跑 `pnpm phraseweave:generate -- --input apps/phraseweave/tests/fixtures/julebu-basic.md --slug smoke --dry-run`。
3. 提交改动并正常推送 `dev`。推送后确认主目录 `dev` 与 `origin/dev` 一致。
4. 需要隔离或用户要求时，可使用功能分支或 worktree：先检查 `git worktree list` 和 `git status --short --branch` 并获取远程更新，从最新 `origin/dev` 创建 `codex/` 分支；在干净的主目录 `dev` 上默认以 squash 合入并提交，再推送。需要线上审阅时，可改用以 `dev` 为目标的 Pull Request；功能 PR 默认使用 squash merge。保留其他 worktree 及其未提交改动。

`dev` 是长期保留的开发和整合分支，未设置 GitHub 分支保护，允许正常直接推送；仍不强推或删除。`main` 必须通过 Pull Request 合入，禁止直接推送、强推和删除。

## 部署

- 推送 `dev` 且改动 `apps/phraseweave/**`、`pnpm-lock.yaml` 或 Pages 工作流本身时，`.github/workflows/phraseweave-pages.yml` 自动构建并发布 `apps/phraseweave/dist` 到 GitHub Pages；也可手动触发。
- 部署地址默认 `https://reinerlau.github.io/phraseweave/`，构建时 `PHRASEWEAVE_BASE_PATH=/phraseweave/`。
- 应用版本号在构建时由 `apps/phraseweave/package.json` 的 major.minor 加 git 提交数生成；工作流 checkout 使用 `fetch-depth: 0`，浅克隆会把版本压成 `0.2.1`。
- 课程包不参与部署：它只在电脑上生成、经 AirDrop/iCloud 传到手机本地导入。

## 归档

用户明确要求时，才创建或更新 `dev` → `main` 的 Pull Request，使用 merge commit 保留整批改动的祖先关系。合并后不产生版本标签或发布工作流；如需把 `main` 同步回 `dev`，使用 merge commit 并直接推送。

Issue、状态标签和验收记录按需使用；若某次工作需要更严格的检查，由用户在当次工作中明确指定。
