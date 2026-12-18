# Favorite Game Gauntlet (fgg-application)

Desktop client on Tauri 2 (Rust) + Vue 3 + TypeScript + Pinia. It talks to the backend over HTTP; there is no server code in this repository. The interface is in Russian.

Goal: leave the repository in a state the next session can continue from without guessing.

## Scope

Work in `fgg-application` and in any related repository needed to complete the requested task. Follow each repository's instructions and keep changes scoped to the task. Use the published API documentation at https://api.fgg-challenge.com/scalar for deployed contracts. For a coordinated API change, use the updated OpenAPI specification in `fgg-server` as the contract for the client.

## Architecture

The structure of `src/`, the domain (parties, wheel, resources, journal, admin) and the cross-cutting flows (login, data loading, timer, HTTP layer, forms, styles) are described in [harness/ARCHITECTURE.md](harness/ARCHITECTURE.md). Read it before planning changes, before looking for answers in the code. If a change makes the document disagree with the code, update it.

## Starting work

1. Switch to `master`, update it (`git pull`) and create a new branch from it; work only there. Don't read the commit history.
2. Select work from GitHub as described in "GitHub Issues and Projects".
3. Run `bash harness/scripts/init.sh` (eslint, vue-tsc) from the repo root. It only checks and never rewrites files. If it fails, fix that first.

## GitHub Issues and Projects

Use [Issues](https://github.com/FavoriteGameGauntlet/Application/issues) for scope, acceptance criteria and dependencies. The private [FGG project](https://github.com/orgs/FavoriteGameGauntlet/projects/1) tracks work across repositories. [Очередь](https://github.com/orgs/FavoriteGameGauntlet/projects/1/views/2) lists open issues by ascending numeric `Порядок`. [Доска](https://github.com/orgs/FavoriteGameGauntlet/projects/1/views/3) groups work by `Status`. Original priorities in imported issues are historical.

Use the GitHub API through `gh` for project operations. Match each item by repository and issue number. For bulk updates, batch the changes and read back the saved values. If access fails, check the API response and report any missing permissions before switching to browser input.

1. Read the issue, discussion, dependencies and linked PRs before planning. Check what the current code already does. If the user names work, use that issue or search open and closed issues for a match. Otherwise resume available work in progress in this repository, then take the unblocked open issue with the lowest number in `Порядок`. Sort unranked issues last and break ties by issue number. Skip tasks waiting on a dependency or the user and report why.
2. Follow the plan approval rules before writing to GitHub. An explicit request to file an issue covers filing it. For a new task without a matching issue, create one in the owning repository. Use the feature or bug template and write in Russian. Link dependencies across repositories from the side that can safely disclose them. Keep private details out of public issues and PRs.
3. Add each new issue to FGG as `Todo`. Use the user's priority or append it to the queue. Set `In Progress` when implementation starts. For a blocker, record what remains and what will unblock it in the issue. If project access fails, report the missing access and pending updates. Continue explicitly requested work using the issue. If the user gave no task, ask before choosing one without the queue. Never infer priority from the order GitHub returns issues.
4. Record verification, remaining risks and outstanding user checks in the PR. If work stops before a PR, record progress in the issue. Add later user verification to the issue. Include `Closes #N` in the PR that completes the issue on merge into `master`. For partial work, use a plain reference. For work spanning repositories, link the related PRs and reserve closure for the final one. Qualify cross-repository references with the owner and repository.
5. Keep the issue open until merge. Set `Done` only after completion, checking the issue and project when following up on a merge. If the user cancels the work, close the issue as `not planned` with the reason and archive its project item. Preserve the discussion.

A check only the user can perform does not delay opening the PR. Record what you verified and what remains pending.

## Checks

The project has no general test suite. Focused interface definition checks live in `src/interface/locations.test.ts`; run them with `node --experimental-transform-types src/interface/locations.test.ts` when changing the interface tree or its traversal. Before treating work as finished, run:

```bash
npm run lint            # eslint ./src
npx vue-tsc --noEmit    # types, .vue files included
npx prettier -w <files> # format only the changed files
```

`npm run build` = `vue-tsc --noEmit && vite build`. The agent checks Rust with `cargo check` in `src-tauri/`. The user runs `npm run tauri dev` to verify the window when a change touches `src-tauri/` or window behaviour.

Run manual checks and checks with mocked data only when the user explicitly requests them.

After the last check that needs temporary probes, timing logs, debug routes, flags, or patched values, remove them from the working tree. Keep the measurements and observations in the verification evidence. Before committing, rerun the required checks and inspect the full PR diff for test-only code and files. Retain diagnostic code only when the user explicitly requests it as part of the deliverable.

## Plan before edits

When starting a new task, write a plan after the startup steps and before the first edit of any file. Wait until the user has read it and answered. Until then only read, no edits. Resolving conflicts and applying requested fixes to an existing PR continue the same task, even in a new chat.

A user choosing an offered option or agreeing to a described change approves that decision. Proceed without another plan confirmation. Resolve routine implementation details within the agreed scope yourself, including placing an existing control in its supported location. Ask again only when a new decision materially changes the agreed behaviour, scope, removals or consequences. When the user explicitly asks to change this approval rule, apply that instruction without asking them to approve the same rule change again.

**A pending decision pauses the whole task.** Once you ask the user to decide how or whether to proceed, wait for their explicit answer, even if you asked asynchronously or the user already approved the original request. A question about a consequence can change the original decision. Do not split off a supposedly independent part of the same change to keep working. Until the user answers, only read. Do not edit files, implement or test a proposed option, commit, push or update a PR. Silence, elapsed time and a preselected option never count as approval.

When the user points out a failure in your working process, correct the relevant instruction in `AGENTS.md` so the same mistake is less likely to recur. State the specific rule you changed. Keep the correction scoped to the failure.

The user reads the architecture and the questions, not lists of items. The plan has three parts:

1. **Design.** One or two paragraphs: what the feature does, which screen, store or `Api` layer owns each concept, how data moves between them. A flow of three to five lines is fine. No names of components, stores, `Api` methods, contract fields, routes or `StoreKey` keys.
2. **Questions.** Every open decision, with the options ranked by design (see "Working rules"): the option that puts the code in its proper place first, the cost of each option, the recommended one marked.
3. **Mine and removals.** Only what the issue or the user's words do not name literally, with the reason, and every removal. A working screen, field or method is removed only on the word of the issue or the user. A check outside `init.sh` (`cargo check`, running the app, a check by the user) goes here too.

The plan has no list of components, `Api` methods, fields, routes or `StoreKey` keys (the diff and the PR show them) and no verification steps (`init.sh` covers them).

- Put nothing into the plan "for compatibility".
- Name every helper, type or check that two or more sections use and put it where the concept it works on lives, not in one of its users for the other to call.
- If a change to the plan materially affects the agreed behaviour, scope, removals or consequences, explain it and ask for a decision before proceeding.
- A one-line fix gets a one-line plan.

### Design work

Before building a mockup or revising its navigation or interaction flow, describe the proposed flow in chat and wait for the user to agree to it. Feedback that identifies a problem does not approve a proposed solution. Agreement to preview the idea authorizes the mockup only. Get separate approval of the rendered design before implementing it in the client.

Use a private mockup and get explicit approval before implementing the initial design of a screen, form, table, or layout. After the initial design is approved, make requested revisions directly in the client. Steps 3 and 4 apply to the initial design.

While a mockup is under review, apply requests to change or remove elements only in the mockup, even when those elements already exist in the client. Keep any adaptations of shared client code in the mockup workspace. Edit the client before design approval only if the user explicitly asks for that specific change in the client.

The user explicitly authorizes creating, updating and publishing private mockups in OpenAI Sites without additional confirmation, including transferring the project's source code, components, styles, fonts, graphics and build artifacts necessary for the mockup to private Sites repositories. Access must remain restricted to the owner. Never transfer secrets, credentials or real user data.

1. Walk through the task as the player and, when settings are involved, as the admin. Identify where each person starts, what they need to understand first, what they can do in each state, and how they get back. Use your own design judgment when proposing or revising an interface. Follow the whole task through realistic changes of state, even when the user asks about a single control. If a step is awkward, a label is misleading, or the layout breaks, identify when it happens, explain the effect on the user, and propose a concrete improvement. Resolve routine details within the agreed behavior yourself. Bring choices to the user when they materially change the experience.
2. Start from the closest relevant screen and reuse the app's navigation, controls, forms, and tables. Keep only the parts that serve the task. Use the app's type styles for headings, body text, labels, and numbers. Compare sizes, line heights, spacing, and hierarchy with the rendered reference. Use the [Favorite Game Gauntlet DesignSystem](https://github.com/FavoriteGameGauntlet/DesignSystem) for brand assets and tokens. Agree on any new component or departure from the established style before implementing it.
3. Build the interactive mockup as a private Site using Sites. Give the separate design agent the role, states, neighboring screens, and realistic data, including long names, empty states, and errors. Walk through the rendered mockup yourself before sharing it: check navigation, forms, unavailable actions, and scrolling. Do not run the app or its dev server for design review: the user may have `npm run tauri dev` open on port 1420. Never stop a process you did not start.
4. Share the link to the working private Site and ask for approval. Until approval, do not edit client code or open, update, or merge the client PR for the design. Backend approval, positive feedback, and requests for revisions are not design approval. Design approval is not deployment approval.
5. When the user flags a problem, address what they saw. Say what was wrong, what changed, and what you verified. Do not answer feedback about the design with an explanation of how you delivered it.
6. When the same label appears on several screens, use the user's named screen and screenshots to identify the target. A screenshot supplied for comparison is a reference. Preserve its layout unless the user asks to change it.
7. For visual feedback, review the whole interaction before choosing a fix. If a control duplicates another one or obscures the next action, propose a design that resolves that problem and name the controls it would replace. Get approval for changes to navigation or removals.
8. Before pushing a visual revision, check the rendered layout with its parent containers, adjacent controls and the reported data state. Compare the edges and spacing with the user's screenshot. A standalone Chrome render cannot verify a Tauri layout that differs in the user's window. Report that discrepancy and what remains unverified. Keep the restrictions on running the app, its dev server and manual or mocked checks.
9. When unifying indicators across the app, look for local styles and CSS pseudo-elements as well as shared component callers. Check what each indicator means before changing its appearance.
10. Before sharing a table or card, compare the rendered controls with the closest existing screen in the default state, with search alone, with a selected filter, and with no matches. Check whether each action is needed, where it appears and what it clears. Keep the filter reset independent of the search field. Do not add a separate reset for search alone. Check short values for wrapping at narrow and typical window widths.

## Working rules

- One feature at a time.
- When replacing a component, trace all its callers, including dynamic imports and slots. Report equivalent implementations, migrate their callers and remove obsolete components, styles and helpers within the approved scope. Explain any distinct behavior that still requires a separate implementation.
- Find the cause of a reported problem before making changes. Identify the nearby behavior and layout to preserve, including the order and placement of visible elements. Verify the requested change and those neighboring details separately against the pre-change view or an unaffected equivalent. For shared code, check each affected caller in the relevant states. Revisit any workaround after addressing the cause.
- Written code does not make a feature complete; verification does.
- Stay within the feature's scope unless a blocker requires a narrow fix.
- Don't silently change the verification rules (`eslint.config.ts`, `tsconfig.json`, `.prettierrc`, "Checks", "Definition of Done").
- Prefer files in the repository to summaries in chat.
- After edits, format only the changed files, not the whole tree.
- Never commit to `master`; work in a branch. Branch names contain no slashes (`admin-free-manual-change`, not `feature/admin-free-manual-change`).
- When the user tells you to start a feature, create its branch yourself and don't ask about it. If the working tree already has uncommitted changes at that moment, do nothing at all: don't switch or create a branch, don't stash, don't edit files. Ask the user whether those changes are needed and wait for the answer.
- Any other request in the middle of a session (an issue request, a text fix, a question) is done in the current branch. Don't create or switch a branch for it and don't open a separate PR; it goes into the PR of the current work.
- Commit titles carry no issue or PR links.
- `AGENTS.md` and the `harness/` files are tracked like the rest of the code: a change to them goes through a branch and a PR.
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
- End every new commit message you create, including merge and squash-merge commits, with exactly one Codex trailer in the form `Co-Authored-By: Codex MODEL <noreply@openai.com>`. Before creating the commit, check the active Codex chat's metadata for its exact model identifier. Use that identifier verbatim for `MODEL`. If the identifier cannot be confirmed after checking the metadata, use `Co-Authored-By: Codex <noreply@openai.com>`. Leave a blank line before the trailer block. Preserve other trailers and use the repository's normal author and committer settings.
- The version lives in three places: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (+ `Cargo.lock`). Change it only with `npm version <x>`: the `scripts/bump-version.mjs` script syncs the others and runs `cargo update -p fgg`. Don't edit the version by hand.
- `.github/workflows/release.yml` builds a release on a `v*` tag (Windows NSIS, Linux AppImage). Don't create or push tags without an explicit request.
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
- Record verification results and pending checks in the linked PR or issue.
- The repository can still be started the standard way.

## End of session

1. Update the issue and project status. Leave completion to the PR merge.
2. Commit on a branch with a clear message once the work is in a safe state.
3. Push the branch and open a PR against `master` with `gh pr create`, following "Pull requests". Do it once the Definition of Done is met, so "What was checked" lists real checks. Report the PR link. Don't merge it.
4. Leave the repository in a state where `bash harness/scripts/init.sh` can be run immediately.

## Watch out

- `.env` and `src/constants/apiUrl.ts` hold the backend address; there must be no secrets in the repository. Don't read `.env` without need and don't copy its contents into replies or commits.
- Network access is restricted in two places: the CSP (`connect-src`) in `tauri.conf.json` and `ALLOWED_HOST` in `src-tauri/src/http.rs`; both currently allow only `https://api.fgg-challenge.com`. A new external address must be added to both.
- The `Api` contract must match the real backend. If you change `contracts.ts`, check it against the API documentation, check the implementation in `api-facade/http/` and every place that uses it, not only what `vue-tsc` highlights.
- `README.md` introduces the client and covers installation and local startup. Use `harness/ARCHITECTURE.md` for implementation details.
