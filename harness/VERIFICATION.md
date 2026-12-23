# Verification

## Choose checks by scope

The [client commands](#client-commands) apply to changes to code, configuration or executable scripts. Preserve the safeguards in `eslint.config.ts`, `tsconfig.json` and `.prettierrc`.

## Behaviour

Identify the nearby behaviour and layout to preserve, including the order and placement of visible elements. Compare the result with the pre-change view or an unaffected equivalent. Check shared code in the relevant states of each caller. Revisit workarounds after fixing the cause.

Use isolated manual checks and synthetic or mocked data when needed without waiting for an extra request. Keep them separate from live services, user data and running sessions. Respect [design review restrictions](DESIGN.md). The user runs the native app. Record which data you used. Type checks and a successful build alone do not establish behaviour.

Remove temporary probes, timing logs, debug routes, flags and patched values before the final checks. Keep the measurements. Inspect the full PR diff for test-only changes. Retain diagnostic code only when explicitly requested.

## Client commands

Run `bash harness/scripts/init.sh` from the repository root for the baseline and final checks. It runs ESLint and vue-tsc without rewriting files. Before the final run, format only changed files in supported formats with `npx prettier -w path/to/changed-file.vue` (substitute the actual paths).

The project has no general test suite. For changes to the interface tree or its traversal, run `node --experimental-transform-types src/interface/locations.test.ts`.

`npm run build` runs `vue-tsc --noEmit && vite build`. For a release or changes under `src-tauri/`, run `cargo check` from that directory. When `src-tauri/` or window behaviour changes, the user checks the native window with `npm run tauri dev`.

## Definition of Done

- The target behaviour is implemented and the applicable client checks pass.
- For an API change, complete the [contract and caller checks](ENGINEERING.md#api-changes).
- When a native window check applies, include its status in the PR.
