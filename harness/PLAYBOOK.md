# Playbook

Procedures that are not part of every session. Read a section only when the user asks for that procedure.

## Releasing a version

Apply the [release exception](../AGENTS.md#releases). Follow the shared `GITHUB.md` for branch preparation, commits, PRs and authorization of merges and tags. Ask the user for the version before starting. A new feature means a minor bump (0.5.0 to 0.6.0), fixes only mean a patch bump. The user also decides whether the release is a prerelease.

1. Name the branch `release-<version>`.
2. `npm version <x> --no-git-tag-version`. The `--no-git-tag-version` flag matters: the tag goes on `master` after the merge, not on the branch. `scripts/bump-version.mjs` syncs `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`. Never edit the version by hand.
3. Complete the [client checks for a release](VERIFICATION.md#client-commands).
4. Use `Bump the version to <x>` for the release commit.
5. After the release PR is merged, run `git switch master && git pull --ff-only` and verify that `HEAD` matches the squash commit before tagging.
6. Once tagging is authorized, run `git tag v<x> && git push origin v<x>` on that `master`.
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
