<script setup lang="ts">
defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Transition name="sheet">
    <div
      v-if="open"
      class="sheet-backdrop"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
      >
        <header class="sheet-header">
          <div>
            <p class="eyebrow">本地课程包</p>
            <h2 id="help-title">使用说明</h2>
          </div>
          <button
            type="button"
            class="icon-button"
            aria-label="关闭帮助"
            @click="emit('close')"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div class="sheet-body help-body">
          <section class="help-section">
            <h3>课程内容从哪里来</h3>
            <p>
              应用本身不包含课程。在电脑上用
              <code>phraseweave</code> Skill 处理材料：先整理出双语拆句 Markdown，再合成 Kokoro
              音频并打出 <code>.phraseweave.zip</code>。
            </p>
            <pre class="command-block">
pnpm phraseweave:generate -- --input outputs/foo.md --title "课程标题" --slug foo</pre
            >
            <p>
              生成物默认在 <code>outputs/phraseweave/</code>，不会提交到仓库，也不会占用 GitHub
              Pages；旧版生成的 <code>.listener.zip</code> 仍可直接导入。
            </p>
          </section>

          <section class="help-section">
            <h3>传到 iPhone 并导入</h3>
            <ol>
              <li>
                用 AirDrop 或 iCloud Drive 把 <code>.phraseweave.zip</code> 传到
                iPhone，保存在“文件”里。
              </li>
              <li>在 Safari 打开本应用。</li>
              <li>点“导入课程包”选择 zip；电脑上也可以直接把 zip 拖进页面。</li>
              <li>
                在预览里确认标题、完整句数和体积后导入。课程和音频存进本机，之后可以离线播放。
              </li>
            </ol>
            <p>
              导入时会检查格式和大小：压缩包或解压后都不超过
              150MB。重新导入同一门课程会替换课程和音频，播放进度会尽量保留。
            </p>
          </section>

          <section class="help-section">
            <h3>安装到主屏幕</h3>
            <p>
              在 Safari
              中打开本站，点分享按钮，选择“添加到主屏幕”。从主屏启动是全屏应用；课程数据仍只在这台设备。
            </p>
          </section>

          <section class="help-section">
            <h3>完整句和全部分句</h3>
            <ul>
              <li><strong>完整句</strong>：只循环每个原句。</li>
              <li><strong>全部分句</strong>：按 Markdown 顺序先循环片段，再循环该句完整句。</li>
            </ul>
            <p>两种模式各自保存进度。</p>
            <p>
              在设置的“朗读模式”里切换。播放中切换会先暂停，并跳到该模式上次的位置；打开过的课程沿用上次的模式，新课程使用设置里的默认选择。
            </p>
          </section>

          <section class="help-section">
            <h3>跳到某一条</h3>
            <p>
              播放页右上角的列表按钮会打开当前模式的内容列表：完整句模式列出所有完整句，全部分句模式列出片段和完整句。每行有编号、类型和英文原文，当前条目高亮，打开时自动滚到当前位置。
            </p>
            <p>
              顶部搜索框会按英文原文筛选条目，结果保留原来的编号；点一行直接跳过去，按回车跳到第一条匹配。
            </p>
            <p>
              跳转后进度随之保存。打开列表不会暂停播放；正在播放时跳转会接着读新条目，已暂停时只停在新条目。列表显示英文原文，仅用于定位。
            </p>
            <p>
              换设备后可以靠编号和原文快速找回位置；应用不会跨设备同步进度，重新生成课程包后条目编号也可能变化。
            </p>
          </section>

          <section class="help-section">
            <h3>设置里有什么</h3>
            <p>
              课程列表和播放页右上角都有设置按钮：朗读模式、朗读速度（0.25x–1x）、循环次数（∞ / 1 /
              3 / 5 / 10
              遍）、常驻显示原文、常驻显示中文、顶部进度、屏幕常亮、确认后自动播放下一句，以及查看占用空间、重置本课的轮次和进度、删除课程和清空本地数据。
            </p>
            <p>朗读速度只改变音频快慢，不改变跟读停顿。</p>
          </section>

          <section class="help-section">
            <h3>循环、停顿与确认</h3>
            <p>
              选中的条目会反复朗读。每遍结束后先静音 0.5
              秒，响一声上行提示音，表示可以开始跟读；接着按本句的 1x 音频时长再加 2
              秒计时（与播放速度无关，不设上限），计时期满再响一声下行提示音，表示跟读结束；之后再静音
              0.5 秒，才开始下一遍。
            </p>
            <p>
              “循环次数”设为有限次数时，每句读满上限会先走完这一遍的跟读停顿，再自动切到下一条并从第
              1
              遍继续；最后一条读满后会弹出轮次确认，计入或不计入都回到第一句，取消则重播最后一句。点右下角“下一句”可随时手动前进，点“上一句”回退；最后一句再点“下一句”同样先问这一轮要不要计入，没有结束页。
            </p>
            <p>
              自动切句始终接着朗读，不受“确认后自动播放下一句”影响；这个开关只影响点箭头以及在轮次弹窗里确认之后是否自动朗读。顶部进度显示当前模式和第几项，默认开启，可在设置里关闭，不影响已保存的进度；当前轮次单独显示在课程标题上方（从第
              1 轮开始），不受这个开关影响。
            </p>
          </section>

          <section class="help-section">
            <h3>轮次</h3>
            <p>手动点“下一句”，或有限循环读满最后一句时，会弹出确认：</p>
            <ul>
              <li><strong>计入本轮</strong>：本课轮次加一，然后回到第一句。</li>
              <li><strong>不计入</strong>：轮次不变，回到第一句。</li>
              <li>
                <strong>取消</strong>：留在最后一句；自动弹窗时重播最后一句并从第 1 遍重新计。
              </li>
            </ul>
            <p>
              标题上方显示当前第几轮：开始是第 1
              轮，计入一轮后进入下一轮。最后一条的弹窗显示已完成轮数从 N 滚到 N+1，第一次是
              0→1。轮次按课程累计，完整句和全部分句共用；关闭顶部进度不影响它。设置 →
              本地数据里的「重置轮次和进度」会把本课轮次归零、两种模式的进度都回到第一条，课程和音频保留。它只是一个参考，不代表已经练熟，是否结束这门课仍由自己判断。
            </p>
          </section>

          <section class="help-section">
            <h3>字幕卡上的循环状态</h3>
            <p>
              字幕卡底部显示当前状态：未播放时是“准备开始”，正在播放时是“第 N
              遍”，等待重播时依次显示“准备跟读”“开始跟读”“跟读中 · 还剩
              Xs”“跟读结束”；有限循环的最后一轮重播前显示“准备下一句”，最后一条读满时提示等待确认轮次，暂停时显示“已暂停”，离开页面触发的暂停会单独标注。左侧圆点亮起表示正在朗读。
            </p>
          </section>

          <section class="help-section">
            <h3>盲听与查看答案</h3>
            <p>
              播放页默认把当前条目的英文原文和中文译文模糊显示，先只靠声音判断。需要时点一下字幕卡，会在同一位置清晰显示本句原文和中文；显示后不能再次点击收起，切到下一句时会自动收起。
            </p>
            <p>
              设置里可以分别打开“常驻显示原文”和“常驻显示中文”，两项互不影响；只开一项时，点卡片仍会补出另一项。
            </p>
          </section>

          <section class="help-section">
            <h3>锁屏和后台</h3>
            <p>
              iOS 会挂起后台网页的
              JavaScript，无法保证“停几秒再循环”或“等待轮次确认”继续工作。本应用在锁屏/切后台时主动暂停；回到播放页会自动刷新一次页面以重建音频上下文，回到同一句后点播放键继续；播放时可保持屏幕常亮（设置中默认开启，取决于浏览器是否支持
              Wake Lock）。
            </p>
          </section>

          <section class="help-section">
            <h3>常见问题</h3>
            <ul>
              <li>
                没有声音：检查 iPhone
                静音开关和音量，再点一次播放。开始/结束提示音由浏览器现场合成，需要先点一次播放来解锁音频；即使听不到提示音，循环节奏也不受影响。
              </li>
              <li>
                导入失败：确认文件是 <code>.phraseweave.zip</code>，压缩包或解压后没有超过
                150MB，并且由当前生成器产出。
              </li>
              <li>课程丢失：Safari 数据可能被系统清理；请保留原始 zip，重新导入即可。</li>
              <li>变速变调：iOS 17.2 以下不保证保持音高；升级系统或使用 1.0x。</li>
            </ul>
          </section>

          <section class="help-section is-privacy">
            <h3>隐私</h3>
            <p>
              这里没有服务器、账号和上传接口。课程原文、译文、音频和进度都只保存在当前浏览器；公开的只有空应用壳。
            </p>
          </section>
        </div>
      </section>
    </div>
  </Transition>
</template>
