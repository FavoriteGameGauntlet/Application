import { compareText } from '../../../utils/alphabetical'
import {
	type Change,
	entryChange,
	changeText,
} from '../../../utils/formatResource'
import { type CardSource } from '../../../composables/useResourceCard'
import type {
	CatalogEntry,
	Effect,
	PendingEffectEndChange,
	Perk,
	ResourceKind,
	UserItem,
	UserResources,
} from '../../../api-facade/contracts'
import {
	heldEffectEntry,
	actionTags,
	catalogTags,
	entryRecipient,
} from '../../../components/catalogTable'
import {
	compareTableBounds,
	type TableSortDirection,
} from '../../../composables/useTableSort'
import { journalSourceParts } from '../../../utils/journalSource'
import { minimumEventCount } from '../../../utils/effectCondition'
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
			modifiers: Change[]
			abilityChanges: Change[]
	  }
	| { kind: 'effects'; effect: Effect; login: string; modifiers: Change[] }
	| {
			kind: 'pending'
			change: PendingEffectEndChange
			lines: (Change & { recipient: string })[]
	  }
)

export function resourceRows(
	view: InventoryView,
	resources: UserResources | undefined,
	pending: PendingEffectEndChange[],
	entries: CatalogEntry[],
): ResourceRow[] {
	switch (view) {
		case 'items':
			return groupItems(resources?.items ?? []).map((group) => {
				const item = group.copies[0]
				const entry: CatalogEntry = {
					...item,
					id: group.itemId,
					deleted: false,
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
				const abilityChanges = actionTags(ability?.entries)
				if (ability?.isManualChange)
					abilityChanges.push({ text: 'Ручное изменение' })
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
			if (!resources) return []
			return resources.effects.map((effect) => {
				const entry = heldEffectEntry(effect)
				return {
					kind: 'effects',
					login: resources.user.login,
					id: effect.id,
					name: effect.name,
					description: effect.description,
					entry,
					effect,
					modifiers: catalogTags('effects', entry),
				}
			})
		case 'pending': {
			const catalog = new Map(entries.map((entry) => [entry.id, entry]))
			return pending.map((change) => {
				const entry = catalog.get(change.effectId)
				const lines = change.entries.map((e) => ({
					...entryChange(e),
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
							allowActionSkips: change.allowActionSkips,
							skipMissingRemovals: change.skipMissingRemovals,
							isManualChange: change.isManualChange,
						},
					},
				}
			})
		}
	}
}

export function rowCard(row: ResourceRow): CardSource | undefined {
	switch (row.kind) {
		case 'pending':
			return row.entry && { kind: 'catalog', view: 'effects', entry: row.entry }
		case 'items':
			return { kind: 'item', id: row.id }
		case 'perks':
			return { kind: 'perk', id: row.id }
		case 'effects':
			return { kind: 'held-effect', login: row.login, copyId: row.id }
	}
}
export type Column<Row = ResourceRow> = {
	label: string
	direction: TableSortDirection
	value: (row: Row) => string | number | null
}
const name: Column = {
	label: 'Название',
	direction: 'ascending',
	value: (r) => r.name,
}
const uses: Column = {
	label: 'Осталось применений',
	direction: 'descending',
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
			? r.modifiers.map(changeText).join(' ')
			: null,
}
export const columns: Record<InventoryView, Column[]> = {
	items: [
		name,
		{
			label: 'Количество',
			direction: 'ascending',
			value: (r) => (r.kind === 'items' ? r.copies.length : null),
		},
		uses,
	],
	perks: [
		name,
		{
			label: 'Тип перка',
			direction: 'ascending',
			value: (r) => (r.kind === 'perks' ? r.perk.kind : null),
		},
		modifiers,
		{
			label: 'Способность',
			direction: 'ascending',
			value: (r) =>
				r.kind === 'perks' ? r.abilityChanges.map(changeText).join(' ') : null,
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
			label: 'Наименьший порог событий',
			direction: 'ascending',
			value: (r) => minimumEventCount(r.entry?.endPlan),
		},
		{
			label: 'Таймер',
			direction: 'ascending',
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
				r.kind === 'pending' ? r.lines.map(changeText).join(' ') : null,
		},
		{
			label: 'Завершён',
			direction: 'descending',
			value: (r) =>
				r.kind === 'pending'
					? Temporal.Instant.from(r.change.completedDate).epochMilliseconds
					: null,
		},
	],
}

export function sortedRows<Row>(
	rows: Row[],
	column: Column<Row>,
	direction: TableSortDirection,
) {
	const sign = direction === 'ascending' ? 1 : -1
	return rows
		.map((row) => ({ row, value: column.value(row) }))
		.sort(({ value: a }, { value: b }) => {
			if (typeof a === 'string' && typeof b === 'string')
				return sign * compareText(a, b)
			return compareTableBounds(
				typeof a === 'number' ? a : null,
				typeof b === 'number' ? b : null,
				sign,
			)
		})
		.map(({ row }) => row)
}
