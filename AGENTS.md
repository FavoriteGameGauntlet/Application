# Favorite Game Gauntlet (fgg-application)

Desktop client on Tauri 2 (Rust) + Vue 3 + TypeScript + Pinia. It talks to the backend over HTTP; there is no server code in this repository. The interface is in Russian.

Goal: leave the repository in a state the next session can continue from without guessing.

## Scope

Work only in `fgg-application`. Don't touch, inspect or propose changes to other repositories (for example `fgg-server`, `fgg-database`, `fgg-brand`) without an explicit command from the user. For backend details (endpoints, fields, error codes, authorization) use the API documentation: https://api.fgg-challenge.com/scalar. Don't guess them from neighbouring code and don't invent fields.

## Architecture

The structure of `src/`, the domain (parties, wheel, resources, journal, admin) and the cross-cutting flows (login, data loading, timer, HTTP layer, forms, styles) are described in [harness/ARCHITECTURE.md](harness/ARCHITECTURE.md). Read it before planning changes, before looking for answers in the code. If a change makes the document disagree with the code, update it.

## Starting work

1. Switch to `master`, update it (`git pull`) and create a new branch from it; work only there. Don't read the commit history.
2. Read `harness/feature_list.json` and pick the unfinished feature with the lowest `priority`. If the user names a task themselves, work on it and add it to the list following "Required artifacts".
3. Run `bash harness/scripts/init.sh` (eslint, vue-tsc) from the repo root. It only checks and never rewrites files. If it fails, fix that first.

## Required artifacts

- `harness/feature_list.json`: source of truth for feature state.
- `harness/scripts/init.sh`: standard startup and verification path.

`harness/feature_list.json` format: `{"features": [{"id", "title", "priority", "status", "evidence"}]}`. `status` is `todo`, `in_progress` or `done`. `evidence` is empty until the feature is verified.

Status transitions: `todo` becomes `in_progress` when you start the feature (set it in the first commit of the branch). `in_progress` becomes `done` when the work is finished: the Definition of Done is met and the evidence is recorded. A check only the user can make does not hold the status back: the agent does not run the app, so `evidence` says what was checked and what was not, and a later word of the user ("Checked by the user") is added to it.

Keep `harness/archive/` locally. Git ignores this directory. Its `features-done.json` holds the full entries of done features and is not read at startup. When a feature is done, move its full entry there and leave in `feature_list.json` the `id`, a one-line `title`, the `priority`, `done` and an `evidence` like "Done <date>. Full record: harness/archive/features-done.json". Create the local archive with the first done feature.

## Checks

The project has no general test suite. Focused interface definition checks live in `src/interface/locations.test.ts`; run them with `node --experimental-transform-types src/interface/locations.test.ts` when changing the interface tree or its traversal. Before treating work as finished, run:

```bash
npm run lint            # eslint ./src
npx vue-tsc --noEmit    # types, .vue files included
npx prettier -w <files> # format only the changed files
```

`npm run build` = `vue-tsc --noEmit && vite build`. The agent checks Rust with `cargo check` in `src-tauri/`. The user runs `npm run tauri dev` to verify the window when a change touches `src-tauri/` or window behaviour.

Run manual checks and checks with mocked data only when the user explicitly requests them.

## Plan before edits

After the startup steps and before the first edit of any file, write a plan of changes in the reply and wait until the user has read it and answered. Until then only read, no edits.

A user choosing an offered option or agreeing to a described change approves that decision. Proceed without another plan confirmation. Resolve routine implementation details within the agreed scope yourself, including placing an existing control in its supported location. Ask again only when a new decision materially changes the agreed behaviour, scope, removals or consequences. When the user explicitly asks to change this approval rule, apply that instruction without asking them to approve the same rule change again.

The user reads the architecture and the questions, not lists of items. The plan has three parts:

1. **Design.** One or two paragraphs: what the feature does, which screen, store or `Api` layer owns each concept, how data moves between them. A flow of three to five lines is fine. No names of components, stores, `Api` methods, contract fields, routes or `StoreKey` keys.
2. **Questions.** Every open decision, with the options ranked by design (see "Working rules"): the option that puts the code in its proper place first, the cost of each option, the recommended one marked.
3. **Mine and removals.** Only what the feature note or the user's words do not name literally, with the reason, and every removal. A working screen, field or method is removed only on the word of the note or the user. A check outside `init.sh` (`cargo check`, running the app, a check by the user) goes here too.

The plan has no list of components, `Api` methods, fields, routes or `StoreKey` keys (the diff and the PR show them) and no verification steps (`init.sh` covers them).

- Put nothing into the plan "for compatibility".
- Name every helper, type or check that two or more sections use and put it where the concept it works on lives, not in one of its users for the other to call.
- If a change to the plan materially affects the agreed behaviour, scope, removals or consequences, stop, explain it and wait for an answer. Routine implementation details and fixes inside the approved plan need no new answer.
- A one-line fix gets a one-line plan.

### Design work

When the user asks for a design (a screen, a form, a table, a layout), don't guess the layout in code and don't iterate on it in the repository.

1. Make a mockup first, as a Claude Artifact of type "Design" (preferred) or a separate file outside the source tree. Hand it to a separate agent so the main context stays small. Use the colors, fonts, components and icons from the [Favorite Game Gauntlet DesignSystem repository](https://github.com/FavoriteGameGauntlet/DesignSystem). Give the agent the neighbouring screens as a reference for what the screen contains, and realistic data, including the awkward cases (long text, empty values, errors).
2. Look at the rendered mockup yourself before showing it. Do not run the app or a dev server for this: the user may have `npm run tauri dev` open on port 1420. Never stop or kill a process you did not start.
3. Give the user the link and ask them to look. Write code only after they answer.

## Working rules

- One feature at a time.
- Written code does not make a feature complete; verification does.
- Stay within the feature's scope unless a blocker requires a narrow fix.
- Don't silently change the verification rules (`eslint.config.ts`, `tsconfig.json`, `.prettierrc`, "Checks", "Definition of Done").
- Prefer files in the repository to summaries in chat.
- After edits, format only the changed files, not the whole tree.
- Never commit to `master`; work in a branch. Branch names contain no slashes (`admin-free-manual-change`, not `feature/admin-free-manual-change`).
- When the user tells you to start a feature, create its branch yourself and don't ask about it. If the working tree already has uncommitted changes at that moment, do nothing at all: don't switch or create a branch, don't stash, don't edit files. Ask the user whether those changes are needed and wait for the answer.
- Any other request in the middle of a session (a feature list entry, a text fix, a question) is done in the current branch. Don't create or switch a branch for it and don't open a separate PR; it goes into the PR of the current work.
- Commit titles carry no issue or PR links.
- `AGENTS.md`, `CLAUDE.md` and the `harness/` files are tracked like the rest of the code: a change to them goes through a branch and a PR.
- Don't write anything about the project to the agent's memory. What a later session needs goes into this file or `harness/ARCHITECTURE.md`.
- Think in English; reply to the user in Russian.
- If a tool is missing from PATH or a daemon is not running, say so and stop. Don't search the system for it and don't start services yourself.
- **Options are ranked by design, not by diff size.** When the plan or a question offers alternatives, list them first and recommend the one that puts the code in its proper place, however large its diff. State what each option costs. A smaller diff is a cost to state, never the reason to recommend an option. Never drop the proper option only because it touches more files: that is a cheap change.

## Code conventions

- Shared dialogs must support mounting both closed and already open. Initialize state used by immediate watchers before registering those watchers. Do not rely on a dialog mounting closed first.
- Define pages, blocks and dialogs in `src/interface/application.ts` under their owner and use those definitions in the rendered interface. Reuse shared definitions across owners. Page titles and dialogs require a `location`; keep record-specific titles separate from its stable label. Feedback derives choices from this tree: do not maintain a second list or register places only after mounting a screen.
- Imports are relative (`../../stores/x`). The `@` alias is configured in Vite but not used in the code.
- Components use `<script setup lang="ts">`, with props through `defineProps` and destructuring.
- Show API errors through `useToastStore().error(e)`; the message comes from `body.message` of the response. Own messages to the user go through `toast.show(title, text, tone)`.
- Calendar logic and formatting use `@js-temporal/polyfill` (see `api-facade/http.ts`, `api-facade/http/games.ts`). Plain timestamps and the timer run on `Date.now()`, which is fine. Write new calendar logic with Temporal.
- UI texts and messages to the user are in Russian. Code comments and commit messages are in English; a comment explains why, not what the code does.
- Explanatory text in the interface (hints under fields, notes under tables, captions that explain a state) is bad UI. Let the interface say it: a label, a badge, a disabled control. A hint is allowed only in an exceptional case; say in the reply why it is needed.
- Facts are never joined into one line with a separator character (`·`, `•`, `|`, `/`). Each fact is its own element: a line, a badge, or a label with a value. Data reaches the screen as separate facts (an array or a pair), and the screen lays them out; a code that builds «3 участника · до 30.11» is wrong.
- `src/assets/` (icons, fonts) is excluded from the linter; don't edit it by hand.

## Git and release

- Changes reach `master` through a PR (merge commit `Merge pull request #N …`).
- Commit messages: English, imperative mood (`Add the free manual change to the admin sidebar`), no full stop in the title. A commit is a title and at most two lines of body; the diff already shows what changed.
- The version lives in three places: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (+ `Cargo.lock`). Change it only with `npm version <x>`: the `scripts/bump-version.mjs` script syncs the others and runs `cargo update -p fgg`. Don't edit the version by hand.
- `.github/workflows/release.yml` builds a release on a `v*` tag (Windows NSIS, Linux AppImage, DEB and RPM). Don't create or push tags without an explicit request.
- `harness/PLAYBOOK.md` describes the release procedure and the format of the release description. Read it only when the user asks for a release.
- The auto-updater verifies a signature (`plugins.updater.pubkey` in `tauri.conf.json`). Don't touch the key or that block.

## Pull requests

- The description is written in English.
- Commits and PR descriptions are short. A PR consists of "What changed" (2 to 4 sentences), "Order" (only when the merge order matters: one sentence with the order that works, nothing about other orders), "What was checked" (one line per real check) and "Not checked". No story of how the work went, no repeated evidence, no function-by-function list. Load `antislop:antislop-copywriting` before writing a commit or a PR and follow it: no em dashes, filler or buzzwords. If a description passes about 250 words, cut it.
- Never write a bare `#123` for a PR of another repository: GitHub links it to issue 123 of the repository this PR is in. Write `FavoriteGameGauntlet/Server#123` or `FavoriteGameGauntlet/Database#123`. After `gh pr create` or `gh pr edit`, grep the body for `#` followed by a digit and check each hit. Commits carry no links at all.
- The description has a "What was checked" section and no test plan. It lists what the agent actually did and what came back: UI actions, visible results, backend responses. Write only checks that were really run, and say what was not checked.
- If a check needed a temporary change (a debug route, a patched value), say so and say that it is not in the PR.
- Never write "run `npm run lint`", "check that the checks pass" or "review the code" as a check. The linter and the types may be mentioned only as what they cover.

## Definition of Done

- The target behaviour is implemented.
- `bash harness/scripts/init.sh` passes.
- If `src-tauri/` changed, `cargo check` passes. The user verifies window behaviour. Record that check as pending until the user reports the result.
- If the change broke a rule written in `harness/ARCHITECTURE.md`, that file is updated. Most changes don't need it.
- If the `Api` contract changed: it is checked against the backend documentation, the implementation in `api-facade/http/` and every place that uses it are updated.
- Evidence is recorded in the feature entry in `harness/feature_list.json` or the local `harness/archive/features-done.json`.
- The repository can still be started the standard way.

## End of session

1. Update the feature status in `harness/feature_list.json` and record evidence, unresolved risks and blockers in the feature entry.
2. Commit on a branch with a clear message once the work is in a safe state.
3. Push the branch and open a PR against `master` with `gh pr create`, following "Pull requests". Do it once the Definition of Done is met, so "What was checked" lists real checks. Report the PR link. Don't merge it.
4. Leave the repository in a state where `bash harness/scripts/init.sh` can be run immediately.

## Watch out

- `.env` and `src/constants/apiUrl.ts` hold the backend address; there must be no secrets in the repository. Don't read `.env` without need and don't copy its contents into replies or commits.
- Network access is restricted in two places: the CSP (`connect-src`) in `tauri.conf.json` and `ALLOWED_HOST` in `src-tauri/src/http.rs`; both currently allow only `https://api.fgg-challenge.com`. A new external address must be added to both.
- The `Api` contract must match the real backend. If you change `contracts.ts`, check it against the API documentation, check the implementation in `api-facade/http/` and every place that uses it, not only what `vue-tsc` highlights.
- `README.md` is the Tauri template, not a description of the project. Don't rely on it.
