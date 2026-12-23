# Favorite Game Gauntlet (fgg-application)

Desktop client on Tauri 2 (Rust) + Vue 3 + TypeScript + Pinia. The interface is in Russian. The client talks to the backend over HTTP. This repository contains no server code.

## Shared instructions

Before any work, including questions and reviews, read the private
FavoriteGameGauntlet/Harness AGENTS.md. Look for ../fgg-harness/AGENTS.md
relative to this file. In a linked worktree also check beside the main
checkout. Use the reviewed master version.

If the local copy is missing or unsuitable, read AGENTS.md on master
in FavoriteGameGauntlet/Harness through GitHub. Resolve each document's
relative paths from that document and use the same source for its guides.
If you cannot read the required instructions, stop and report the missing
access. Do not proceed with only the local project instructions.

## Guides by task

- Read the relevant guides before planning. Do not read commit history.
- Before investigating implementation or reviewing code, read [Architecture](harness/ARCHITECTURE.md) and [Engineering](harness/ENGINEERING.md).
- For interface work, follow [Design](harness/DESIGN.md). Agree on the flow before building a private mockup. Get separate approval of the rendered design before implementing the initial design in the client. Never run the app or its dev server for design review or stop a process you did not start.
- For any change, follow [Verification](harness/VERIFICATION.md) at startup and before delivery. Meet the [Definition of Done](harness/VERIFICATION.md#definition-of-done) before opening the PR. Leave the repository ready to run `bash harness/scripts/init.sh`.

## Releases

For a version release, skip all issue and project steps in the shared GitHub workflow. Track the release in its PR and GitHub Releases. Create a release issue only if the user explicitly requests one. Follow the [release playbook](harness/PLAYBOOK.md#releasing-a-version) for versioning, tags and builds.

Preserve the updater signing key and the entire `plugins.updater` block in `src-tauri/tauri.conf.json`.
