import { isTransfer } from './actionKind'
import type {
	ChangeRow,
	EffectTrigger,
	GameEndState,
	HistoryEventKind,
	ResourceActionRow,
	PerkTrigger,
	PointModifierRow,
	SpinCostRow,
} from '../api-facade/contracts'
import type {
	FormProblem,
	FormRow,
	TriggerFormRow,
} from '../components/formDialog'
import { triggerFilterOf } from './eventTrigger'

export type Parsed<T> = { value: T[] } | { problem: FormProblem }

/** what is wrong with the rows, for the `check` of a `rows` field */
export const problemOf = <T>(parsed: Parsed<T>) =>
	'problem' in parsed ? parsed.problem : undefined

/** the parsed rows; a form saves only once its rows parse, so a problem gives none */
export const parsedRows = <T>(parsed: Parsed<T>) =>
	'value' in parsed ? parsed.value : []

export const changeRowsToForm = (
	rows: ChangeRow[] | SpinCostRow[],
): FormRow[] =>
	rows.map(({ kind, targetId, amount }) => ({
		action: amount < 0 ? 'remove' : 'add',
		kind,
		targetId: String(targetId),
		amount: String(Math.abs(amount)),
		target: 'self',
	}))

export const actionsToForm = (rows: ResourceActionRow[]): FormRow[] =>
	rows.map(
		({ action, resourceType, resourceId, selection, amount, target }) => ({
			action,
			kind: resourceType,
			targetId: selection === 'pick' ? 'pick' : String(resourceId ?? ''),
			amount: String(amount),
			target: target ?? 'self',
		}),
	)

export const modifiersToForm = (rows: PointModifierRow[]) =>
	changeRowsToForm(
		rows.map(({ pointTypeId, amount }) => ({
			kind: 'points',
			targetId: pointTypeId,
			amount,
		})),
	)

type Variant = 'action' | 'cost' | 'modifier' | 'reward'

export const fixedAmount = (row: FormRow, variant: string) =>
	row.kind === 'perk' ||
	(row.kind === 'effect' && (row.targetId === 'pick' || variant === 'cost'))

function amountError(row: FormRow, variant: Variant) {
	const input = row.amount.trim()
	const n = Number(input)
	const max =
		variant !== 'action' && row.action === 'remove' ? 2147483648 : 2147483647
	const min =
		variant === 'reward' &&
		(row.kind === 'points' || row.kind === 'shared-points')
			? 0
			: 1
	if (!/^\d+$/.test(input) || n > max || n < min)
		return `должно быть целым числом от ${min} до ${max}`
	if (fixedAmount(row, variant) && n !== 1) return 'должно быть равно 1'
}

function parseRow(
	row: FormRow,
	variant: Variant,
	index?: number,
): ResourceActionRow | FormProblem {
	const pick = row.targetId === 'pick'
	const id = Number(row.targetId)
	if (!row.kind || (!pick && (!Number.isInteger(id) || id <= 0)))
		return {
			text:
				index != null
					? `Ресурс в строке ${index + 1} должен быть выбран`
					: variant === 'modifier'
						? 'Выбери очки'
						: row.kind
							? 'Выбери ресурс'
							: 'Выбери тип ресурса',
			cell: 'target',
			missing: index == null,
		}
	const problem = amountError(row, variant)
	if (problem)
		return {
			text:
				index == null
					? `Количество ${problem}`
					: `Количество в строке ${index + 1} ${problem}`,
			cell: 'amount',
		}
	return {
		action: row.action,
		resourceType: row.kind === 'shared-points' ? 'points' : row.kind,
		selection: pick ? 'pick' : 'catalog',
		...(!pick && { resourceId: id }),
		...(!isTransfer(row) && { target: row.target }),
		amount: Number(row.amount),
	}
}

export function rowProblems(
	rows: FormRow[],
	variant: 'action' | 'modifier',
): FormProblem[] {
	return rows.flatMap((r, row) => {
		const result = parseRow(r, variant)
		return 'action' in result ? [] : [{ ...result, row }]
	})
}

export function modifierEntry(row: FormRow) {
	const result = parseRow(row, 'modifier')
	return 'action' in result ? result : undefined
}

const parseRows = <T>(
	rows: FormRow[],
	variant: Variant,
	build: (row: ResourceActionRow) => T,
): Parsed<T> => {
	const value: T[] = []
	for (const [i, row] of rows.entries()) {
		const result = parseRow(row, variant, i)
		if (!('action' in result)) return { problem: { ...result, row: i } }
		value.push(build(result))
	}
	return { value }
}

function toChange(row: ResourceActionRow): ChangeRow {
	return {
		kind: row.resourceType,
		targetId: row.resourceId!,
		amount: row.action === 'remove' && row.amount ? -row.amount : row.amount,
	}
}

export const parseRewardRows = (rows: FormRow[]) =>
	parseRows(rows, 'reward', toChange)
export const parseCostRows = (rows: FormRow[]) =>
	parseRows(rows, 'cost', toChange)
export const parseActions = (rows: FormRow[]) =>
	parseRows(rows, 'action', (row) => row)
export const parseModifiers = (rows: FormRow[]) =>
	parseRows(rows, 'modifier', (row) => ({
		pointTypeId: row.resourceId!,
		amount: toChange(row).amount,
	}))

/** the narrowing of a trigger as the string the filter cell of a row holds; empty = any */
export const triggerFilterValue = (trigger: {
	pointTypeId?: number
	gameEndState?: GameEndState
	exchangeId?: number
	itemId?: number
}) =>
	trigger.pointTypeId !== undefined
		? String(trigger.pointTypeId)
		: trigger.exchangeId !== undefined
			? String(trigger.exchangeId)
			: trigger.itemId !== undefined
				? String(trigger.itemId)
				: (trigger.gameEndState ?? '')

export const triggerFilterFromForm = (
	eventKind: HistoryEventKind,
	filter: string,
	includeItem = true,
) => {
	const narrows = triggerFilterOf(eventKind, includeItem)

	return {
		...(filter && narrows === 'point-type' && { pointTypeId: Number(filter) }),
		...(filter &&
			narrows === 'end-state' && { gameEndState: filter as GameEndState }),
		...(filter && narrows === 'exchange' && { exchangeId: Number(filter) }),
		...(filter && narrows === 'item' && { itemId: Number(filter) }),
	}
}

/** the triggers of a saved ability as the rows of a `triggers` field */
export const triggersToForm = (triggers: PerkTrigger[]): TriggerFormRow[] =>
	triggers.map(({ action, eventKind, ...rest }) => ({
		action,
		eventKind,
		filter: triggerFilterValue(rest),
	}))

export const parseTriggers = (rows: TriggerFormRow[]): PerkTrigger[] =>
	rows.map(({ action, eventKind, filter }) => ({
		action,
		eventKind,
		...triggerFilterFromForm(eventKind, filter),
	}))

/** the triggers of an effect end condition as the rows of a `triggers` field */
export const effectTriggersToForm = (
	triggers: EffectTrigger[],
): TriggerFormRow[] =>
	triggers.map(({ eventKind, ...rest }) => ({
		action: 'add_charge',
		eventKind,
		filter: triggerFilterValue(rest),
	}))

export const parseEffectTriggers = (rows: TriggerFormRow[]): EffectTrigger[] =>
	rows.map(({ eventKind, filter }) => ({
		eventKind,
		...triggerFilterFromForm(eventKind, filter, false),
	}))
