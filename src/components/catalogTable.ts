import { recipientLabel } from '../utils/formatResource'
import { subjectKind, triggerSubject } from '../utils/eventTrigger'
import type { CardSource } from '../composables/useResourceCard'
import { entryChange, namedChange, type Change } from '../utils/formatResource'
import type {
	CatalogEntry,
	Effect,
	GameTrigger,
	CatalogKind,
	ResourceActionRow,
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
	view === 'wheel' ? 'wheel' : resourceInterface[view].icon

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

export function entryRecipient(row: ResourceActionRow) {
	const chosen = row.action === 'give' || row.target === 'chosen'
	return chosen ? recipientLabel(row) : 'Владелец'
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

export const actionTags = (entries?: ResourceActionRow[]) =>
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

export function triggerResource(trigger: GameTrigger): CardSource | undefined {
	const kind = subjectKind(trigger.eventKind)
	const id = triggerSubject(trigger)
	if (kind === 'wheel' && (id != null || trigger.wheelGroupId != null))
		return {
			kind: 'wheel-ref',
			category: 'changes',
			groupId: trigger.wheelGroupId,
			id,
		}
	if (id == null) return
	if (kind === 'point') return { kind: 'points', id }
	if (kind === 'item' || kind === 'perk' || kind === 'effect')
		return { kind, id }
}

export function heldEffectEntry(effect: Effect): CatalogEntry {
	return { ...effect, id: effect.effectId, deleted: false }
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
