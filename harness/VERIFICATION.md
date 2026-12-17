# Verification

## Choose checks by scope

For documentation-only changes, check links, references, examples and consistency with the documented workflow. Verify that the diff contains only the intended documentation. Client checks below apply when code, configuration or executable scripts change.

For implementation work run `bash harness/scripts/init.sh` from the root before edits and again after formatting. It runs ESLint and vue-tsc without rewriting files. Investigate baseline failures first. Report unrelated failures separately and keep the fix in scope.

- Don't silently change the verification rules (`eslint.config.ts`, `tsconfig.json`, `.prettierrc`, "Verification", "Definition of Done").
- After edits, format only the changed files, not the whole tree.

## Behaviour

- Find the cause of a reported problem before making changes. Identify the nearby behavior and layout to preserve, including the order and placement of visible elements. Verify the requested change and those neighboring details separately against the pre-change view or an unaffected equivalent. For shared code, check each affected caller in the relevant states. Revisit any workaround after addressing the cause.

Use isolated manual checks and synthetic or mocked data when needed without waiting for an extra request. Keep them separate from live services, user data and running sessions. Respect [design review restrictions](DESIGN.md). The user runs the native app. Record which environment and data you used and which claims remain unverified.

When fixing a bug, reproduce the failure before the change where practical and repeat the same check afterwards. For new behaviour, test the target outcome and realistic failure cases. Type checks and a successful build alone do not establish behaviour.

After the last check that needs temporary probes, timing logs, debug routes, flags, or patched values, remove them from the working tree. Keep the measurements and observations in the verification evidence. Before committing, rerun the required checks and inspect the full PR diff for test-only code and files. Retain diagnostic code only when the user explicitly requests it as part of the deliverable.

## Client commands

The project has no general test suite. Focused interface definition checks live in `src/interface/locations.test.ts`; run them with `node --experimental-transform-types src/interface/locations.test.ts` when changing the interface tree or its traversal. Format changed files with supported formats before the final startup script run:

```bash
npx prettier -w path/to/changed-file.vue  # replace with the changed paths
bash harness/scripts/init.sh
```

`npm run build` = `vue-tsc --noEmit && vite build`. The agent checks Rust with `cargo check` in `src-tauri/`. The user runs `npm run tauri dev` to verify the window when a change touches `src-tauri/` or window behaviour.

## Definition of Done

- The target behaviour is implemented.
- The applicable checks above pass, including `bash harness/scripts/init.sh` for implementation work.
- If `src-tauri/` changed, `cargo check` passes. The user verifies window behaviour. Record that check as pending until the user reports the result.
- If the change broke a rule written in `harness/ARCHITECTURE.md`, that file is updated. Most changes don't need it.
- If the `Api` contract changed: it is checked against the backend documentation, the implementation in `api-facade/http/` and every place that uses it are updated.
- Record verification results and pending checks in the linked PR or issue.
- The repository can still be started the standard way.
