## Agent guidance

### Issue tracker

GitHub Issues are available for requirements, notes, and follow-up work. Use the `gh` CLI when an Issue is useful; see `docs/agents/issue-tracker.md`.

### Domain docs

Use the single-context layout with root `CONTEXT.md` and `docs/adr/` when documenting domain decisions. See `docs/agents/domain.md`.

### Manual iteration

The delivery loop is intentionally manual: develop in the primary `dev` checkout by default, run useful checks, commit and push directly to `dev`. Use a feature branch or worktree when isolation is needed or requested; a pull request targeting `dev` is optional. Test the combined changes on `dev`. When developing or integrating, read `docs/agents/delivery-workflow.md` for the sequence and merge methods.

This repository contains only the Phraseweave PWA (`apps/phraseweave`) and its Skill (`skills/phraseweave`). Do not add servers, accounts, databases, or runtime TTS to it.

### Deployment

GitHub Pages deploys `apps/phraseweave/dist` automatically from `dev` via `.github/workflows/phraseweave-pages.yml`. There is no npm package, desktop installer, or version tag release anymore; do not add release workflows unless the user asks.

### Branches

The primary checkout uses `dev` for development and integration testing; GitHub's default branch remains `main`. `main` requires a pull request and must never receive direct pushes; only open a `dev` → `main` pull request when the user explicitly asks to publish.

Before creating a worktree or diagnosing branch behavior, inspect `git worktree list` and `git status --short --branch`, and fetch `origin`. Explicitly select `origin/dev` as the base for new feature worktrees rather than relying on the default branch. After merging changes elsewhere, update the relevant clean checkout with a fast-forward and verify it matches the intended remote revision. Preserve other worktrees and their uncommitted changes.
