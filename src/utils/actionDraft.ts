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
import { actionsToForm, parsedRows, parseActions, problemOf } from './formRows'
import { groupActions, hasGroups } from './applyMode'

export type OptionDraft = { name: string; rows: FormRow[] }
export type GroupDraft = {
	name: string
	min: string
	max: string
	options: OptionDraft[]
	// Keep the last editable bounds when changing tabs or switching to a single choice.
	multiple: boolean
	previousMin?: string
	previousMax?: string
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
}: Partial<ActionList> = {}): ActionDraft => {
	const flat = !hasGroups(entries)
	const list = groupActions(entries, applyMode, allowActionSkips)
	return {
		always: actionsToForm(list.always),
		skipMissing: flat && allowActionSkips,
		flatMode: flat ? applyMode : undefined,
		groups: list.groups.map((g) => ({
			name: g.name,
			min: String(g.min),
			max: String(g.max),
			multiple: g.max > 1,
			options: g.options.map((o) => ({
				name: o.name,
				rows: actionsToForm(o.rows),
			})),
		})),
	}
}
export const draftOf = (values: FormValues, key: string) =>
	values[key] as ActionDraft
function rowsProblem(rows: FormRow[]): FormProblem | undefined {
	const problem = problemOf(parseActions(rows))
	if (problem?.cell !== 'target' || problem.row == null) return problem
	const row = rows[problem.row]
	return {
		...problem,
		missing: true,
		text: row.kind ? 'Выбери ресурс' : 'Выбери тип ресурса',
	}
}
export function actionProblem(draft: ActionDraft): FormProblem | undefined {
	const required = rowsProblem(draft.always)
	if (required) return required
	for (const [i, g] of draft.groups.entries()) {
		const error = (text: string) => ({ text, group: i })
		if (!/^\d+$/.test(g.min))
			return error('Минимум должен быть целым числом от нуля')
		if (!/^\d+$/.test(g.max) || +g.max < 1)
			return error('Максимум должен быть целым числом от одного')
		if (+g.min > +g.max) return error('Минимум не может быть больше максимума')
		if (!g.options.length) return error('Добавь хотя бы один вариант')
		if (+g.max > g.options.length)
			return error('Максимум превышает число вариантов')
		for (const [k, o] of g.options.entries()) {
			const problem = !o.rows.length
				? { text: 'Добавь действие в вариант' }
				: rowsProblem(o.rows)
			if (problem) return { ...problem, group: i, option: k }
		}
	}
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
		check: (values) => actionProblem(draftOf(values, key)),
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
		return { entries, applyMode: 'all', allowActionSkips: skipMissing }
	// Preserve the missing-resource policy of existing flat lists while they still fit that format.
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
	return { entries, applyMode: 'any', allowActionSkips: false }
}

export const formActions = (values: FormValues, key: string) =>
	actionInput(draftOf(values, key))
