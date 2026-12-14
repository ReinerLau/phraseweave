# Phraseweave

Phraseweave 是一个只做一件事的静态 PWA：把拆句 Markdown 里的**完整句和全部分句**做成循环朗读，直到你点“下一句”才切换；最后一句之后回到第一句，没有完成态。播放页默认把原文和中文模糊隐藏，先盲听；点一下卡片会在同一位置清晰显示本句答案，切句后自动收起；也可在设置里分别常驻显示。朗读模式与速度都只在设置弹窗里调整，每遍之间会自动留出跟读时间，并用提示音提醒跟读开始和结束。

- **两种模式**：`完整句`（默认）和 `全部分句`（片段 + 该句完整句）。两种模式各自保存进度。
- **稳定音色**：Markdown 出稿后在电脑上用 Kokoro `af_heart` 预生成音频，手机只播放本地文件。
- **零运行服务**：没有账号、数据库、API 或后台 TTS；GitHub Pages 只托管空应用壳。
- **内容不公开**：课程原文、译文、音频和进度只保存在当前设备的浏览器里。需要把课程包传到手机后本地导入。
- **前台听读**：播放时用 Wake Lock 保持屏幕常亮；锁屏/切后台会暂停，回来后点“继续”。详见下方限制。

## 用户流程

1. 在 Codex 中调用 `phraseweave` Skill，或手动执行两步：

   ```sh
   # 使用 Skill 整理好的拆句 Markdown，例如 outputs/foo.md
   pnpm phraseweave:generate -- --input outputs/foo.md --title "课程标题" --slug foo
   ```

2. 生成物在 `outputs/phraseweave/foo.phraseweave.zip`。用 AirDrop 或 iCloud Drive 传到 iPhone，保存到“文件”。
3. 在 Safari 打开本站，点“添加到主屏幕”。
4. 打开应用，点“导入课程包”，选择 zip。课程和音频写入本机 IndexedDB，之后可离线播放。

从旧版本升级时，首次打开会自动迁移已导入的课程、音频、进度和设置；旧版 `.listener.zip` 仍可导入。

`phraseweave` 是仓库里的 Skill：先把英文材料整理成双语拆句 Markdown，再调用生成器打包。首次使用时把它链接到 Codex：

```sh
ln -s "$PWD/skills/phraseweave" ~/.codex/skills/phraseweave
```

新开 Codex 会话后即可调用；Skill 自己完成整理，不需要另外安装其他拆句 Skill。

## 首页

- 首页锁定一屏高：品牌栏、标题区和导入按钮固定，只有课程列表区域纵向滚动，页脚跟着列表滚到底。
- 视口高度不超过 600px（手机横屏、分屏等）时取消锁定，恢复整页滚动，避免标题区把课程列表挤到看不见。
- 标题区只保留大标题「极致重复脱口而出」，不再单独放 eyebrow 和说明语；模式、速度和提示音等细节由帮助页承担，标题区给列表留出空间。
- 课程列表只有标题和「开始/继续」：大小、日期、句数和两种模式的进度不再挤进列表，具体进度与模式在播放页查看。
- 删除课程在播放页的「设置 → 本地数据」里，列表行不带垃圾桶。

## 播放

- **完整句**：每个原句只循环完整句。
- **全部分句**：按 Markdown 中的原顺序循环片段，最后循环该句完整句；每个片段和完整句的循环次数各自计算。
- 当前条目每遍结束后立即响一声上行提示音表示可以开始跟读；接着按本句 1x 音频时长再加 2 秒计时（与播放速度无关，不设上限），计时期满再响一声下行提示音；提示音结束后立即重播，提示音前后不再有 0.5 秒静音。循环次数为有限值时，读满上限会走完本遍跟读停顿后**自动切到下一句**，并从第 1 遍继续。
- 最后一条之后点“下一句”会先弹出轮次确认：计入本轮、不计入（两者都回到第一条）或取消（留在最后一条）。有限循环读满最后一条也会自动弹出同一个确认；此时取消会重播最后一句。两个模式都是循环的，没有结束页。
- 轮次按课程累计，完整句和全部分句共用，保存在 `localStorage`，标题上方显示当前第几轮（从第 1 轮开始，即已完成轮数 + 1）；最后一条确认时弹窗显示已完成轮数从 0→1、1→2 递增，关闭顶部进度也不影响；设置 → 本地数据里可重置本课的轮次和两种模式进度，课程与音频保留；它只是参考，不构成完成状态。
- 字幕默认以模糊效果隐藏原文和中文，先盲听；点一下卡片会在同一位置清晰显示本句原文和中文，不支持再次点击收起，切句后自动收起。设置里可分别开启“常驻显示原文”和“常驻显示中文”，开启后对应内容持续显示。
- 完整句/全部分句与播放速度都在设置弹窗里切换；播放中切换内容模式会先暂停，并跳回该模式上次保存的位置。
- 设置包括：朗读模式（完整句/全部分句）、0.25x–1x 速度、循环次数、常驻显示原文/中文（默认关闭）、顶部进度显示（默认开启）、Wake Lock、确认后自动播放下一句。播放页只保留字幕卡（含循环状态）和播放控件。
- 播放页右上角的列表按钮会打开当前模式的句子列表：完整句模式列出所有完整句，全部分句模式列出片段和完整句；编号与顶部进度一致，当前条目高亮并自动滚到可见位置。顶部搜索框按英文原文筛选，搜索结果保留原编号；点一行直接跳过去，按回车跳到第一条匹配。正在播放会接着读新条目，暂停时只停在新条目，进度随之保存。列表显示英文原文，仅用于定位。
- 播放页设置底部的「本地数据」可删除当前课程或清空全部课程、进度和轮次；删除课程需要二次确认。
- 设置弹窗底部显示自动生成的版本号：`<package.json 的 major>.<minor>.<git 提交数>`，提交后重新构建自动变化，无需手动维护。
- 字幕卡铺满播放页剩余空间；顶部徽标和底部循环状态固定，正文过长时只在卡片内部纵向滚动。隐藏时正文仍在原位置模糊显示，点开不会改变布局。
- 进度按课程和模式分别保存在 `localStorage`；替换同 id 课程时会尽量保留并夹取到有效范围。进度不会跨设备同步；换设备后可用句子列表按编号或原文找回位置，重新生成课程包后条目编号可能变化。

## 生成课程包

要求 macOS + 仓库内的 Kokoro 运行环境（首次合成会自动创建 uv 虚拟环境并下载模型）。生成器复用 [apps/phraseweave/tts/tts.py](tts/tts.py) 的 `KokoroRuntime`；`uv` 需在 `PATH` 中（例如 `brew install uv`），仓库不再内置 uv 二进制。

```sh
# 只看统计和条目，不合成音频
pnpm phraseweave:generate -- --input outputs/foo.md --title "标题" --slug foo --dry-run

# 正式生成
pnpm phraseweave:generate -- --input outputs/foo.md --title "标题" --slug foo
```

参数：

| 参数        | 说明                                          |
| ----------- | --------------------------------------------- |
| `--input`   | 拆句 Markdown，相对仓库根目录或绝对路径       |
| `--title`   | 课程标题，默认取文件名                        |
| `--slug`    | 课程 id，默认从文件名生成；只允许 `[a-z0-9-]` |
| `--out`     | 输出目录，默认 `outputs/phraseweave/`         |
| `--limit`   | 只处理前 N 个原句，适合试听                   |
| `--force`   | 重新合成已有音频                              |
| `--dry-run` | 只解析并打印两种模式统计                      |
| `--open`    | 生成后在 Finder 中打开输出目录                |

生成器会为每个片段和完整句各生成一个 MP3，按文本 sha256 命名；重复文本共用文件。包内是 `lesson.json` + `audio/*.mp3`，应用导入时会校验格式、路径、条目数量和大小（≤150MB 解压）。当前格式为 `phraseweave-pack-v1`，旧的 `phraseweave-listener-pack-v1` 仍可导入。

### 为什么不用手机端 TTS

浏览器内置语音音色随设备变化，无法保持 Kokoro 音色；手机端本地跑模型又要下载数百 MB 并承担性能/存储成本。预生成 MP3 只在电脑上做一次，手机只读本地文件，运行费用为 0。

### 为什么不做视频

音频 + 应用内 HTML 字幕卡体积约为视频的 1/10，速度能实时调、停顿按句长自动计算，字幕可选中、可切换中英；视频只在确实需要分享成品时才值得预生成。

## 安装到 iPhone

1. Safari 打开部署地址（默认 `https://reinerlau.github.io/phraseweave/`）。
2. 点分享 → “添加到主屏幕”。
3. 从主屏幕启动；课程数据只在这台 iPhone 的浏览器里。
4. 课程包通过 AirDrop/iCloud 进入“文件”，再在应用内导入。

已经安装过旧版本时，主屏幕名称可能仍显示旧名；重新“添加到主屏幕”一次即可。应用入口和本机数据不变。

## 隐私与存储

- 仓库和 GitHub Pages 只有应用壳，没有课程内容。
- 导入后原文、译文、音频和进度都在本机 IndexedDB / `localStorage`。
- 导入成功后会请求 `navigator.storage.persist()`；但 Safari 仍可能回收站点数据。**请保留原始 zip**，课程丢失可重新导入。
- 删除课程或“清空全部数据”会删除本机音频和进度；设置里可查看已用空间。

## iOS 限制

- iOS 会挂起后台网页的 JavaScript；锁屏/切到其他应用后，`setTimeout`、`ended`、停顿后的自动重播和“等待轮次确认”都不能可靠运行。
- 开始/结束提示音由浏览器用 Web Audio 现场合成，需要先点一次播放解锁音频；锁屏/切后台或来电会中断音频上下文，回到播放页会自动刷新一次页面并重建音频上下文，回到同一句后点“继续”即可，不必手动刷新。后台的停顿计时仍不可靠。
- 本应用在 `visibilitychange` 变为 hidden 时主动暂停并保存进度；回到前台会重载播放页，回到同一句后点播放继续，绝不静默跳到下一句。
- 播放时会请求 Wake Lock，尽量保持屏幕常亮；如果系统拒绝，可在 iPhone 设置里延长自动锁屏时间。
- `0.25x–1x` 的保持音高依赖 `preservesPitch`（iOS 17.2+）；旧系统可能变调。
- 应用使用 `navigator.audioSession.type = "playback"`（支持时）改善音频路由，但不承诺后台播放。

## 开发

```sh
pnpm install
pnpm phraseweave:dev        # http://localhost:5174
pnpm phraseweave:test
pnpm phraseweave:build
```

目录：

```text
apps/phraseweave/
  src/lib/julebu.ts       拆句 Markdown 的完整句 + 片段解析器（生成器共用）
  src/lib/pack.ts         课程包校验
  src/lib/storage.ts      IndexedDB（含旧库迁移）
  src/lib/settings.ts     设置
  src/lib/progress.ts     两种模式进度
  src/composables/        播放、导入、Wake Lock、Media Session、hash 路由
  src/components/         课程列表、播放页、字幕卡、句子列表、设置、帮助
  scripts/generate.ts     TS 生成器
  scripts/synthesize.py   Kokoro 合成
  tts/                    生成器使用的 Kokoro Python 工程（tts.py、tts_worker.py、pyproject.toml、uv.lock）
  tests/fixtures/         合成测试数据（不含用户内容）
```

## 部署

- GitHub Pages 只发布 `apps/phraseweave/dist`。
- 工作流：`.github/workflows/phraseweave-pages.yml`，从 `dev` 分支触发；它是仓库唯一的发布工作流。
- 构建时 `PHRASEWEAVE_BASE_PATH=/<repo>/`（本仓库为 `/phraseweave/`）。
- 一次性设置：仓库 Settings → Pages → Source 选择 **GitHub Actions**。
- 课程包不需要重新部署；它只在电脑和手机之间传输。

`outputs/`、`*.phraseweave.zip` 和旧的 `*.listener.zip` 已在 `.gitignore` 中，课程内容不会误提交。
