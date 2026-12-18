# Engineering

Work in `fgg-application` and in any related repository needed to complete the requested task. Follow each repository's instructions and keep changes scoped to the task. Use the published API documentation at https://api.fgg-challenge.com/scalar for deployed contracts. For a coordinated API change, use the updated OpenAPI specification in `fgg-server` as the contract for the client.

- Identify each helper, type or check that two or more sections use and put it where the concept it works on lives, not in one of its users for the other to call.

## Code conventions

- When replacing a component, trace all its callers, including dynamic imports and slots. Report equivalent implementations, migrate their callers and remove obsolete components, styles and helpers within the approved scope. Explain any distinct behavior that still requires a separate implementation.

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

## Integration boundaries

- `.env` and `src/constants/apiUrl.ts` hold the backend address; there must be no secrets in the repository. Don't read `.env` without need and don't copy its contents into replies or commits.
- Network access is restricted in two places: the CSP (`connect-src`) in `tauri.conf.json` and `ALLOWED_HOST` in `src-tauri/src/http.rs`; both currently allow only `https://api.fgg-challenge.com`. A new external address must be added to both.
- The `Api` contract must match the real backend. If you change `contracts.ts`, check it against the API documentation, check the implementation in `api-facade/http/` and every place that uses it, not only what `vue-tsc` highlights.
- `README.md` introduces the client and covers installation and local startup. Use [Architecture](ARCHITECTURE.md) for implementation details.
