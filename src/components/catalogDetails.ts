import type { CatalogEntry, PerkAbility } from '../api-facade/contracts'
import { effectCompletion } from '../utils/effectCondition'
import { formatSpanExact } from '../utils/format'
import { itemActionSkips, itemConditionLabels } from '../utils/itemCondition'
import { triggerActionLabels, triggerEventText } from '../utils/perkTrigger'
import { plural } from '../utils/plural'
import {
	type CatalogView,
	type CatalogTone,
	itemEntryTone,
	modifierTags,
} from './catalogTable'

type Line = { label?: string; text: string; tone?: CatalogTone }
type Section = { title: string; note?: string; lines: Line[] }
type Actions = Pick<
	CatalogEntry,
	'entries' | 'changes' | 'applyMode' | 'isManualChange' | 'conditions'
>

function actions(title: string, source: Actions): Section {
	const lines: Line[] = (source.entries ?? []).map((row, i) => {
		const text = source.changes?.[i] ?? row.text ?? ''
		if (row.kind === 'user-item-transfer' || row.kind === 'user-item')
			return { text }
		const chosen = row.who === 'chosen'
		return {
			label: chosen ? 'Выбранному игроку' : 'Владельцу',
			text: chosen ? text.replace(/ \(выбранным игрокам\)$/, '') : text,
			tone: itemEntryTone(row),
		}
	})
	if (source.isManualChange) lines.push({ text: 'Ручное изменение' })
	const optional = source.conditions?.includes(itemActionSkips)
	let note: string | undefined
	if (source.applyMode === 'one')
		note = optional ? 'Можно выбрать одно действие' : 'Выберите одно действие'
	if (source.applyMode === 'any')
		note = optional
			? 'Можно выбрать несколько действий'
			: 'Выберите одно или несколько действий'
	return { title, lines, note }
}

export function actionSummary(source: Actions) {
	if (source.applyMode === 'one') return { text: 'Одно действие на выбор' }
	if (source.applyMode === 'any') return { text: 'Действия на выбор' }
	const row = source.entries?.[0]
	if (!row)
		return source.isManualChange ? { text: 'Ручное изменение' } : undefined
	const more =
		(source.entries?.length ?? 1) - 1 + (source.isManualChange ? 1 : 0)
	if (row.kind === 'user-item-transfer')
		return { text: 'Передача предмета', more }
	if (row.kind === 'user-item')
		return {
			text: row.amount < 0 ? 'Удаление предмета' : 'Копирование предмета',
			more,
		}
	if (row.kind === 'effect' && row.amount < 0)
		return { text: 'Снятие эффекта', more }
	return {
		text: row.text ?? source.changes?.[0] ?? '',
		tone: itemEntryTone(row),
		more,
	}
}

export function modifierSummary(
	source: Pick<CatalogEntry, 'modifiers' | 'changes'>,
) {
	const tags = modifierTags(source)
	if (tags.length) return { ...tags[0], more: tags.length - 1 }
}

function recovery(ability: PerkAbility): Section {
	const { uses, chargesMax, renewalPeriod, triggers } = ability
	const lines: Line[] = []
	if (uses)
		lines.push({
			label: 'При получении',
			text:
				uses.start +
				' ' +
				plural(uses.start, ['применение', 'применения', 'применений']),
		})
	if (chargesMax > 0)
		lines.push({
			label: 'На применение',
			text:
				chargesMax + ' ' + plural(chargesMax, ['заряд', 'заряда', 'зарядов']),
		})
	if (renewalPeriod)
		lines.push({
			label: 'Полное',
			text: 'Через ' + formatSpanExact(renewalPeriod),
		})
	for (const trigger of triggers)
		lines.push({
			label: triggerActionLabels[trigger.action],
			text: triggerEventText(trigger),
		})
	return { title: 'Восстановление', lines }
}

function effectDuration(seconds: number, afterPreposition: boolean) {
	if (seconds % 3600 === 0) {
		const hours = seconds / 3600
		return `${hours} ${plural(hours, ['час', 'часа', 'часов'])}`
	}
	if (seconds % 60 === 0 && seconds < 3600) {
		const minutes = seconds / 60
		return `${minutes} ${plural(minutes, [afterPreposition ? 'минуту' : 'минута', 'минуты', 'минут'])}`
	}
	return formatSpanExact(seconds)
}

function expiry({ duration, endCondition }: CatalogEntry): Section {
	const span = duration ? effectDuration(duration, !!endCondition) : undefined
	if (!endCondition)
		return {
			title: 'Срок действия',
			lines: [
				span ? { label: 'Всего', text: span } : { text: 'Пока не снимут' },
			],
		}
	const { after, details } = effectCompletion(endCondition)
	return {
		title: span ? 'Условия завершения' : 'Условие завершения',
		lines: [
			{ text: span ? `Через ${span} или после ${after}` : `После ${after}` },
			...details.map((trigger) => ({ text: triggerEventText(trigger) })),
		],
	}
}

export function catalogSections(
	view: CatalogView,
	entry: CatalogEntry,
): Section[] {
	switch (view) {
		case 'points':
		case 'shared':
			return []
		case 'items':
			return [
				actions('При использовании', entry),
				{
					title: 'Условия',
					lines: (entry.conditions ?? []).map((c) => ({
						text: itemConditionLabels[c].label,
					})),
				},
			]
		case 'perks': {
			const sections: Section[] = [
				{ title: 'Постоянные модификаторы', lines: modifierTags(entry) },
			]
			if (entry.ability)
				sections.push(
					actions('При применении', entry.ability),
					recovery(entry.ability),
				)
			return sections
		}
		case 'effects': {
			const sections: Section[] = [
				{ title: 'Пока действует', lines: modifierTags(entry) },
				expiry(entry),
			]
			if (entry.endChange)
				sections.push(actions('При завершении', entry.endChange))
			return sections
		}
	}
}
