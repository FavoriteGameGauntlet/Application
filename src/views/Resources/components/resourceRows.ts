import type {
	CatalogEntry,
	Effect,
	EffectEndCondition,
	PendingEffectEndChange,
	Perk,
	ResourceKind,
	UserItem,
	UserResources,
} from '../../../api-facade/contracts'
import {
	catalogTags,
	entryRecipient,
	itemEntryTone,
	type CatalogTag,
} from '../../../components/catalogTable'
import {
	compareTableBounds,
	compareTableText,
	type TableSortDirection,
} from '../../../composables/useTableSort'
import { journalSourceParts } from '../../../utils/journalSource'
import { plural } from '../../../utils/plural'
import { groupItems } from '../../../utils/userItems'
import { Temporal } from '@js-temporal/polyfill'

export type InventoryView = ResourceKind | 'pending'
export type ResourceRow = {
	id: number
	name: string
	description: string
	entry?: CatalogEntry
} & (
	| { kind: 'items'; copies: UserItem[] }
	| {
			kind: 'perks'
			perk: Perk
			modifiers: CatalogTag[]
			abilityChanges: CatalogTag[]
	  }
	| { kind: 'effects'; effect: Effect; modifiers: CatalogTag[] }
	| {
			kind: 'pending'
			change: PendingEffectEndChange
			lines: (CatalogTag & { recipient: string })[]
	  }
)

export function resourceRows(
	view: InventoryView,
	resources: UserResources | undefined,
	pending: PendingEffectEndChange[],
	entries: CatalogEntry[],
): ResourceRow[] {
	const catalog = new Map(entries.map((entry) => [entry.id, entry]))
	switch (view) {
		case 'items':
			return groupItems(resources?.items ?? []).map((group) => {
				const item = group.copies[0]
				const entry: CatalogEntry = {
					...item,
					id: group.itemId,
					deleted: false,
					changes: item.entries?.map((e) => e.text ?? ''),
					usesMax: group.copies.every((copy) => copy.usesMax === item.usesMax)
						? item.usesMax
						: null,
				}
				return {
					kind: 'items',
					id: group.itemId,
					name: group.name,
					description: item.description,
					entry,
					copies: group.copies,
				}
			})
		case 'perks':
			return (resources?.perks ?? []).map((perk) => {
				const entry = { ...perk, perkKind: perk.kind, deleted: false }
				const { ability } = perk
				const abilityChanges: CatalogTag[] =
					ability?.entries.map((action, i) => ({
						text: ability.changes?.[i] ?? action.text ?? '',
						tone: itemEntryTone(action),
					})) ?? []
				if (ability?.isManualChange)
					abilityChanges.push({ text: 'Ручное изменение', tone: 'plain' })
				return {
					kind: 'perks',
					id: perk.id,
					name: perk.name,
					description: perk.description,
					entry,
					perk,
					modifiers: catalogTags('perks', entry),
					abilityChanges,
				}
			})
		case 'effects':
			return (resources?.effects ?? []).map((effect) => {
				const entry: CatalogEntry = {
					...effect,
					id: effect.effectId,
					deleted: false,
					endCondition: catalog.get(effect.effectId)?.endCondition,
				}
				return {
					kind: 'effects',
					id: effect.id,
					name: effect.name,
					description: effect.description,
					entry,
					effect,
					modifiers: catalogTags('effects', entry),
				}
			})
		case 'pending':
			return pending.map((change) => {
				const entry = catalog.get(change.effectId)
				const lines = change.entries.map((e, i) => ({
					text: change.changes?.[i] ?? e.text ?? '',
					tone: itemEntryTone(e),
					recipient: entryRecipient(e),
				}))
				// Completion freezes the changes. Later edits to the catalogue must not replace them.
				return {
					kind: 'pending',
					id: change.id,
					name: change.effectName,
					description: entry?.description ?? '',
					change,
					lines,
					entry: entry && {
						...entry,
						name: change.effectName,
						endChange: {
							entries: change.entries,
							applyMode: change.applyMode,
							isManualChange: change.isManualChange,
							changes: lines.map((line) => line.text),
						},
					},
				}
			})
	}
}

export function thresholdEventName(condition: EffectEndCondition) {
	const { eventCount, triggers } = condition
	const trigger = triggers.length === 1 ? triggers[0] : undefined
	let forms: [string, string, string] = ['событие', 'события', 'событий']
	if (trigger?.eventKind === 'exchange_used')
		forms = ['обмен', 'обмена', 'обменов']
	if (trigger?.eventKind === 'game_ended') {
		forms =
			trigger.gameEndState === 'completed'
				? ['прохождение', 'прохождения', 'прохождений']
				: ['завершение игры', 'завершения игры', 'завершений игры']
	}
	return plural(eventCount, forms)
}

type Column = {
	label: string
	direction: TableSortDirection
	right?: boolean
	value: (row: ResourceRow) => string | number | null
}
const name: Column = {
	label: 'Название',
	direction: 'ascending',
	value: (r) => r.name,
}
const uses: Column = {
	label: 'Осталось применений',
	direction: 'descending',
	right: true,
	value: (r) =>
		r.kind === 'items'
			? r.copies.reduce((sum, item) => sum + item.usesLeft, 0)
			: r.kind === 'perks'
				? (r.perk.usesLeft ?? null)
				: null,
}
const modifiers: Column = {
	label: 'Модификаторы',
	direction: 'ascending',
	value: (r) =>
		r.kind === 'perks' || r.kind === 'effects'
			? r.modifiers.map((m) => m.text).join(' ')
			: null,
}
export const columns: Record<InventoryView, Column[]> = {
	items: [
		name,
		{
			label: 'Количество',
			direction: 'ascending',
			right: true,
			value: (r) => (r.kind === 'items' ? r.copies.length : null),
		},
		uses,
	],
	perks: [
		name,
		modifiers,
		{
			label: 'Способность',
			direction: 'ascending',
			value: (r) =>
				r.kind === 'perks'
					? r.abilityChanges.map((a) => a.text).join(' ')
					: null,
		},
		uses,
	],
	effects: [
		name,
		{
			label: 'Источник',
			direction: 'ascending',
			value: (r) => {
				if (r.kind !== 'effects') return null
				if (!r.effect.source) return r.effect.sourceUnavailable ? 'Скрыт' : ''
				const { kind, name } = journalSourceParts(r.effect.source)
				return kind + ' ' + (name ?? '')
			},
		},
		modifiers,
		{
			label: 'Порог событий',
			direction: 'ascending',
			value: (r) => r.entry?.endCondition?.eventCount ?? null,
		},
		{
			label: 'Таймер',
			direction: 'ascending',
			right: true,
			value: (r) => (r.kind === 'effects' ? r.effect.remainingTime : null),
		},
	],
	pending: [
		name,
		{
			label: 'Получатель',
			direction: 'ascending',
			value: (r) =>
				r.kind === 'pending' ? r.lines.map((l) => l.recipient).join(' ') : null,
		},
		{
			label: 'Изменения',
			direction: 'ascending',
			value: (r) =>
				r.kind === 'pending' ? r.lines.map((l) => l.text).join(' ') : null,
		},
		{
			label: 'Завершён',
			direction: 'descending',
			right: true,
			value: (r) =>
				r.kind === 'pending'
					? Temporal.Instant.from(r.change.completedDate).epochMilliseconds
					: null,
		},
	],
}

export function sortedRows(
	rows: ResourceRow[],
	column: Column,
	direction: TableSortDirection,
) {
	const sign = direction === 'ascending' ? 1 : -1
	return rows
		.map((row) => ({ row, value: column.value(row) }))
		.sort(({ value: a }, { value: b }) => {
			if (typeof a === 'string' && typeof b === 'string')
				return sign * compareTableText(a, b)
			return compareTableBounds(
				typeof a === 'number' ? a : null,
				typeof b === 'number' ? b : null,
				sign,
			)
		})
		.map(({ row }) => row)
}
