# 0054 应用与 Skill 改名为 Phraseweave

## 状态

已采纳。

## 背景

应用一直叫“单句循环”。这个名字同时承担产品名和交互描述：作为产品名它直白、与同类“循环播放”难以区分，也不便承载后续扩展。仓库、包 scope 和缓存目录早已使用 `phraseweave`，但界面、Skill、目录和部署链路仍散落 `listener` 标识，产品名与内部名长期不一致。

用户明确要求把应用改名为 Phraseweave，并同意把 Skill 名和仓库内部标识一并改掉。

## 决策

1. 应用显示名统一为 **Phraseweave**（大小写以此为准）。“单句循环”只保留为 [CONTEXT.md](../../CONTEXT.md) 中描述交互行为的术语，不再作为应用名。
2. Skill 从 `skills/listener`（id `listener`）改为 `skills/phraseweave`（id `phraseweave`）。ADR 0051 中提到被删除的旧 `skills/phraseweave` 是练习应用的 Skill，与本次新建的课程 Skill 同名不同物。
3. 内部标识同步改名：`apps/listener` → `apps/phraseweave`，包名 `@phraseweave/listener` → `@phraseweave/app`，根脚本 `pnpm listener:*` → `pnpm phraseweave:*`，Pages 工作流 `listener-pages.yml` → `phraseweave-pages.yml`，构建变量 `LISTENER_BASE_PATH` → `PHRASEWEAVE_BASE_PATH`。
4. 用户可见产物改名：课程包后缀 `.listener.zip` → `.phraseweave.zip`，默认输出目录 `outputs/listener/` → `outputs/phraseweave/`。
5. 本地存储改名并迁移：IndexedDB `phraseweave-listener` → `phraseweave`；localStorage 键 `phraseweave-listener-settings/progress/last-lesson/last-mode-v1` → `phraseweave-settings/progress/last-lesson/last-mode-v1`。升级后首次打开把旧库的课程和音频复制到新库（逐条复制、可重试），全部成功后删除旧库；localStorage 在首次读取时复制到新键并删除旧键。
6. 课程包格式 `phraseweave-listener-pack-v1` → `phraseweave-pack-v1`；导入端继续接受旧格式并归一化为新格式，生成器只写新格式。旧 `.listener.zip` 仍可导入。
7. 部署地址与 PWA 的 `start_url`/`scope` 不变（`https://reinerlau.github.io/phraseweave/`），已安装应用的入口和本机数据不受影响。
8. 历史 ADR（0043–0053）保持原文，不改写当时的事实。

## 考虑过的选项

- **只改显示名**：改动最小，但 Skill、脚本和产物仍叫 listener，名称继续分裂。
- **改名但放弃旧数据**：实现简单，但用户需要重新导入课程并丢失进度，不可接受。
- **全仓内部改名并迁移**：本次选择，代价是一次数据迁移和一段时间内的旧名称兼容代码。

## 后果

- 已安装的 iOS 主屏图标可能仍显示旧名，重新“添加到主屏幕”后更新；应用入口、数据和进度不变。
- 迁移会短暂占用双份音频空间；迁移不完整时保留旧库，下次打开重试。“清空全部数据”会同时删除旧库，避免旧数据复活。
- 旧 `.listener.zip` 和新 `.phraseweave.zip` 都能导入；更早的 julebu 时代格式不在兼容范围。
- 回滚到改名前的构建不会读取新数据库和新键，旧版会显示空数据。
- 外部 Codex 链接需要手动替换：删除 `~/.codex/skills/listener`，并把 `~/.codex/skills/phraseweave` 链接到仓库的 `skills/phraseweave`。
- 仓库仍保留 `julebu` 解析器名、Kokoro 工程名 `phraseweave-lexical-chunks`，以及 `outputs/listener/` 中已有的个人文件；这些不是本次要改的品牌名。
