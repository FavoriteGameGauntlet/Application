import {
	isHeldAction,
	isTransfer,
	pickedKind,
	resourceKind,
} from './actionKind'
import type {
	ChangeRow,
	EffectTrigger,
	GameEndState,
	HistoryEventKind,
	ItemEntryRow,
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

const formRow = (row: Partial<FormRow> & Pick<FormRow, 'kind'>): FormRow => ({
	targetId: '',
	amount: '1',
	who: 'self',
	...row,
})

export const changeRowsToForm = (
	rows: ChangeRow[] | SpinCostRow[],
): FormRow[] =>
	rows.map(({ kind, targetId, amount }) =>
		formRow({ kind, targetId: String(targetId), amount: String(amount) }),
	)

export const itemEntriesToForm = (rows: ItemEntryRow[]): FormRow[] =>
	rows.map(({ kind, targetId, amount, who }) =>
		formRow({
			kind,
			targetId: targetId === undefined ? '' : String(targetId),
			amount: String(amount),
			who,
		}),
	)

export const modifiersToForm = (rows: PointModifierRow[]): FormRow[] =>
	rows.map(({ pointTypeId, amount }) =>
		formRow({
			kind: 'points',
			targetId: String(pointTypeId),
			amount: String(amount),
		}),
	)

const isHeldOnce = (kind: string) =>
	kind === 'perk' ||
	kind === 'effect' ||
	(isHeldAction(kind) && pickedKind(kind) !== 'user-item')

const readAmount = (row: FormRow, signed: boolean) => {
	const amount = Number(row.amount.trim().replace('−', '-'))

	if (!Number.isInteger(amount) || amount === 0) return undefined
	if (!signed && amount < 0) return undefined
	// These actions affect one holding at a time.
	if (isHeldOnce(row.kind) && Math.abs(amount) !== 1) return undefined

	return amount
}

const amountRule = (row: FormRow, signed: boolean) =>
	isHeldOnce(row.kind)
		? 'должно быть равно 1'
		: signed
			? 'должно быть целым и не нулём'
			: 'должно быть целым и больше нуля'

const readTarget = (row: FormRow) => {
	const id = Number(row.targetId)

	return Number.isInteger(id) && id > 0 ? id : undefined
}

const parseRows = <T>(
	rows: FormRow[],
	signed: boolean,
	build: (row: FormRow, targetId: number | undefined, amount: number) => T,
	needsTarget: (row: FormRow) => boolean = () => true,
	amountOf: (row: FormRow, signed: boolean) => number | string = (
		row,
		signed,
	) => readAmount(row, signed) ?? amountRule(row, signed),
): Parsed<T> => {
	const value: T[] = []

	for (const [i, row] of rows.entries()) {
		const targetId = readTarget(row)
		const line = i + 1

		if (needsTarget(row) && targetId === undefined) {
			return {
				problem: {
					text: `Ресурс в строке ${line} должен быть выбран`,
					row: i,
					cell: 'target',
				},
			}
		}

		// a transfer moves copies, so its amount is a plain count
		const rowSigned = signed && !isTransfer(row)
		const amount = amountOf(row, rowSigned)

		if (typeof amount === 'string')
			return {
				problem: {
					text: `Количество в строке ${line} ${amount}`,
					row: i,
					cell: 'amount',
				},
			}

		value.push(build(row, targetId, amount))
	}

	return { value }
}

const toChange = (
	row: FormRow,
	targetId: number | undefined,
	amount: number,
): ChangeRow => ({
	kind: row.kind === 'shared-points' ? 'points' : resourceKind(row.kind),
	targetId: targetId ?? 0,
	amount,
})

const rewardAmountOf = ({ kind, amount: input }: FormRow) => {
	const text = input.trim().replace('−', '-')
	const amount = Number(text)
	if (!/^-?\d+$/.test(text) || amount < -2147483648 || amount > 2147483647)
		return 'должно быть целым числом от −2 147 483 648 до 2 147 483 647'
	if (kind === 'perk' && Math.abs(amount) !== 1)
		return 'должно быть равно 1 для перка'
	if (kind !== 'points' && amount === 0) return 'должно быть больше нуля'
	return amount === 0 ? 0 : amount
}

export const parseRewardRows = (rows: FormRow[]): Parsed<ChangeRow> =>
	parseRows(rows, true, toChange, undefined, rewardAmountOf)

export const parseCostRows = (rows: FormRow[]): Parsed<SpinCostRow> =>
	parseRows(rows, false, toChange)

export const parseItemEntries = (rows: FormRow[]): Parsed<ItemEntryRow> =>
	parseRows(
		rows,
		true,
		(row, targetId, amount): ItemEntryRow =>
			isHeldAction(row.kind)
				? { kind: row.kind, amount, who: row.who }
				: {
						kind: row.kind === 'shared-points' ? 'points' : row.kind,
						targetId: targetId ?? 0,
						amount,
						who: row.who,
					},
		(row) => !isHeldAction(row.kind),
		(row, signed) => {
			const n = readAmount(row, signed)
			if (n === undefined) return amountRule(row, signed)
			return n < -2147483648 || n > 2147483647
				? 'должно быть от −2147483648 до 2147483647'
				: n
		},
	)

export const parseModifiers = (rows: FormRow[]): Parsed<PointModifierRow> =>
	parseRows(rows, true, (_, targetId, amount) => ({
		pointTypeId: targetId ?? 0,
		amount,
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
