# Engineering

## Code conventions

- When replacing a component, trace all its callers, including dynamic imports and slots. Report equivalent implementations, migrate their callers and remove obsolete components, styles and helpers within the approved scope. Explain any distinct behavior that still requires a separate implementation.
- Shared dialogs must support mounting both closed and already open. Initialize state used by immediate watchers before registering those watchers. Do not rely on a dialog mounting closed first.
- For pages, blocks, dialogs or feedback locations, follow “Определения интерфейса” in [Architecture](ARCHITECTURE.md).
- Imports are relative (`../../stores/x`). The `@` alias is configured in Vite but not used in the code.
- Components use `<script setup lang="ts">`, with props through `defineProps` and destructuring.
- Show API errors through `useToastStore().error(e)` and client messages through `toast.show(title, text, tone)`.
- Calendar logic and formatting use `@js-temporal/polyfill` (see `api-facade/http.ts`, `api-facade/http/games.ts`). Plain timestamps and the timer run on `Date.now()`, which is fine. Write new calendar logic with Temporal.
- Write interface text in Russian. Write code comments in English. Explain why the code works this way.
- Explanatory text in the interface (hints under fields, notes under tables, captions that explain a state) is bad UI. Let the interface say it: a label, a badge, a disabled control. A hint is allowed only in an exceptional case; say in the reply why it is needed.
- Facts are never joined into one line with a separator character (`·`, `•`, `|`, `/`). Each fact is its own element: a line, a badge, or a label with a value. Data reaches the screen as separate facts (an array or a pair), and the screen lays them out; a code that builds «3 участника · до 30.11» is wrong.
- `src/assets/` (icons, fonts) is excluded from the linter; don't edit it by hand.

## API changes

Check `src/api-facade/contracts.ts` against the [published API](https://api.fgg-challenge.com/scalar) for deployed contracts or the updated OpenAPI specification in the Server checkout for coordinated changes. Update the implementation in `src/api-facade/http/` and check every caller, including those that still pass `vue-tsc`.

## Integration boundaries

- `.env` and `src/constants/apiUrl.ts` hold the backend address; there must be no secrets in the repository. Don't read `.env` without need and don't copy its contents into replies or commits.
- Network access is restricted in two places: the CSP (`connect-src`) in `tauri.conf.json` and `ALLOWED_HOST` in `src-tauri/src/http.rs`; both currently allow only `https://api.fgg-challenge.com`. A new external address must be added to both.
- `README.md` introduces the client and covers installation and local startup. Use [Architecture](ARCHITECTURE.md) for implementation details.
