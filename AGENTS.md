# Favorite Game Gauntlet (fgg-application)

Before any work, including questions and reviews, read `AGENTS.md` from the approved `master` of private `FavoriteGameGauntlet/Harness`. Try `../fgg-harness/AGENTS.md` relative to this file, then beside the main checkout in a linked worktree. If neither copy is suitable, read it through GitHub. If access fails, stop and report it.

## Guides by task

- Before investigating implementation or reviewing code, read [Architecture](harness/ARCHITECTURE.md) and [Engineering](harness/ENGINEERING.md) for the Tauri 2 desktop client (Rust, Vue 3, TypeScript and Pinia).
- Before proposing or changing the interface, follow [Design](harness/DESIGN.md) for approvals, mockups and restrictions on running the client.
- [Verification](harness/VERIFICATION.md) covers client checks, isolated data and native window testing.

## Releases

For a version release, skip all issue and project steps in the shared GitHub workflow. Track the release in its PR and GitHub Releases. Create a release issue only if the user explicitly requests one. Follow the [release playbook](harness/PLAYBOOK.md#releasing-a-version).

Preserve the updater signing key and the entire `plugins.updater` block in `src-tauri/tauri.conf.json`.
