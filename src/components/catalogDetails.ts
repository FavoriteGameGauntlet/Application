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
	CatalogEntry,
	ResourceActionRow,
	PerkAbility,
	PointType,
	WheelCatalogGroup,
} from '../api-facade/contracts'
import { effectThreshold, effectTriggerDetails } from '../utils/effectCondition'
import { formatSpanExact } from '../utils/format'
import { itemConditionLabels } from '../utils/itemCondition'
import { triggerEventText } from '../utils/perkTrigger'
import { costChange, entryChange } from '../utils/formatResource'
import { quantity } from '../utils/quantity'
import {
	type CatalogCardView,
	triggerResource,
	modifierTags,
} from './catalogTable'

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
	row?: ResourceActionRow
	resource?: CardSource
	label?: string
	hint?: string
	text: string
	amount?: number
	icon?: 'condition' | 'clock'
}
type Section = {
	selection?: ActionGroups
	kind?: 'actions' | 'recovery' | 'modifiers' | 'conditions' | 'expiry'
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
		const change = entryChange(row, false)
		if (change.amount == null) return change
		return {
			...change,
			row,
			label: row.target === 'chosen' ? 'Выбранному игроку' : 'Владельцу',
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
		const hasChosen = entry.entries.some((row) => row.target === 'chosen')
		for (const line of result.lines) {
			if (!line.row) continue
			line.label =
				line.row.target === 'chosen'
					? 'Выбранные игроки'
					: hasChosen
						? 'Ты'
						: undefined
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

export function perkRecovery(ability: PerkAbility): Line[] {
	const { chargesMax, renewalPeriod, triggers } = ability
	const lines: Line[] = []
	if (chargesMax > 0)
		lines.push({
			label: 'За ' + quantity(chargesMax, 'заряд'),
			amount: 1,
			text: 'применение',
		})
	for (const trigger of triggers) {
		const completed =
			trigger.eventKind === 'game_ended' && trigger.gameEndState === 'completed'
		lines.push({
			resource: triggerResource(trigger),
			label: completed ? 'За прохождение игры' : triggerEventText(trigger),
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
	return lines
}

function recovery(ability: PerkAbility): Section {
	const lines = perkRecovery(ability)
	if (ability.uses)
		lines.unshift({
			label: 'При получении',
			text: quantity(ability.uses.start, 'применение'),
		})
	return { kind: 'recovery', title: 'Восстановление', lines }
}

function effectDuration(seconds: number) {
	if (seconds % 3600 === 0) return quantity(seconds / 3600, 'час')
	if (seconds % 60 === 0 && seconds < 3600)
		return quantity(seconds / 60, 'минута')
	return formatSpanExact(seconds)
}

function expiry({ duration, endCondition }: CatalogEntry): Section {
	const lines: Line[] = []
	if (duration) lines.push({ icon: 'clock', text: effectDuration(duration) })
	if (!endCondition)
		return {
			kind: 'expiry',
			title: 'Срок действия',
			lines: duration ? lines : [{ text: 'Пока не снимут' }],
		}
	lines.push({ icon: 'condition', text: effectThreshold(endCondition) })
	for (const trigger of effectTriggerDetails(endCondition))
		lines.push({
			text: triggerEventText(trigger),
			resource: triggerResource(trigger),
		})
	return {
		kind: 'expiry',
		title: duration ? 'Условия завершения' : 'Условие завершения',
		lines,
	}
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
): Section[] {
	switch (view) {
		case 'wheel':
			return wheelSections(entry)
		case 'points':
		case 'shared':
			return []
		case 'items':
			return [
				actions('При использовании', entry),
				{
					kind: 'conditions',
					title: 'Условия',
					lines: (entry.conditions ?? []).map((c) => ({
						text: itemConditionLabels[c].label,
						hint: itemConditionLabels[c].hint,
					})),
				},
			]
		case 'perks': {
			const sections: Section[] = [modifiers('Постоянные модификаторы', entry)]
			if (entry.ability)
				sections.push(
					actions('При применении', entry.ability),
					recovery(entry.ability),
				)
			return sections
		}
		case 'effects': {
			const sections: Section[] = [
				modifiers('Пока действует', entry),
				expiry(entry),
			]
			if (entry.endChange)
				sections.push(actions('При завершении', entry.endChange))
			return sections
		}
	}
}
