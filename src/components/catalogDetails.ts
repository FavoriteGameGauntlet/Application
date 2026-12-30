import { useConditionsStore } from '../stores/conditionsStore'
import { useResourcesStore } from '../stores/resourcesStore'
import {
	choiceRule,
	groupActions,
	hasGroups,
	type ActionGroups,
} from '../utils/applyMode'
import { isPickedResource, isTransfer, resourceNoun } from '../utils/actionKind'
import type { CardSource } from '../composables/useResourceCard'
import type {
	ResourceKind,
	EffectEndPlan,
	CatalogEntry,
	ResourceActionRow,
	PerkAbility,
	PointType,
	WheelCatalogGroup,
} from '../api-facade/contracts'
import type { useTriggerNames } from '../composables/useTriggerNames'
import { formatSpanExact } from '../utils/format'

import { triggerIcon } from '../utils/eventTrigger'
import { triggerEventText } from '../utils/perkTrigger'
import {
	costChange,
	recipientLabel,
	entryChange,
	labelledChange,
} from '../utils/formatResource'
import { quantity } from '../utils/quantity'
import {
	type CatalogCardView,
	triggerResource,
	modifierTags,
} from './catalogTable'

export function recipientOf(row: ResourceActionRow) {
	if (
		row.resourceType === 'points' &&
		useResourcesStore().sharedTypes.some((type) => type.id === row.resourceId)
	)
		return 'Вся партия'
	const r = row.recipients
	if (r)
		return (
			useConditionsStore().byId.get(r.conditionId)?.name ?? 'Условие удалено'
		)
	return row.target === 'chosen' || isTransfer(row)
		? 'Выбранные игроки'
		: 'Владелец'
}
export function excludesOwner(row: ResourceActionRow) {
	return !!row.recipients && !row.recipients.includeSelf && !isTransfer(row)
}
export type CatalogLink = {
	view: ResourceKind | 'wheel'
	iconLabel: string
	from?: CardSource
	name: string
	changes: { amount: number; who?: string }[]
	context?: string
	note?: string
	modifier: boolean
}

export type Line = {
	excludesOwner?: boolean
	icon?: string
	row?: ResourceActionRow
	resource?: CardSource
	label?: string
	hint?: string
	text: string
	amount?: number
}
export type TriggerName = ReturnType<typeof useTriggerNames>
type Section = {
	selection?: ActionGroups
	plan?: EffectEndPlan
	kind?: 'actions' | 'recovery' | 'modifiers'
	title: string
	note?: string
	lines: Line[]
}
type Actions = Pick<
	CatalogEntry,
	'entries' | 'applyMode' | 'isManualChange' | 'allowActionSkips'
>

function actions(title: string, source: Actions): Section {
	if (source.entries && hasGroups(source.entries))
		return {
			kind: 'actions',
			title,
			selection: groupActions(source.entries),
			lines: source.isManualChange ? [{ text: 'Ручное изменение' }] : [],
		}
	const lines: Line[] = (source.entries ?? []).map((row) => {
		const change = entryChange(row)
		if (change.amount == null) return { ...change, row }
		return {
			...change,
			row,
			label: row.target === 'chosen' ? recipientLabel(row) : 'Владельцу',
		}
	})
	if (source.isManualChange) lines.push({ text: 'Ручное изменение' })
	const optional = source.allowActionSkips
	let note: string | undefined
	if (source.applyMode === 'one')
		note = optional ? 'Можно выбрать одно действие' : 'Выберите одно действие'
	if (source.applyMode === 'any')
		note = optional
			? 'Можно выбрать несколько действий'
			: 'Выберите одно или несколько действий'
	return { kind: 'actions', title, lines, note }
}

export const price = (
	group: Pick<WheelCatalogGroup, 'cost'>,
	types: PointType[],
) => group.cost.map((c) => costChange(c, types))

export function repeatRule(group: WheelCatalogGroup) {
	const entries = group.kind === 'games' ? 'Начатые игры' : 'Применённые пункты'
	return group.noRepeat
		? entries + ' больше не выпадут'
		: entries + ' могут выпасть снова'
}

export const repeatLabel = (group: WheelCatalogGroup) =>
	group.system ? '—' : group.noRepeat ? 'Запрещены' : 'Разрешены'

export const wheelFacts = (group: WheelCatalogGroup, previewGroup = true) => [
	{
		label: 'Группа',
		value: group.name,
		resource: previewGroup ? { kind: 'group' as const, group } : undefined,
	},
	{ label: 'Повторы', value: repeatLabel(group) },
]

function wheelSections(entry: CatalogEntry): Section[] {
	const sections: Section[] = []
	if (entry.entries?.length) {
		const result = actions('Результат', { ...entry, isManualChange: false })
		for (const line of result.lines) {
			if (!line.row) continue
			line.text = labelledChange(line.row).text
			line.label = recipientOf(line.row)
			line.excludesOwner = excludesOwner(line.row)
		}
		if (
			!result.selection &&
			!entry.allowActionSkips &&
			entry.applyMode === 'one'
		)
			result.note = 'Одно действие на выбор'
		if (
			!result.selection &&
			!entry.allowActionSkips &&
			entry.applyMode === 'any'
		)
			result.note = 'Одно или несколько действий на выбор'
		sections.push(result)
	}
	if (entry.isManualChange)
		sections.push({
			title: sections.length ? 'После применения' : 'Результат',
			lines: [{ text: 'Ручное изменение' }],
		})
	return sections
}

export function actionSummary(source: Actions) {
	if (source.entries && hasGroups(source.entries)) {
		const { groups } = groupActions(source.entries)
		if (groups.length === 1)
			return { text: groups[0].name || choiceRule(groups[0]) }
		return { text: quantity(groups.length, 'группа') + ' выбора' }
	}
	if (source.applyMode === 'one') return { text: 'Одно действие на выбор' }
	if (source.applyMode === 'any') return { text: 'Действия на выбор' }
	const row = source.entries?.[0]
	if (!row)
		return source.isManualChange ? { text: 'Ручное изменение' } : undefined
	const more =
		(source.entries?.length ?? 1) - 1 + (source.isManualChange ? 1 : 0)
	if (isPickedResource(row)) {
		const action = isTransfer(row)
			? 'Передача'
			: row.action === 'remove'
				? 'Удаление'
				: 'Копирование'
		const noun = resourceNoun[row.resourceType]
		return { text: `${action} ${noun}а`, more }
	}
	return { ...entryChange(row), more }
}

export function modifierSummary(source: Pick<CatalogEntry, 'modifiers'>) {
	const tags = modifierTags(source)
	if (tags.length) return { ...tags[0], more: tags.length - 1 }
}

export function perkSummary(
	source: Pick<CatalogEntry, 'modifiers' | 'ability'>,
) {
	const { ability } = source
	const modifiers = modifierSummary(source)
	if (!modifiers) return ability && actionSummary(ability)
	const actions = ability
		? ability.entries.length + Number(ability.isManualChange)
		: 0
	return { ...modifiers, more: modifiers.more + actions }
}

function recovery(
	ability: PerkAbility,
	nameOf: TriggerName,
	showUses: boolean,
): Section {
	const { chargesMax, renewalPeriod, triggers } = ability
	const lines: Line[] = []
	if (showUses && ability.uses)
		lines.push({
			label: 'При получении',
			text: quantity(ability.uses.start, 'применение'),
		})
	if (chargesMax > 0)
		lines.push({
			label: 'За ' + quantity(chargesMax, 'заряд'),
			amount: 1,
			text: 'применение',
		})
	for (const trigger of triggers) {
		lines.push({
			resource: triggerResource(trigger),
			icon: triggerIcon(trigger.eventKind),
			label: triggerEventText(trigger, nameOf(trigger)),
			...(trigger.action === 'add_charge'
				? { amount: 1, text: 'заряд' }
				: { text: 'Сброс зарядов' }),
		})
	}
	if (renewalPeriod)
		lines.push({
			label: 'Полное восстановление',
			text: 'Через ' + formatSpanExact(renewalPeriod),
		})
	return { kind: 'recovery', title: 'Восстановление', lines }
}

function modifiers(title: string, entry: CatalogEntry): Section {
	return {
		kind: 'modifiers',
		title,
		lines: modifierTags(entry),
	}
}

export function catalogSections(
	view: CatalogCardView,
	entry: CatalogEntry,
	nameOf: TriggerName,
	showUses = true,
): Section[] {
	switch (view) {
		case 'wheel':
			return wheelSections(entry)
		case 'points':
		case 'shared':
			return []
		case 'items':
			return [actions('При использовании', entry)]
		case 'perks': {
			const sections: Section[] = [modifiers('Постоянные модификаторы', entry)]
			if (entry.ability)
				sections.push(
					actions('При применении', entry.ability),
					recovery(entry.ability, nameOf, showUses),
				)
			return sections
		}
		case 'effects': {
			const sections: Section[] = [
				modifiers('Пока действует', entry),
				{
					title: 'Условия завершения',
					plan: entry.endPlan ?? { mode: 'all', rules: [] },
					lines: [],
				},
			]
			if (entry.endChange)
				sections.push(actions('При завершении', entry.endChange))
			return sections
		}
	}
}
