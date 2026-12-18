import { nameMaxLength } from '../constants/nameLimits.ts'
import type {
	HistoryEventKind,
	ItemEntryRow,
	PerkTriggerAction,
} from '../api-facade/contracts'
import type { PickOption } from './ui/UiPickList.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'

export type FormField = {
	key: string
	label: string
	/**
	 * a single line by default; `check` is a switch, `chips` picks several of
	 * `options` through a "+" link, `choice` picks one of `options` as a chip,
	 * `segment` picks one of `options` in a segmented control (for the `aside`
	 * of a section or of a `rows` field), `span` is a length as a number and a unit (its value is
	 * the seconds), `dates` is a period of days (its value is «2026-11-01/2026-11-30»,
	 * both days included), `arrow` is
	 * a sign between two columns and holds no value, `pick` picks some of `options`
	 * from a list of rows (the value is the picked `value`s), `rating` is a mark
	 * from 1 to 10 (its value is the number as a string), `triggers` is a list of
	 * the events that act on the charges of a perk ability
	 */
	type?:
		| 'line'
		| 'area'
		| 'tags'
		| 'check'
		| 'select'
		| 'rows'
		| 'color'
		| 'chips'
		| 'choice'
		| 'segment'
		| 'span'
		| 'arrow'
		| 'pick'
		| 'rating'
		| 'triggers'
	placeholder?: string
	/** Maximum code points for a line or text area. */
	maxLength?: number
	/** Keep an overlong draft editable and report the limit on submit. */
	allowOverflow?: boolean
	hint?: string
	/** the `hint` names why the form cannot be filled yet, so it is red */
	invalid?: boolean
	/** for a `check`: the switch is off limits, the text says why on hover */
	disabledReason?: string
	/** for a `segment`: the control shows its value but cannot be changed */
	disabled?: boolean
	/** for a `segment`: the only value it can hold now; the control shows it, cannot be changed and saves it in place of the picked one */
	forced?: string
	/** for a `line`: the refusal of the last save, red under the field in place of `hint` */
	error?: string
	/**
	 * for `select`, `chips`, `choice` and `pick`; `hint` of an option is the line
	 * under it in the menu, `meta` is the quiet text at the end of a `pick` row,
	 * `color` makes a `pick` row start with the avatar of a player
	 */
	options?: (PickOption & { hint?: string })[]
	groups?: OptionGroup[]
	/** A select whose new choice makes another field's value invalid. */
	clearOnSelect?: string
	/** for `pick`: exactly this many are picked; 1 makes it a choice of one. Without it any number from one up */
	limit?: number
	/** for `rows`: which resources a row names and what its amount means */
	variant?: RowsVariant
	/** for `rows`: what the rows are for, shown while there are none */
	empty?: string
	/** for `rows`, `triggers` and `chips`: the text of the "+" link */
	addLabel?: string
	/** for `triggers`: the action column is hidden, the trigger only counts an event */
	hideTriggerActions?: boolean
	/** for `rows`: a `segment` at the end of the title line of the rows, as `FormSection.aside` is for a section */
	aside?: FormField
	/** the field stays folded behind a "+ label" link until it has a value or is asked for */
	optional?: boolean
	/** the form does not save without it; the noun that the footer names after «Заполните» ("название") */
	required?: string
	/**
	 * what is wrong with the value as a sentence for the footer ("Минимум
	 * должен быть целым"), checked after every edit while the field is shown;
	 * the field turns red and the form does not save
	 */
	check?: (values: FormValues) => FormProblem | undefined
	/** `required` does not count while the `check` field `key` is `is`: the field is one of two ways to fill the form */
	requiredUnless?: { key: string; is: string | boolean }
	/** a digits-only line in the mono face */
	numeric?: boolean
	/** the width of the field in px; the field takes the whole line by default */
	width?: number
	/** in a section with `columns`: the column the field sits in, counted from 1; the next free one by default */
	column?: number
	/** for `color`: the name on the avatar that shows the color */
	name?: string
	/** for `color`: the picture inside the preview of the selected color */
	avatarUrl?: string | null
	/** the field is shown only while the `check` field `key` is `is`, or the `line`, `select`, `choice` or `segment` field holds `is` */
	when?: { key: string; is: string | boolean }
}

/**
 * What is wrong in a field, as a sentence for the footer. In a `rows`
 * field `row` (from 0) and `cell` say where, and only that cell turns red.
 */
export type FormProblem = {
	text: string
	row?: number
	cell?: 'target' | 'amount'
}

/**
 * A rule over several fields (the minimum is not above the maximum): while
 * `check` names a problem, every shown field of `fields` turns red.
 */
export type FormCheck = {
	fields: string[]
	check: (values: FormValues) => string | undefined
}

/**
 * A titled group of fields. In a group with `columns` (a CSS grid template) the
 * fields sit side by side and their labels are quiet. `aside` sits at the end
 * of the title line. A section with no shown field and no `aside` is hidden.
 * With `FormDialog.tabs` the section belongs to the tab `tab`, the first by default.
 */
export type FormSection = {
	titleResource?: PickOption['resource']
	title?: string
	columns?: string
	aside?: FormField
	tab?: string
	fields: FormField[]
}

/**
 * A tab of a form. The tab is shown while its `when` holds; the bar is shown
 * while there is more than one tab. A red dot on the tab means that a shown
 * field of it with `required` is empty or a shown field of it has a problem.
 */
export type FormTab = {
	key: string
	label: string
	when?: { key: string; is: string | boolean }
}

/**
 * `change`: any resource, the amount keeps the sign. `cost`: any resource, the
 * amount is positive. `item-entry`: like `change`, plus a chosen item copy and
 * whom the row acts on. `modifier`: a point type only, the amount keeps the sign.
 */
export type RowsVariant =
	| 'change'
	| 'cost'
	| 'item-entry'
	| 'modifier'
	| 'reward'

/** a row of a `rows` field as the user types it */
export type FormRow = {
	/** Shared points use the points kind as soon as the player chooses a target. */
	kind: ItemEntryRow['kind'] | 'shared-points'
	/** the id of the point type, item, perk or effect */
	targetId: string
	/** the sign is the action: a minus takes away, no sign gives */
	amount: string
	who: 'self' | 'chosen'
}

/** a row of a `triggers` field as the user picks it */
export type TriggerFormRow = {
	action: PerkTriggerAction
	eventKind: HistoryEventKind
	/** the id of the point type or the exchange, or the end state of the game, that narrows the event; empty = any */
	filter: string
}

/** `line`, `area`, `select`, `choice`, `segment`, `span`, `dates`, `color` and `rating` give a string, `tags`, `chips` and `pick` a list, `check` a flag, `rows` a list of rows, `triggers` a list of trigger rows */
export type FormValues = Record<
	string,
	string | string[] | boolean | FormRow[] | TriggerFormRow[]
>

export const nameField = {
	key: 'name',
	maxLength: nameMaxLength,
	label: 'Название',
	required: 'название',
} satisfies FormField

export const descriptionField = {
	key: 'description',
	label: 'Описание',
	type: 'area',
	optional: true,
	maxLength: 2000,
} satisfies FormField
