---
name: fgg-start
description: Activate the prepared Favorite Game Gauntlet toolchain when starting a Codex Cloud task in Application.
---

Work in `/workspace/Application`. Read `AGENTS.md` before working on the project.

Check the installed tools in a Bash shell with the following commands.

```bash
cd /workspace/Application || exit 1
source /workspace/fgg-tools/tauri-current/env.sh || exit 1
node --version && npm --version && rustc --version && cargo --version &&
patchelf --version && pkg-config --modversion webkit2gtk-4.1 &&
pkg-config --atleast-version=2.54 webkit2gtk-4.1
```

Compare Node.js and npm with `engines` in `package.json`. Use the same
`source` command in each independent shell that needs the toolchain.
Shell exports only affect the current process and its children.

If the environment file or a required tool is missing, report which one.
The cloud Install script should prepare Node.js and Rust in
`/workspace/fgg-tools` and then run
`bash /workspace/Application/harness/scripts/setup-tauri.sh`.

For project checks, run `bash harness/scripts/init.sh` from the application
root. Leave the desktop application stopped unless explicitly requested.
