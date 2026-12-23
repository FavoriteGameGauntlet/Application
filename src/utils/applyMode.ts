import type { ApplyMode, ResourceActionRow } from '../api-facade/contracts'
import { quantity } from './quantity'

export type ActionOption = { name: string; rows: ResourceActionRow[] }
export type ChoiceGroup = {
	name: string
	min: number
	max: number
	options: ActionOption[]
}
export type ActionGroups = {
	always: ResourceActionRow[]
	groups: ChoiceGroup[]
}
export type Picks = Record<number, string[]>

export const choiceRule = ({ min, max }: Pick<ChoiceGroup, 'min' | 'max'>) => {
	if (!max || min > max) return 'Проверь границы'
	if (!min)
		return max === 1 ? 'Можно пропустить' : `До ${max}, можно пропустить`
	if (min === max)
		return min === 1
			? 'Выбери один вариант'
			: 'Выбери ровно ' + quantity(min, 'вариант')
	return `Выбери от ${min} до ${max}`
}

export const groupTitle = (groups: { name: string }[], index: number) =>
	groups[index].name.trim() ||
	(groups.length > 1 ? 'Группа ' + (index + 1) : '')

export const hasGroups = (entries?: ResourceActionRow[]) =>
	!!entries?.some((e) => e.choice)

export function groupActions(
	entries: ResourceActionRow[],
	mode: ApplyMode = 'all',
	optional = false,
): ActionGroups {
	if (!hasGroups(entries)) {
		if (mode === 'all') return { always: entries, groups: [] }
		return {
			always: [],
			groups: [
				{
					name: '',
					min: optional ? 0 : 1,
					max: mode === 'one' ? 1 : entries.length,
					options: entries.map((row) => ({ name: '', rows: [row] })),
				},
			],
		}
	}
	const result: ActionGroups = { always: [], groups: [] }
	for (const row of entries) {
		const c = row.choice
		if (!c) {
			result.always.push(row)
			continue
		}
		const group = (result.groups[c.group - 1] ??= {
			name: c.groupName.trim(),
			min: c.min,
			max: c.max,
			options: [],
		})
		const option = (group.options[c.option - 1] ??= {
			name: c.optionName,
			rows: [],
		})
		option.rows.push(row)
	}
	return result
}

// One control selects a whole option. The API takes every selected action ID in catalogue order.
export function resolveActions(list: ActionGroups, picks: Picks) {
	const selected = [...list.always]
	const ids: number[] = []
	let problem = ''
	for (const [i, group] of list.groups.entries()) {
		const options = group.options.filter((_, k) =>
			picks[i]?.includes(String(k)),
		)
		if (
			!problem &&
			(options.length < group.min || options.length > group.max)
		) {
			if (group.name) problem = 'Выбор в группе «' + group.name + '»'
			else if (list.groups.length > 1)
				problem = 'Сделай выбор в группе ' + (i + 1)
			else if (options.length > group.max) problem = choiceRule(group)
			else
				problem =
					'Осталось выбрать ' + quantity(group.min - options.length, 'вариант')
		}
		for (const option of options) {
			for (const row of option.rows) {
				selected.push(row)
				if (row.entryId != null) ids.push(row.entryId)
				else problem = 'Обнови список действий'
			}
		}
	}
	return { selected, ids, problem }
}
