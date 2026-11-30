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
              应用本身不包含课程。在电脑上用包装 Skill
              <code>julebu-listener</code> 处理材料，它会先调用 julebu 生成双语 Markdown，再合成
              Kokoro 音频并打出 <code>.listener.zip</code>。
            </p>
            <pre class="command-block">
pnpm listener:generate -- --input outputs/foo.md --title "课程标题" --slug foo</pre
            >
            <p>
              生成物默认在 <code>outputs/listener/</code>，不会提交到仓库，也不会占用 GitHub Pages。
            </p>
          </section>

          <section class="help-section">
            <h3>传到 iPhone 并导入</h3>
            <ol>
              <li>用 AirDrop 或 iCloud Drive 把 <code>.listener.zip</code> 传到 iPhone。</li>
              <li>在“文件”里保留这个 zip。</li>
              <li>回到本应用，点“导入课程包”，选择 zip。</li>
              <li>课程和音频会存入本机；之后可以离线播放。</li>
            </ol>
          </section>

          <section class="help-section">
            <h3>安装到主屏幕</h3>
            <p>
              在 Safari
              中打开本站，点分享按钮，选择“添加到主屏幕”。安装后是全屏应用；课程数据仍只在本机。
            </p>
          </section>

          <section class="help-section">
            <h3>完整句和全部分句</h3>
            <p>
              <strong>完整句</strong>只循环每个原句；<strong>全部分句</strong>
              按 julebu
              顺序先循环片段，再循环该句完整句。两种模式各自保存进度。内容模式在设置弹窗里切换，播放中切换会先暂停并跳到该模式上次的位置。
            </p>
          </section>

          <section class="help-section">
            <h3>循环与确认</h3>
            <p>
              当前条目每遍结束后会自动停约本句长度的时间（与播放速度无关），留出跟读一遍的余量，再重播；达到“每项最多循环”则停下等待确认。只有点右下角的“下一句”箭头才会切换；应用不会自动跳句。最后一句之后回到第一句，没有结束页。
              播放页顶部的进度显示默认开启，可在设置中关闭，不影响已保存的进度。
              朗读速度同样只在设置弹窗里调整，只作用于当前片段或完整句的朗读，不改变停顿。
            </p>
          </section>

          <section class="help-section">
            <h3>盲听与查看答案</h3>
            <p>
              播放页默认隐藏当前条目的英文原文和中文译文，先只靠声音判断。需要时点一下字幕卡，会同时显示本句原文和中文；显示后不能再次点击收起，切到下一句时会自动收起。设置里可以分别打开“常驻显示原文”和“常驻显示中文”，两项互不影响。
            </p>
          </section>

          <section class="help-section">
            <h3>锁屏和后台</h3>
            <p>
              iOS 会挂起后台网页的
              JavaScript，无法保证“停几秒再循环”或“等待确认”继续工作。本应用在锁屏/切后台时主动暂停，回来后点“继续”；播放时可用
              Wake Lock 保持屏幕常亮。
            </p>
          </section>

          <section class="help-section">
            <h3>常见问题</h3>
            <ul>
              <li>没有声音：检查 iPhone 静音开关和音量，再点一次播放。</li>
              <li>
                导入失败：确认文件是 <code>.listener.zip</code>，没有超过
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
