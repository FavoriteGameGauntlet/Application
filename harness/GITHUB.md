# GitHub workflow

## GitHub Issues and Projects

For a version release, follow the [release playbook](PLAYBOOK.md#releasing-a-version) and skip the issue and project steps throughout this guide. Track the release in its PR and GitHub Releases. Create a release issue only if the user explicitly requests one.

Use [Issues](https://github.com/FavoriteGameGauntlet/Application/issues) for scope, acceptance criteria and dependencies. The private [FGG project](https://github.com/orgs/FavoriteGameGauntlet/projects/1) tracks work across repositories. [Очередь](https://github.com/orgs/FavoriteGameGauntlet/projects/1/views/2) lists open issues by ascending numeric `Порядок`. [Доска](https://github.com/orgs/FavoriteGameGauntlet/projects/1/views/3) groups work by `Status`. Original priorities in imported issues are historical.

Use the GitHub API through `gh` for project operations. Match each item by repository and issue number. For bulk updates, batch the changes and read back the saved values. If access fails, check the API response and report any missing permissions before switching to browser input.

1. Read the issue, discussion, dependencies and linked PRs before planning. Check what the current code already does. If the user names work, use that issue or search open and closed issues for a match. Otherwise resume available work in progress in this repository, then take the unblocked open issue with the lowest number in `Порядок`. Sort unranked issues last and break ties by issue number. Skip tasks waiting on a dependency or the user and report why.
2. Follow the [plan approval rules](../AGENTS.md#decisions-and-approval) before writing to GitHub. An explicit request to file an issue covers filing it. For a new task without a matching issue, create one in the owning repository. Use the feature or bug template and write in Russian. Link dependencies across repositories from the side that can safely disclose them. Keep private details out of public issues and PRs.
3. Add each new issue to FGG as `Todo`. Use the user's priority or append it to the queue. Set `In Progress` when implementation starts. For a blocker, record what remains and what will unblock it in the issue. If project access fails, report the missing access and pending updates. Continue explicitly requested work using the issue. If the user gave no task, ask before choosing one without the queue. Never infer priority from the order GitHub returns issues.
4. Record verification, remaining risks and outstanding user checks in the PR. If work stops before a PR, record progress in the issue. Add later user verification to the issue. Include `Closes #N` in the PR that completes the issue on merge into `master`. For partial work, use a plain reference. For work spanning repositories, link the related PRs and reserve closure for the final one. Qualify cross-repository references with the owner and repository.
5. Keep the issue open until merge. Set `Done` only after completion, checking the issue and project when following up on a merge. If the user cancels the work, close the issue as `not planned` with the reason and archive its project item. Preserve the discussion.

A check only the user can perform does not delay opening the PR. Record what you verified and what remains pending.

## Branches

- Never commit to `master`; work in a branch. Branch names contain no slashes (`admin-free-manual-change`, not `feature/admin-free-manual-change`).
- When the user tells you to start a feature, create its branch yourself and don't ask about it. If the working tree already has uncommitted changes at that moment, do nothing at all: don't switch or create a branch, don't stash, don't edit files. Ask the user whether those changes are needed and wait for the answer.
- Any other request in the middle of a session (an issue request, a text fix, a question) is done in the current branch. Don't create or switch a branch for it and don't open a separate PR; it goes into the PR of the current work.
- Commit titles carry no issue or PR links.
- `AGENTS.md` and the `harness/` files are tracked like the rest of the code: a change to them goes through a branch and a PR.

## Git and release

- Merge PRs into `master` only with explicit user approval. Use Squash and merge (`gh pr merge <N> --squash`) so each PR becomes one commit. Set the squash title and body explicitly to follow the commit rules below.
- Commit messages: English, imperative mood (`Add the free manual change to the admin sidebar`), no full stop in the title. A commit is a title and at most two lines of body; the diff already shows what changed.
- End every new commit message you create, including merge and squash-merge commits, with exactly one Codex trailer in the form `Co-Authored-By: Codex MODEL <noreply@openai.com>`. Before creating the commit, check the active Codex chat's metadata for its exact model identifier. Use that identifier verbatim for `MODEL`. If the identifier cannot be confirmed after checking the metadata, use `Co-Authored-By: Codex <noreply@openai.com>`. Leave a blank line before the trailer block. Preserve other trailers and use the repository's normal author and committer settings.
- The version lives in three places: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (+ `Cargo.lock`). Change it only with `npm version <x>`: the `scripts/bump-version.mjs` script syncs the others and runs `cargo update -p fgg`. Don't edit the version by hand.
- `.github/workflows/release.yml` builds a release on a `v*` tag (Windows NSIS, Linux AppImage). Don't create or push tags without an explicit request.
- [Playbook](PLAYBOOK.md) describes the release procedure and the format of the release description. Read it only when the user asks for a release.
- The auto-updater verifies a signature (`plugins.updater.pubkey` in `tauri.conf.json`). Don't touch the key or that block.

## Pull requests

- The description is written in English.
- Commits and PR descriptions are short. A PR consists of "What changed" (2 to 4 sentences), "Order" (only when the merge order matters: one sentence with the order that works, nothing about other orders), "What was checked" (one line per real check) and "Not checked". No story of how the work went, no repeated evidence, no function-by-function list. Use `antislop:antislop-copywriting` only for commit and PR text when available. Apply these rules even if it is unavailable: no em dashes, filler or buzzwords. If a description passes about 250 words, cut it.
- Never write a bare `#123` for a PR of another repository: GitHub links it to issue 123 of the repository this PR is in. Write `FavoriteGameGauntlet/Server#123` or `FavoriteGameGauntlet/Database#123`. After `gh pr create` or `gh pr edit`, grep the body for `#` followed by a digit and check each hit. Commits carry no links at all.
- The description has a "What was checked" section and no test plan. It lists what the agent actually did and what came back: UI actions, visible results, backend responses. Write only checks that were really run, and say what was not checked.
- If a check needed a temporary change (a debug route, a patched value), say so and say that it is not in the PR.
- Never write "run `npm run lint`", "check that the checks pass" or "review the code" as a check. The linter and the types may be mentioned only as what they cover.

## End of session

1. Update the issue and project status. Leave completion to the PR merge.
2. Commit on a branch with a clear message once the work is in a safe state.
3. Push the branch and open a PR against `master` with `gh pr create`, following "Pull requests". Do it once the [Definition of Done](VERIFICATION.md#definition-of-done) is met, so "What was checked" lists real checks. Report the PR link. Don't merge it.
4. Leave the repository in a state where `bash harness/scripts/init.sh` can be run immediately.
