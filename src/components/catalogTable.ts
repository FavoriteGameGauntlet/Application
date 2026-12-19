import { isTransfer } from '../utils/actionKind'
import type { CardSource } from '../composables/useResourceCard'
import {
	entryChange,
	normalizeChangeSearch,
	namedChange,
	changeText,
	type Change,
} from '../utils/formatResource'
import type {
	CatalogEntry,
	CatalogKind,
	ItemEntryRow,
	ResourceKind,
	WheelCatalogGroup,
	WheelCatalogEntry,
} from '../api-facade/contracts'
import { catalogInterface, resourceInterface } from '../interface/application'

/** the tabs of the catalogue: the point types are split into own and shared ones */
export type CatalogView = 'points' | 'shared' | ResourceKind

export type CatalogCardView = CatalogView | 'wheel'
export type CatalogCardEntry = CatalogEntry & { group?: WheelCatalogGroup }
export type WheelEntry = CatalogEntry & { group: WheelCatalogGroup }

export const catalogIcon = (view: CatalogCardView) =>
	view === 'wheel' ? 'refresh-cw' : resourceInterface[view].icon

export const entryKey = (entry: CatalogCardEntry) =>
	entry.group ? entry.group.id + '-' + entry.id : String(entry.id)

export const pointVisibility = {
	all: 'Все игроки',
	admins: 'Только админы',
	none: 'Никто',
}
export const pointVisibilityBadge = (entry: CatalogEntry) => {
	if (entry.visibility === 'none') return 'Скрыто от всех'
	if (entry.visibility === 'admins') return pointVisibility.admins
}

export const catalogViews: { value: CatalogView; label: string }[] = [
	{ value: 'points', label: catalogInterface.points.label },
	{ value: 'shared', label: catalogInterface.shared.label },
	{ value: 'items', label: catalogInterface.items.label },
	{ value: 'perks', label: catalogInterface.perks.label },
	{ value: 'effects', label: catalogInterface.effects.label },
]

// A transfer names the giver. Other changes name the player they affect.
export function entryRecipient(row: ItemEntryRow) {
	const chosen = isTransfer(row) ? row.who === 'self' : row.who === 'chosen'
	return chosen ? 'Выбранный игрок' : 'Владелец'
}

export function catalogKindLabel(
	view: CatalogCardView,
	entry: CatalogCardEntry,
) {
	switch (view) {
		case 'wheel':
			return entry.group?.kind === 'games' ? 'Игра' : 'Пункт колеса'
		case 'points':
			return 'Очки'
		case 'shared':
			return 'Общие очки'
		case 'items':
			return 'Предмет'
		case 'perks':
			return entry.perkKind === 'active' ? 'Активный перк' : 'Пассивный перк'
		case 'effects':
			return 'Эффект'
	}
}

export const catalogKindOf = (view: CatalogView): CatalogKind =>
	view === 'points' || view === 'shared' ? 'point-types' : view

export const modifierTags = (
	entry: Pick<CatalogEntry, 'modifiers'>,
): Change[] =>
	(entry.modifiers ?? []).map(({ label, amount, pointTypeId }) =>
		namedChange('points', pointTypeId, amount, label),
	)

export const actionTags = (entries?: ItemEntryRow[]) =>
	(entries ?? []).map((row) => entryChange(row))

export const catalogChanges = (entry: CatalogEntry) => [
	...modifierTags(entry),
	...actionTags(entry.entries),
	...actionTags(entry.ability?.entries),
	...actionTags(entry.endChange?.entries),
]

/** what the entry changes; the point types show the forms of their unit instead */
export const catalogTags = (
	view: CatalogView,
	entry: CatalogEntry,
): Change[] => {
	switch (view) {
		case 'points':
		case 'shared':
			return entry.unitForms
				? [
						`1: ${entry.unitForms.one}`,
						`2-4: ${entry.unitForms.several}`,
						`5+: ${entry.unitForms.many}`,
					].map((text) => ({ text }))
				: []
		case 'items':
			return actionTags(entry.entries)
		case 'perks':
		case 'effects':
			return modifierTags(entry)
	}
}

/** the entries that match the search text by the name, the description or the changes */
export const filterCatalogEntries = (
	entries: CatalogEntry[],
	query: string,
) => {
	const q = normalizeChangeSearch(query)

	return entries.filter(
		(entry) =>
			!q ||
			[
				entry.name,
				entry.description,
				...catalogChanges(entry).map(changeText),
			].some((s) => normalizeChangeSearch(s).includes(q)),
	)
}

export function triggerResource({
	pointTypeId,
	itemId,
}: {
	pointTypeId?: number
	itemId?: number
}): CardSource | undefined {
	if (pointTypeId != null) return { kind: 'points', id: pointTypeId }
	if (itemId != null) return { kind: 'item', id: itemId }
}

export function wheelEntry(
	group: WheelCatalogGroup,
	entry: WheelCatalogEntry,
): WheelEntry {
	return {
		...entry,
		group,
		description: entry.description ?? '',
		deleted: false,
	}
}
