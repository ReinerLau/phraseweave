#!/usr/bin/env python3
"""Synthesize one Kokoro MP3 per lesson item, then write audio paths back to lesson.json.

stdout is reserved for newline-delimited JSON progress records consumed by generate.ts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
import traceback
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
PYTHON_DIR = REPO_ROOT / "apps/cli/runtime/python"

MAX_WAIT_SECONDS = 600
SETUP_POLL_SECONDS = 0.2


def emit(record: dict) -> None:
    print(json.dumps(record, ensure_ascii=False), flush=True)


def load_lesson(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as error:
        raise RuntimeError(f"无法读取 lesson.json：{error}") from error
    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise RuntimeError("lesson.json 中没有 items。")
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("english"), str):
            raise RuntimeError("lesson.json 的条目缺少 english。")
    return data


def write_lesson(path: Path, lesson: dict) -> None:
    temporary = path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(lesson, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def wait_until_ready(runtime) -> None:
    deadline = time.time() + MAX_WAIT_SECONDS
    last_state = None
    while True:
        state = runtime.status()
        current = state.get("state")
        if current != last_state:
            last_state = current
            emit({"type": "status", "state": current, "message": state.get("message", "")})
        if current == "ready":
            return
        if current == "error":
            raise RuntimeError(state.get("message") or "Kokoro 朗读环境准备失败。")
        if time.time() > deadline:
            raise RuntimeError("Kokoro 朗读环境准备超时。")
        time.sleep(SETUP_POLL_SECONDS)


def synthesize(lesson_path: Path, audio_dir: Path, force: bool) -> None:
    lesson = load_lesson(lesson_path)
    items = lesson["items"]
    audio_dir.mkdir(parents=True, exist_ok=True)

    sys.path.insert(0, str(PYTHON_DIR))
    from tts import KokoroRuntime  # noqa: PLC0415

    runtime = KokoroRuntime(Path(sys.executable))
    try:
        runtime.start()
        wait_until_ready(runtime)
        total = len(items)
        generated = 0
        reused = 0
        for index, item in enumerate(items, start=1):
            text = item["english"].strip()
            if not text:
                raise RuntimeError(f"第 {index} 个条目的英文为空。")
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
            relative = f"audio/{digest}.mp3"
            target = audio_dir / f"{digest}.mp3"
            if not force and target.is_file() and target.stat().st_size > 0:
                reused += 1
                item["audio"] = relative
                emit(
                    {
                        "type": "progress",
                        "done": index,
                        "total": total,
                        "message": f"复用 {relative}",
                    }
                )
                continue

            audio = runtime.synthesize(text, kind="sentence")
            if not audio:
                raise RuntimeError(f"第 {index} 个条目没有生成音频。")
            temporary = target.with_suffix(".tmp")
            try:
                temporary.write_bytes(audio)
                temporary.replace(target)
            finally:
                temporary.unlink(missing_ok=True)
            item["audio"] = relative
            generated += 1
            emit(
                {
                    "type": "progress",
                    "done": index,
                    "total": total,
                    "message": f"生成 {relative}",
                }
            )

        write_lesson(lesson_path, lesson)
        emit(
            {
                "type": "status",
                "state": "done",
                "message": f"合成完成：新生成 {generated} 个，复用 {reused} 个。",
            }
        )
    finally:
        runtime.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--audio-dir", required=True)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    lesson_path = Path(args.input).resolve()
    audio_dir = Path(args.audio_dir).resolve()
    try:
        lesson = load_lesson(lesson_path)
        if args.check:
            emit(
                {
                    "type": "check",
                    "items": len(lesson["items"]),
                    "sentences": sum(1 for item in lesson["items"] if item.get("kind") == "sentence"),
                    "segments": sum(1 for item in lesson["items"] if item.get("kind") == "segment"),
                }
            )
            return 0
        synthesize(lesson_path, audio_dir, args.force)
        return 0
    except KeyboardInterrupt:
        emit({"type": "error", "message": "合成已中断。"})
        return 130
    except Exception as error:
        traceback.print_exc(file=sys.stderr)
        emit({"type": "error", "message": str(error)})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
