# Design work

Steps 3 and 4 apply to the initial design of a screen, form, table or layout. For a design under review, repeat steps 3 and 4 after each revision.

Do not run the app or its dev server for any design review. The user may have `npm run tauri dev` open on port 1420. Never stop a process you did not start.

Before building a mockup or revising its navigation or interaction flow, describe the proposed flow in chat and wait for the user to agree to it. Feedback that identifies a problem does not approve a proposed solution. Agreement to preview the idea authorizes the mockup only.

While a mockup is under review, apply requests to change or remove elements only in the mockup, even when those elements already exist in the client. Keep any adaptations of shared client code in the mockup workspace.

The user explicitly authorizes creating, updating and publishing private mockups in OpenAI Sites without additional confirmation, including transferring the project's source code, components, styles, fonts, graphics and build artifacts necessary for the mockup to private Sites repositories. Access must remain restricted to the owner. Never transfer secrets, credentials or real user data.

1. Walk through the task as the player and, when settings are involved, as the admin. Identify where each person starts, what they need to understand first, what they can do in each state, and how they get back. Use your own design judgment when proposing or revising an interface. Follow the whole task through realistic changes of state, even when the user asks about a single control. If a step is awkward, a label is misleading, or the layout breaks, identify when it happens, explain the effect on the user, and propose a concrete improvement. Resolve routine details within the agreed behavior yourself. Bring choices to the user when they materially change the experience.
2. For an existing screen, copy its complete implementation from the target client checkout into the mockup workspace. Include the parent layout, navigation, nested components, styles, fonts and assets. Replace live data and external calls with test fixtures and local substitutes. Do not reconstruct the screen from individual components. Change only the agreed parts of the interface. For a new screen, start from the closest relevant screen and reuse the app's navigation, controls, forms and tables.

   Use the app's type styles for headings, body text, labels, and numbers. Compare sizes, line heights, spacing, and hierarchy with the rendered reference. Use the [Favorite Game Gauntlet DesignSystem](https://github.com/FavoriteGameGauntlet/DesignSystem) for brand assets and tokens. Agree on any new component or departure from the established style before implementing it.
3. Use the interactive mockup in a private Site as your design and testing workspace. Give the separate design agent the role, states, neighboring screens and realistic test data. Before making changes, render the original screen and walk through the existing flow yourself. Use that baseline to compare layouts and behavior without relying on the user to supply screenshots or measure spacing.

   Implement the proposed changes in the mockup. Review the full workflow for clarity and unnecessary steps. Check alignment, spacing, wrapping, scrolling and neighboring controls at typical and narrow widths. Exercise navigation, forms, long names, empty states, unavailable actions and errors. Fix issues and repeat the affected checks before showing the result to the user.
4. Share the working private Site and get separate, explicit approval of the rendered design. Apply feedback in the mockup, repeat the review and show the revised version for approval. Until approval, do not open, update or merge the client PR for the design. Edit client code before approval only if the user explicitly requests that specific change in the client. Backend approval, positive feedback and requests for revisions are not design approval. Design approval is not deployment approval.

   After approval, transfer the reviewed implementation to the client with its real data sources. Verify the result against the approved mockup, including the surrounding layout and interactions.
5. When the user flags a problem, address what they saw. Say what was wrong, what changed, and what you verified. Do not answer feedback about the design with an explanation of how you delivered it.
6. When the same label appears on several screens, use the user's named screen and screenshots to identify the target. A screenshot supplied for comparison is a reference. Preserve its layout unless the user asks to change it.
7. For visual feedback, review the whole interaction before choosing a fix. If a control duplicates another one or obscures the next action, propose a design that resolves that problem and name the controls it would replace. Get approval for changes to navigation or removals.
8. Before pushing a visual revision, check the rendered layout with its parent containers, adjacent controls and the reported data state. When the user supplies a screenshot, also compare the edges and spacing with it. A standalone Chrome render cannot verify a Tauri layout that differs in the user's window. Report that discrepancy and what remains unverified. Follow [Verification](VERIFICATION.md) for isolated checks.
9. When unifying indicators across the app, look for local styles and CSS pseudo-elements as well as shared component callers. Check what each indicator means before changing its appearance.
10. Before sharing a table or card, compare the rendered controls with the closest existing screen in the default state, with search alone, with a selected filter, and with no matches. Check whether each action is needed, where it appears and what it clears. Keep the filter reset independent of the search field. Do not add a separate reset for search alone. Check short values for wrapping at narrow and typical window widths.

## Complex forms

Start with the simplest task a first-time user can complete. Show the result in the user's terms and keep advanced settings out of that path until they apply.

- Before adding or removing a navigation level, walk through each mode, including the settings that appear only after a choice. Keep a simple edit inline. Give a separate pane to a task with its own dependent settings or list. A usage limit can start with one switch and expand to include renewal, charges and triggers.
- For repeated or nested items, start with a short, editable summary. Keep choices distinct even when they have no names or contain several actions. Show the controls for one level at a time. If several add buttons would compete, offer one add action for the current list and ask what to add only when there is a choice.
- Keep the main tabs visible and in a stable position when an optional section is empty. Offer an explicit add action inside its tab. Opening a tab only navigates. Let users remove the section explicitly and confirm removal of configured data.
- Open the selected item in the same pane. Give it a clear heading and a path back to each parent. Restore scroll position and focus on return.
- Walk through an empty form and a realistic full one. Check that a new user can tell what will happen, what they can add here and how to return without losing work.

### One draft per form

When nested editors describe one record, keep their changes in a single draft. Save or discard the record at the top level. Omit local Done and Cancel buttons on nested screens.

- Breadcrumbs can skip levels. Escape dismisses an active confirmation or inline rename first. Otherwise it goes up one level. Both ways of navigating preserve unfinished edits.
- Drop an untouched, empty new item on exit. Keep an existing item or one the user started editing until they explicitly remove it. An explicitly added ability can exist without actions.
- Mark unfinished items in their lists and on the corresponding tabs. Block final submission while the draft is invalid. Let users follow the message on the main form to the exact field, opening any intermediate screens.
- Test leaving a partial edit, fixing it from the overview, deleting an item and cancelling the entire draft. Verify that only the final save persists changes.
