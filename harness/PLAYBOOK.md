# Playbook

Procedures that are not part of every session. Read a section only when the user asks for that procedure.

## Releasing a version

Apply the [release exception](../AGENTS.md#releases) and read the shared `GITHUB.md` for commits, PRs and merges. Ask the user for the version before starting. A new feature means a minor bump (0.5.0 to 0.6.0), fixes only mean a patch bump. The user also decides whether the release is a prerelease; the last releases were not.

1. Branch from an up-to-date `master` (`release-<version>`, no slashes).
2. `npm version <x> --no-git-tag-version`. The `--no-git-tag-version` flag matters: the tag goes on `master` after the merge, not on the branch. `scripts/bump-version.mjs` syncs `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`. Never edit the version by hand.
3. Run `bash harness/scripts/init.sh` from the repository root and `cargo check` in `src-tauri/`.
4. Commit (`Bump the version to <x>`), push, open the PR following “Pull requests” in the shared guide.
5. With explicit user approval, squash the release PR into `master` using `gh pr merge <N> --squash`. Follow “Commits” in the shared guide for the squash title and body. Run `git switch master && git pull --ff-only` and verify that `HEAD` matches the squash commit before tagging.
6. Tag `v<x>` on that `master` and push it: `git tag v<x> && git push origin v<x>`. Create and push the tag only when explicitly authorized by the user.
7. `.github/workflows/release.yml` builds Windows (NSIS) and Linux (AppImage) on the tag. Find the run with `gh run list --workflow=release.yml --limit 1` and wait for it with `gh run watch <id> --exit-status`.
8. The workflow creates the release as a prerelease with one sentence about installing. When the build succeeds, replace the description and clear the flag: `gh release edit v<x> --prerelease=false --latest --notes-file <file>`. Leave `--prerelease=false` out if the user wants a prerelease.
9. Check the result with `gh release view v<x> --json isPrerelease,assets,body`. Expect `_x64-setup.exe`, `.AppImage` and `latest.json`. The workflow checks both signatures in the manifest before removing the separate signature files.

### Release description

Write it in Russian for players and administrators, who have not seen the mockups or the code. Name what changes for them (screens, buttons, rules), not components, props or API fields. Use the PRs merged into `master` since the previous tag through the release PR. Read their descriptions on GitHub and add nothing that did not ship.

Structure, as in popular repositories:

```
<One sentence: what the release is about.>

## Новые возможности
- **Name**: what the player or the admin can do now.

## Улучшения
- **Name**: what became clearer or easier.

## Исправления
- What was broken and no longer is.

Для Windows скачайте установщик `_x64-setup.exe`. Для Linux скачайте `.AppImage`, разрешите запуск файла и откройте его.
```

A change goes into one section only. Drop a section that has no items. Follow `antislop:antislop-copywriting` (no em dashes, no filler). Keep the installation sentence at the end of every release.
