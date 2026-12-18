import type {
	CatalogEntry,
	CatalogKind,
	ItemEntryRow,
	ResourceKind,
	WheelCatalogGroup,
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

export type CatalogTone = 'plus' | 'minus' | 'plain'

/** a change of the entry in its row: green adds, red takes */
export type CatalogTag = { text: string; tone: CatalogTone }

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

export const changeTone = (amount: number): CatalogTone =>
	amount > 0 ? 'plus' : amount < 0 ? 'minus' : 'plain'

/** an action on a picked copy is not a plain gain or loss, so it has no colour */
export const itemEntryTone = (row: ItemEntryRow): CatalogTone =>
	row.kind === 'user-item' || row.kind === 'user-item-transfer'
		? 'plain'
		: changeTone(row.amount)

// A transfer names the giver. Other changes name the player they affect.
export function entryRecipient(row: ItemEntryRow) {
	const chosen =
		row.kind === 'user-item-transfer'
			? row.who === 'self'
			: row.who === 'chosen'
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

/** `changes` holds the texts of the modifiers first, a perk then adds those of its ability */
export const modifierTags = (
	entry: Pick<CatalogEntry, 'changes' | 'modifiers'>,
	count = entry.modifiers?.length ?? 0,
): CatalogTag[] =>
	(entry.changes ?? []).slice(0, count).map((text, i) => ({
		text,
		tone: changeTone(entry.modifiers?.[i]?.amount ?? 0),
	}))

/** what the entry changes; the point types show the forms of their unit instead */
export const catalogTags = (
	view: CatalogView,
	entry: CatalogEntry,
): CatalogTag[] => {
	switch (view) {
		case 'points':
		case 'shared':
			return entry.unitForms
				? [
						`1: ${entry.unitForms.one}`,
						`2-4: ${entry.unitForms.several}`,
						`5+: ${entry.unitForms.many}`,
					].map((text) => ({ text, tone: 'plain' }))
				: []
		case 'items':
			return (entry.entries ?? []).map((row, i) => ({
				text: entry.changes?.[i] ?? '',
				tone: itemEntryTone(row),
			}))
		case 'perks':
			return modifierTags(entry)
		case 'effects':
			return modifierTags(entry, entry.changes?.length ?? 0)
	}
}

/** the entries that match the search text by the name, the description or the changes */
export const filterCatalogEntries = (
	entries: CatalogEntry[],
	query: string,
) => {
	const q = query.trim().toLowerCase()

	return entries.filter(
		(entry) =>
			!q ||
			[entry.name, entry.description, ...(entry.changes ?? [])].some((s) =>
				s.toLowerCase().includes(q),
			),
	)
}
