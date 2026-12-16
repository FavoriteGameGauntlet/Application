import type {
	CatalogEntry,
	CatalogKind,
	ItemEntryRow,
	ResourceKind,
} from '../api-facade/contracts'
import { applyModeFacts } from '../utils/applyMode'
import { formatBounds, formatSpan } from '../utils/format'
import { itemConditionLabels } from '../utils/itemCondition'
import { catalogInterface } from '../interface/application'

/** the tabs of the catalogue: the point types are split into own and shared ones */
export type CatalogView = 'points' | 'shared' | ResourceKind

export type CatalogTone = 'plus' | 'minus' | 'plain'

/** a change of the entry in its row: green adds, red takes */
export type CatalogTag = { text: string; tone: CatalogTone }

export const pointVisibilityBadge = (entry: CatalogEntry) => {
	if (entry.visibility === 'none') return 'Скрыто от всех'
	if (entry.visibility === 'admins') return 'Только админы'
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

export function catalogKindLabel(view: CatalogView, entry: CatalogEntry) {
	switch (view) {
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

const pointsHeads = ['Название', 'Единицы в журнале', 'Параметры']

/** the column titles of the admin table, the name first */
export const catalogHeads: Record<CatalogView, string[]> = {
	points: pointsHeads,
	shared: pointsHeads,
	items: ['Название', 'При использовании', 'Параметры'],
	perks: ['Название', 'Пока перк у игрока', 'Способность'],
	effects: ['Название', 'Пока действует', 'Срок'],
}

/** the title of the holders column; perks and effects have no count */
export const catalogHolders: Partial<Record<CatalogView, string>> = {
	points: 'Всего у игроков',
	shared: 'Всего у игроков',
	items: 'У игроков',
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

/** the properties of the entry as short facts */
export const catalogFacts = (view: CatalogView, entry: CatalogEntry) => {
	switch (view) {
		case 'points':
		case 'shared': {
			const minimum = entry.minimum ?? null
			const maximum = entry.maximum ?? null
			const badge = pointVisibilityBadge(entry)
			const hasBounds = minimum !== null || maximum !== null

			return [
				// «Граница: без границ» would repeat itself
				`Граница: ${hasBounds ? formatBounds(minimum, maximum) : 'нет'}`,
				`Старт: ${entry.startValue ?? 0}`,
				...(badge ? [badge.toLowerCase()] : []),
			]
		}
		case 'items':
			return [
				`Использований: ${entry.usesMax ?? 1}`,
				`Применение: ${applyModeFacts[entry.applyMode ?? 'all'] ?? 'всё сразу'}`,
				...(entry.conditions ?? []).map(
					(c) => `Условие: ${itemConditionLabels[c].label.toLowerCase()}`,
				),
			]
		case 'perks': {
			const { ability } = entry

			if (!ability) return ['Пассивный']

			return [
				'Активный',
				...(ability.uses ? [`максимум ${ability.uses.max}`] : ['без лимита']),
				...(ability.chargesMax > 0 ? [`заряды ${ability.chargesMax}`] : []),
				...(ability.renewalPeriod
					? [`восстановление ${formatSpan(ability.renewalPeriod)}`]
					: []),
			]
		}
		case 'effects':
			return [entry.duration ? formatSpan(entry.duration) : 'Пока не снимут']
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

/** the lines under the name in the catalogue list, a fact each, and the badge on the right of them */
export const catalogSummary = (
	view: CatalogView,
	entry: CatalogEntry,
): { summary: string[]; badge?: string } => {
	const changes = entry.changes ?? []

	switch (view) {
		case 'points':
		case 'shared':
			return {
				summary: [
					formatBounds(entry.minimum ?? null, entry.maximum ?? null),
					`старт ${entry.startValue ?? 0}`,
				],
				badge: entry.visibility === 'admins' ? 'админы' : undefined,
			}
		case 'items':
			return { summary: changes, badge: `×${entry.usesMax ?? 1}` }
		case 'perks':
			return {
				summary: changes,
				badge: entry.perkKind === 'active' ? 'активный' : 'пассивный',
			}
		case 'effects':
			return {
				summary: changes,
				badge: entry.duration ? formatSpan(entry.duration) : 'без срока',
			}
	}
}
