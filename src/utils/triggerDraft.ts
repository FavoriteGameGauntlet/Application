import type {
	EffectEndPlan,
	EffectEndRule,
	EffectTrigger,
	GameTrigger,
} from '../api-facade/contracts'
import type { FormProblem, TriggerFormRow } from '../components/formDialog'
import { triggerKey, triggerSubject, subjectKind } from './eventTrigger.ts'

type ValidationCatalog = {
	loading: { value: boolean }
	failed: { value: boolean }
	available: (t: GameTrigger) => boolean
	picker: (t: EffectTrigger) => { invalid: boolean }
}

export function ruleKind(rule: EffectEndRule) {
	if ('rules' in rule) return 'conditionGroup'
	return 'durationInSeconds' in rule ? 'time' : 'condition'
}
export function rulesOf(plan: EffectEndPlan, group?: number): EffectEndRule[] {
	if (group == null) return plan.rules
	const parent = plan.rules[group]
	if (!('rules' in parent)) throw new Error('Expected condition group')
	return parent.rules
}

export function changeEvent(trigger: EffectTrigger, eventKind: string) {
	const next: EffectTrigger = { eventKind }
	const kind = subjectKind(eventKind)
	if (kind && subjectKind(trigger.eventKind) === kind) {
		next.subjectId = triggerSubject(trigger)
		if (trigger.role === 'actor') next.role = trigger.role
	}
	return next
}
export function changeSubject(
	t: EffectTrigger,
	value: string,
	shared: boolean,
) {
	const next = { ...t }
	if (t.eventKind === 'game_ended') {
		next.gameEndState = (value || undefined) as GameTrigger['gameEndState']
	} else {
		delete next.pointTypeId
		delete next.itemId
		delete next.exchangeId
		delete next.pointTypeName
		delete next.itemName
		delete next.exchangeName
		next.subjectId = value ? Number(value) : undefined
		if (shared) next.role = 'actor'
	}
	return next
}

export function eventProblems(
	rows: TriggerFormRow[],
	catalog: ValidationCatalog,
	effect = false,
): FormProblem[] {
	const result: FormProblem[] = []
	const seen = new Set<string>()
	rows.forEach((row, index) => {
		const t: EffectTrigger = row
		const problem = (text: string, control: FormProblem['control']) =>
			result.push({ row: index, control, text })
		if (!row.eventKind) {
			result.push({
				row: index,
				control: 'event',
				text: 'Выбери событие',
				missing: true,
			})
			return
		}
		const key = triggerKey(t)
		if (seen.has(key)) problem('Такое событие уже есть', 'event')
		seen.add(key)
		if (catalog.loading.value || catalog.failed.value) return
		if (!catalog.available(t))
			problem('Уточнение недоступно. Выбери другое значение', 'subject')
		if (effect && t.cancel && catalog.picker(t).invalid)
			problem('Действие недоступно. Выбери, что пропустить', 'skip')
	})
	return result
}

export function planProblems(
	plan: EffectEndPlan,
	catalog: ValidationCatalog,
): FormProblem[] {
	const problems: FormProblem[] = []
	function check(rules: EffectEndRule[], group?: number) {
		const seen = new Set<string>()
		rules.forEach((rule, row) => {
			const path = { group, row, condition: ruleKind(rule) } as const
			if ('rules' in rule) {
				if (!rule.rules.length)
					problems.push({ ...path, text: 'Добавь условие в группу' })
				else check(rule.rules, row)
				return
			}
			const time = 'durationInSeconds' in rule
			const key = time
				? 'time' + rule.durationInSeconds
				: JSON.stringify([
						rule.eventCount,
						rule.triggers.map(triggerKey).sort(),
					])
			if (time) {
				if (
					!Number.isInteger(rule.durationInSeconds) ||
					rule.durationInSeconds < 1 ||
					rule.durationInSeconds > 9_223_372_036
				)
					problems.push({
						...path,
						control: 'duration',
						text: 'Укажи время действия от 1 до 9 223 372 036 секунд',
					})
			} else {
				for (const error of eventProblems(rule.triggers, catalog, true)) {
					problems.push({ ...error, ...path, alternative: error.row })
				}
				if (
					!Number.isInteger(rule.eventCount) ||
					rule.eventCount < 1 ||
					rule.eventCount > 2_147_483_647
				)
					problems.push({
						...path,
						control: 'count',
						text: 'Укажи целое число срабатываний от 1 до 2 147 483 647',
					})
			}
			if (seen.has(key))
				problems.push({
					...path,
					control: time ? 'duration' : 'event',
					text: 'Такое условие уже есть',
				})
			seen.add(key)
		})
	}
	check(plan.rules)
	return problems
}
