import type {
	CatalogEntry,
	EffectEndPlan,
	EffectEndLeaf,
	EffectEndProgress,
	EffectTrigger,
	GameTrigger,
	PerkAbility,
	PointType,
	RewardEntry,
	RewardRule,
} from '../api-facade/contracts'
import { effectLeaves } from './effectCondition.ts'
import { isSelf, matchesTriggerKind } from './triggerCancellation.ts'
import { triggerIcon, triggerSubject } from './eventTrigger.ts'

type Line = {
	name: string
	icon: string
	before: number
	after: number
	amount: number
	skipped: boolean
}
export type PreviewSettings = {
	plan: EffectEndPlan
	points: Pick<
		PointType,
		'id' | 'startValue' | 'minimum' | 'maximum' | 'isShared'
	>[]
	itemLimit?: number
	rewards: RewardRule[]
	perks: CatalogEntry[]
	reward?: Pick<RewardRule, 'trigger' | 'entries'>
	ability?: Pick<PerkAbility, 'triggers' | 'uses' | 'chargesMax'>
}

export function previewStart() {
	return {
		balances: {} as Record<string, number>,
		counts: {} as Record<number, number>,
		elapsed: 0,
		step: 0,
		rows: [] as Line[],
		note: '',
		partial: false,
	}
}
type Snapshot = ReturnType<typeof previewStart>

// Draft conditions may not have a database id yet.
export function previewPlan(plan?: EffectEndPlan): EffectEndPlan {
	let id = 0
	const copy = (leaf: EffectEndLeaf) => ({ ...leaf, id: ++id })
	return {
		mode: plan?.mode ?? 'any',
		rules:
			plan?.rules.map((rule) =>
				'rules' in rule ? { ...rule, rules: rule.rules.map(copy) } : copy(rule),
			) ?? [],
	}
}

export function previewStatus(plan: EffectEndPlan, s: Snapshot) {
	const progress: EffectEndProgress[] = effectLeaves(plan).map((leaf) => {
		const conditionId = leaf.id!
		if ('eventCount' in leaf) {
			const count = s.counts[conditionId] ?? 0
			return {
				conditionId,
				count,
				completed: count >= leaf.eventCount,
				active: true,
			}
		}
		const remainingSeconds = Math.max(0, leaf.durationInSeconds - s.elapsed)
		return {
			conditionId,
			remainingSeconds,
			completed: !remainingSeconds,
			active: true,
		}
	})
	const status = (leaf: EffectEndLeaf) => progress[leaf.id! - 1]
	const reached = (mode: string, flags: boolean[]) =>
		flags.length > 0 &&
		(mode === 'all' ? flags.every(Boolean) : flags.some(Boolean))
	const done = reached(
		plan.mode,
		plan.rules.map((rule) => {
			if (!('rules' in rule)) return status(rule).completed
			const complete = reached(
				rule.mode,
				rule.rules.map((child) => status(child).completed),
			)
			if (complete) for (const child of rule.rules) status(child).active = false
			return complete
		}),
	)
	for (const item of progress) item.active &&= !item.completed && !done
	return { progress, done }
}

function changeKind(kind: RewardEntry['kind'], amount: number) {
	if (kind === 'points')
		return amount === 0
			? 'point_changed'
			: amount > 0
				? 'point_increased'
				: 'point_decreased'
	return kind + (amount > 0 ? '_added' : '_removed')
}

// A single sample plus its immediate rewards and charges. Never resolve logins,
// inherited filters or player choices by guessing who owns an event.
export function previewStep(
	settings: PreviewSettings,
	previous: Snapshot,
	event: GameTrigger,
	change?: RewardEntry,
) {
	const { plan } = settings
	const s = {
		...previewStart(),
		elapsed: previous.elapsed,
		step: previous.step + 1,
		balances: { ...previous.balances },
		counts: { ...previous.counts },
	}
	const counters = effectLeaves(plan).flatMap((rule) =>
		'triggers' in rule ? [rule] : [],
	)
	const active = () => {
		const { progress } = previewStatus(plan, s)
		return counters.filter((rule) => progress[rule.id! - 1].active)
	}
	function matches(t: GameTrigger, e: GameTrigger, source = false): boolean {
		if (
			!matchesTriggerKind(t.eventKind, e.eventKind) ||
			(triggerSubject(t) != null && triggerSubject(t) !== triggerSubject(e)) ||
			(t.gameEndState && t.gameEndState !== e.gameEndState) ||
			(t.wheelGroupId && t.wheelGroupId !== e.wheelGroupId)
		)
			return false
		if (t.source && e.source && !matches(t.source, e.source, true)) return false
		if (
			e.eventKind.startsWith('point_') &&
			t.role !== 'actor' &&
			settings.points.some((p) => p.id === triggerSubject(e) && p.isShared) &&
			!source
		)
			return false
		if (
			t.actorLogin ||
			t.affectedLogin ||
			t.receiverLogin ||
			t.ancestor ||
			(t.source && !e.source) ||
			t.desiredChangeValue ||
			t.actualChangeValue ||
			t.finalValue ||
			t.role === 'receiver'
		) {
			s.partial = true
			return false
		}
		return true
	}

	// One counter can skip several parts of the same reward, even on its last use.
	const used = new Set<number>()
	const skip = (attempt: GameTrigger, cause?: GameTrigger) => {
		const accepts = (t: EffectTrigger) =>
			t.cancel &&
			matches(t.cancel, attempt) &&
			(isSelf(t, t.cancel) ? matches(t, attempt) : cause && matches(t, cause))
		if (
			cause &&
			counters.some(
				(rule) =>
					used.has(rule.id!) &&
					rule.triggers.some(
						(t) => t.cancel && !isSelf(t, t.cancel) && accepts(t),
					),
			)
		)
			return true
		const winner = active().find((rule) => rule.triggers.some(accepts))
		if (!winner) return false
		const id = winner.id!
		s.counts[id] = (s.counts[id] ?? 0) + 1
		if (
			cause &&
			winner.triggers.some(
				(t) => t.cancel && !isSelf(t, t.cancel) && accepts(t),
			)
		)
			used.add(id)
		return true
	}
	function observe(e: GameTrigger) {
		for (const { id, triggers } of active()) {
			if (triggers.some((t) => !t.cancel && matches(t, e)))
				s.counts[id!] = (s.counts[id!] ?? 0) + 1
		}
	}
	function record(
		key: string,
		name: string,
		icon: string,
		before: number,
		value: number,
		amount: number,
		skipped: boolean,
	) {
		const after = skipped ? before : value
		s.balances[key] = after
		s.rows.push({ name, icon, before, after, amount, skipped })
	}

	function apply(line: RewardEntry, grant?: GameTrigger, blocked = false) {
		const { kind, targetId, name, amount } = line
		const key = kind + targetId
		const point =
			kind === 'points'
				? settings.points.find((p) => p.id === targetId)
				: undefined
		const before =
			s.balances[key] ??
			point?.startValue ??
			Number(event.eventKind === 'item_removed' && !grant)
		if (kind === 'points' && !point) {
			s.partial = true
			return
		}
		const min = point ? (point.minimum ?? -2147483648) : 0
		let max = point?.maximum ?? 2147483647
		if (kind === 'perk') max = 1
		if (kind === 'item' && settings.itemLimit != null) {
			const others = Object.entries(s.balances).reduce(
				(n, [k, v]) => (k !== key && k.startsWith('item') ? n + v : n),
				0,
			)
			max = Math.max(0, settings.itemLimit - others)
		}
		const after = Math.min(max, Math.max(min, before + amount))
		const action = {
			eventKind: changeKind(kind, amount),
			subjectId: targetId,
			source: grant,
		}
		// The server checks a credit even at the cap, a debit only if it can spend.
		const possible = after !== before || (!!point && amount > 0)
		const skipped =
			blocked || (possible && skip(action, grant ? event : undefined))
		record(
			key,
			name,
			triggerIcon(action.eventKind),
			before,
			after,
			amount,
			skipped,
		)
		if (skipped || (!point && !possible)) return
		return { ...action, eventKind: changeKind(kind, after - before) }
	}

	function charge(
		ability: NonNullable<PreviewSettings['ability']>,
		id?: number,
		name?: string,
	) {
		const { uses, chargesMax, triggers } = ability
		if (!uses || !chargesMax) return
		for (const t of triggers) {
			if (!matches(t, event)) continue
			const key = 'charges' + id
			const useKey = 'uses' + id
			const before = s.balances[key] ?? 0
			const left = s.balances[useKey] ?? uses.start
			const reset = t.action === 'reset_charges'
			const limit = left >= uses.max
			const complete = !reset && !limit && before + 1 >= chargesMax
			const after = reset || complete ? 0 : limit ? before : before + 1
			const eventKind = reset
				? 'perk_charges_reset'
				: complete
					? 'perk_charge_completed'
					: 'perk_charge_added'
			const action = { eventKind, subjectId: id, source: event }
			const changed = complete || after !== before
			const skipped = id != null && changed && skip(action, event)
			if (changed && !skipped) observe(action)
			record(
				key,
				name ? 'Заряды «' + name + '»' : 'Заряды',
				triggerIcon(eventKind),
				before,
				after,
				after - before,
				skipped,
			)
			if (!name || complete)
				record(
					useKey,
					name ? 'Применения «' + name + '»' : 'Применения',
					triggerIcon(complete ? 'perk_use_granted' : 'perk_uses_changed'),
					left,
					left + Number(complete),
					Number(complete),
					skipped,
				)
			if (complete && !skipped)
				s.note = 'Получено применение. Показано до использования перка.'
			else if (name && !s.note)
				s.note = 'Пример для игрока с указанными перками.'
			else if (!name)
				s.note = reset
					? 'Заряды сброшены'
					: limit
						? 'Достигнут лимит применений'
						: 'Добавлен заряд'
		}
	}

	if (settings.ability) {
		charge(settings.ability)
		return s
	}
	if (settings.reward) {
		if (matches(settings.reward.trigger, event))
			for (const entry of settings.reward.entries) apply(entry)
		if (s.rows.length) s.note = 'Награда выдана'
		return s
	}
	const actual = change ? apply(change) : skip(event) ? undefined : event
	if (!actual) {
		if (event.eventKind === 'reward_granted') {
			const reward = settings.rewards.find((r) => r.id === event.subjectId)
			for (const entry of reward?.entries ?? []) apply(entry, event, true)
		}
		if (!s.partial)
			s.note =
				s.rows.length && !s.rows[0].skipped
					? 'Действие недоступно'
					: 'Действие пропущено'
		return s
	}
	event = actual
	observe(event)
	for (const rule of settings.rewards) {
		const direct =
			event.eventKind === 'reward_granted' && event.subjectId === rule.id
		if (!direct && !matches(rule.trigger, event)) continue
		const grant = {
			eventKind: 'reward_granted',
			subjectId: rule.id,
			source: event,
		}
		const blocked = !direct && skip(grant, event)
		if (!direct && !blocked) observe(grant)
		for (const entry of rule.entries) {
			const applied = apply(entry, direct ? event : grant, blocked)
			if (applied) observe(applied)
		}
	}
	for (const { id, name, ability, deleted } of settings.perks)
		if (ability && !deleted) charge(ability, id, name)
	if (!s.rows.length && !s.partial) s.note = 'Событие произошло'
	return s
}
