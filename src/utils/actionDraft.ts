import type {
	ActionList,
	ApplyMode,
	ResourceActionRow,
} from '../api-facade/contracts'
import type {
	FormField,
	FormProblem,
	FormRow,
	FormValues,
} from '../components/formDialog'
import {
	actionsToForm,
	parsedRows,
	parseActions,
	rowProblems,
} from './formRows'
import { groupActions, hasGroups } from './applyMode'

export type OptionDraft = { name: string; rows: FormRow[] }
export type GroupDraft = {
	name: string
	min: string
	max: string
	options: OptionDraft[]
}
export type ActionDraft = {
	always: FormRow[]
	groups: GroupDraft[]
	skipMissing: boolean
	flatMode?: ApplyMode
}
export const actionDraft = ({
	entries = [],
	applyMode = 'all',
	allowActionSkips = false,
	skipMissingRemovals = false,
}: Partial<ActionList> = {}): ActionDraft => {
	const flat = !hasGroups(entries)
	const list = groupActions(entries, applyMode, allowActionSkips)
	return {
		always: actionsToForm(list.always),
		skipMissing: skipMissingRemovals,
		flatMode: flat ? applyMode : undefined,
		groups: list.groups.map((g) => ({
			name: g.name,
			min: String(g.min),
			max: String(g.max),
			options: g.options.map((o) => ({
				name: o.name,
				rows: actionsToForm(o.rows),
			})),
		})),
	}
}
export const draftOf = (values: FormValues, key: string) =>
	values[key] as ActionDraft
export function actionRow(action: 'add' | 'remove' = 'add'): FormRow {
	return { kind: 'item', targetId: '', action, amount: '1', target: 'self' }
}

export function actionProblems(draft: ActionDraft): FormProblem[] {
	const found = rowProblems(draft.always, 'action')
	for (const [group, g] of draft.groups.entries()) {
		if (!/^\d+$/.test(g.min))
			found.push({
				group,
				bound: 'min',
				text: 'Минимум должен быть целым числом от нуля',
			})
		else if (!/^\d+$/.test(g.max) || +g.max < 1)
			found.push({
				group,
				bound: 'max',
				text: 'Максимум должен быть целым числом от одного',
			})
		else if (+g.min > +g.max)
			found.push({
				group,
				bound: 'min',
				text: 'Минимум не может быть больше максимума',
			})
		else if (!g.options.length)
			found.push({ group, missing: true, text: 'Добавь хотя бы один вариант' })
		else if (+g.max > g.options.length)
			found.push({
				group,
				bound: 'max',
				text: 'Максимум превышает число вариантов',
			})
		for (const [option, o] of g.options.entries()) {
			if (!o.rows.length)
				found.push({ group, option, text: 'Добавь действие в вариант' })
			for (const problem of rowProblems(o.rows, 'action'))
				found.push({ ...problem, group, option })
		}
	}
	return found
}

export function actionsField(
	key: string,
	defaultAction: 'add' | 'remove' = 'add',
): FormField {
	return {
		key,
		label: '',
		type: 'actions',
		defaultAction,
	}
}

export function actionInput({
	always,
	groups,
	skipMissing,
	flatMode,
}: ActionDraft): Omit<ActionList, 'isManualChange'> {
	const entries: ResourceActionRow[] = parsedRows(parseActions(always))
	if (!groups.length)
		return {
			entries,
			applyMode: 'all',
			allowActionSkips: false,
			skipMissingRemovals: skipMissing,
		}
	const first = groups[0]
	if (
		flatMode &&
		flatMode !== 'all' &&
		!always.length &&
		groups.length === 1 &&
		!first.name.trim() &&
		first.options.every((o) => o.rows.length === 1 && !o.name.trim()) &&
		+first.min <= 1 &&
		(+first.max === 1 || +first.max === first.options.length)
	) {
		return {
			entries: parsedRows(parseActions(first.options.flatMap((o) => o.rows))),
			applyMode:
				+first.max === 1 && (flatMode === 'one' || first.options.length > 1)
					? 'one'
					: 'any',
			allowActionSkips: +first.min === 0,
			skipMissingRemovals: skipMissing,
		}
	}
	for (const [i, g] of groups.entries()) {
		for (const [k, o] of g.options.entries()) {
			const choice = {
				group: i + 1,
				groupName: g.name.trim(),
				option: k + 1,
				optionName: o.name.trim(),
				min: +g.min,
				max: +g.max,
			}
			for (const row of parsedRows(parseActions(o.rows)))
				entries.push({ ...row, choice })
		}
	}
	return {
		entries,
		applyMode: 'any',
		allowActionSkips: false,
		skipMissingRemovals: skipMissing,
	}
}

export const formActions = (values: FormValues, key: string) =>
	actionInput(draftOf(values, key))
