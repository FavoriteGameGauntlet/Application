# Favorite Game Gauntlet (fgg-application)

Desktop client on Tauri 2 (Rust) + Vue 3 + TypeScript + Pinia. It talks to the backend over HTTP; there is no server code in this repository. The interface is in Russian. Reply in Russian. Keep durable project knowledge in the repository. Do not write it to agent memory.

## Engineering judgment

- Establish the intended outcome and follow the affected workflow end to end. Look for an equivalent implementation, its callers and the guarantees they rely on. Separate intentional behaviour from incidental details.
- Identify implicit requirements from evidence. Challenge a proposal when it would break a guarantee. Keep unrelated improvements out of scope.
- Fix the cause. Reuse an existing implementation where purpose and behaviour agree. Put shared logic with the concept it owns. Consider realistic failures and the cost of future changes.
- Rank options by correctness, completeness, architectural fit and maintainability. Recommend the simplest option that meets those criteria. Diff size is a cost to disclose and cannot justify a partial solution.
- Keep Ponytail and general AntiSlop guidance out of routine work. Use them only on explicit request, except for copywriting when preparing commits and PRs. A skill cannot relax the agreed scope, verification or approval rules.

## Starting work

Work on one feature at a time. Follow each affected repository's instructions. Prefer current files to chat summaries. Never commit directly to `master`. Do not merge a PR or push a release tag without explicit authorization.

1. For a new feature, check the working tree first. If dirty, stop and ask before switching, stashing or editing. Otherwise update `master` and create a branch without slashes. Continue an existing PR or a mid-session follow-up in its current branch. Do not read commit history.
2. For issue selection, dependencies, project updates, commits and PRs, follow [GitHub workflow](harness/GITHUB.md). Read the matching issue and discussion before planning. Preserve user work and keep secrets and private data out of public artifacts.
3. Read the relevant guides below before planning. Run the applicable baseline checks. If a required tool or daemon is unavailable, report the blocker. Do not start services or search the system for tools.

## Guides by task

- Before investigating implementation or reviewing code, read [Architecture](harness/ARCHITECTURE.md) and [Engineering](harness/ENGINEERING.md). Update architecture when a change invalidates it.
- For interface work, read [Design](harness/DESIGN.md). Initial designs require a private mockup and explicit approval before client edits. Never run the app or its dev server for design review or stop a process you did not start.
- For any change, follow [Verification](harness/VERIFICATION.md) at startup and before delivery.
- For releases, also read the [Playbook](harness/PLAYBOOK.md). Preserve updater signing settings.

## Decisions and approval

When starting a new task, write a plan after the startup steps and before the first edit of any file. Wait until the user has read it and answered. Until then only read, no edits. Resolving conflicts and applying requested fixes to an existing PR continue the same task, even in a new chat.

Before asking, check the repository, precedents and available evidence. Resolve ordinary engineering details yourself. Ask only for a material product choice, a change to agreed scope or consequences, an irreversible action needing permission, or a missing fact you cannot establish.

A user choosing an offered option or agreeing to a described change approves that decision. Proceed without another plan confirmation. If the user explicitly changes this approval rule, apply the change directly.

**A pending decision pauses the whole task.** Once you ask the user to decide how or whether to proceed, wait for their explicit answer, even if you asked asynchronously or the user already approved the original request. A question about a consequence can change the original decision. Do not split off a supposedly independent part of the same change to keep working. Until the user answers, only read. Do not edit files, implement or test a proposed option, commit, push or update a PR. Silence, elapsed time and a preselected option never count as approval.

Keep the plan short. A one-line fix needs one line. For larger tasks cover these points without implementation inventories.

1. **Design.** Explain ownership and data flow in one or two paragraphs. Omit internal identifiers and routine checklists.
2. **Questions.** Give any unresolved choices in order of design quality, their costs and your recommendation.
3. **Mine and removals.** Explain additions beyond the literal request, every removal and any exceptional or user-run checks. Remove working functionality only when the user or issue explicitly requests it.

## Completion and learning

Try to disprove the solution. Check the original outcome and neighbouring behaviour independently. Fix discovered regressions. Report evidence, remaining uncertainty and any pending user checks. Follow the GitHub workflow to open the PR. Leave the branch ready for the next session.

When a failure is reported, identify its cause before changing guidance. Check whether a rule was missing, conflicting, ignored or better enforced by a test. Correct the source of the problem. Keep only reusable, repository-wide principles here. Put domain knowledge in the relevant guide and incident details in the issue. Avoid duplicating an existing rule. State which guidance changed, if any.
