import type {
	CancelTrigger,
	CatalogEntry,
	EffectTrigger,
	GameTrigger,
	PerkAbility,
	RewardEntry,
	RewardRule,
	TriggerSource,
} from '../api-facade/contracts'
import type { OptionGroup } from '../components/ui/UiOptionList.vue'
import { actionDelta } from './actionKind.ts'
import { triggerIcon, triggerKey, triggerSubject } from './eventTrigger.ts'
import { triggerEventText } from './perkTrigger.ts'

type Points = Pick<CatalogEntry, 'id' | 'isShared'>[]
type NameOf = (t: GameTrigger) => string | undefined
type Option = OptionGroup['options'][number]

// A completed charge is one event, observable both as a charge and as a use.
const operations = new Map(
	Object.entries({
		point_changed: ['point_increased', 'point_decreased'],
		perk_charges_changed: [
			'perk_charge_added',
			'perk_charge_completed',
			'perk_charges_reset',
		],
		perk_uses_changed: [
			'perk_charge_completed',
			'perk_used',
			'perk_uses_renewed',
		],
		perk_charge_added: ['perk_charge_added', 'perk_charge_completed'],
		perk_use_granted: ['perk_charge_completed'],
	}),
)

const agrees = (a: unknown, b: unknown) => a == null || b == null || a === b

export function matchesTriggerKind(expected: string, actual: string): boolean {
	if (expected === actual) return true
	const kind = actual === 'perk_use_granted' ? 'perk_charge_completed' : actual
	return (operations.get(expected) ?? [expected]).includes(kind)
}

export function overlaps(a: GameTrigger, b: GameTrigger): boolean {
	const kinds = operations.get(b.eventKind) ?? [b.eventKind]
	return (
		kinds.some((kind) => matchesTriggerKind(a.eventKind, kind)) &&
		agrees(triggerSubject(a), triggerSubject(b)) &&
		agrees(a.gameEndState, b.gameEndState) &&
		agrees(a.wheelGroupId, b.wheelGroupId) &&
		agrees(a.actorLogin, b.actorLogin) &&
		agrees(a.affectedLogin, b.affectedLogin) &&
		agrees(a.receiverLogin, b.receiverLogin) &&
		(!a.source || !b.source || overlaps(a.source, b.source))
	)
}

const sharedPoint = (points: Points, id?: number) =>
	points.some((p) => p.id === id && p.isShared)

// Shared points have no affected player, even under a wildcard on one side.
function sameHolder(a: GameTrigger, b: GameTrigger, points: Points) {
	if (
		a.eventKind.startsWith('point_') &&
		sharedPoint(points, triggerSubject(a) ?? triggerSubject(b))
	)
		return (
			a.role === 'actor' &&
			b.role === 'actor' &&
			!a.affectedLogin &&
			!b.affectedLogin
		)
	const roles = [a.role ?? 'affected', b.role ?? 'affected']
	return !roles.includes('receiver') || !roles.includes('affected')
}

function repeatsPerk(t: GameTrigger, id: number) {
	return [t, t.source, t.ancestor].some(
		(s) =>
			s?.subjectId === id &&
			s.eventKind.startsWith('perk_') &&
			!['perk_added', 'perk_removed', 'perk_transferred'].includes(s.eventKind),
	)
}

const subject = (eventKind: string, subjectId?: number): TriggerSource =>
	subjectId == null ? { eventKind } : { eventKind, subjectId }

function canIntercept(t: GameTrigger) {
	return (
		t.eventKind &&
		t.eventKind !== 'item_limit_reached' &&
		!t.actualChangeValue &&
		!t.finalValue
	)
}

export const isSelf = (t: GameTrigger, cancel: CancelTrigger) =>
	cancel.target ? cancel.target === 'self' : cancel.eventKind === t.eventKind

function entryKind({ kind, amount }: Pick<RewardEntry, 'kind' | 'amount'>) {
	if (kind === 'points')
		return amount > 0 ? 'point_increased' : 'point_decreased'
	return amount > 0 ? `${kind}_added` : `${kind}_removed`
}

function actionLabel({ kind, amount, name }: Omit<RewardEntry, 'targetId'>) {
	const title =
		kind === 'points'
			? amount > 0
				? 'Начисление'
				: 'Списание'
			: (amount > 0 ? 'Выдача ' : 'Удаление ') +
				{ item: 'предмета', perk: 'перка', effect: 'эффекта' }[kind]
	return `${title} «${name}»`
}

function chargeLabel(ability: PerkAbility, perkName: string, nameOf?: NameOf) {
	const [entry] = ability.entries
	if (
		ability.chargesMax === 1 &&
		ability.entries.length === 1 &&
		!ability.isManualChange &&
		!entry.choice &&
		entry.target !== 'chosen' &&
		(entry.action === 'add' || entry.action === 'remove') &&
		entry.resourceId &&
		entry.resourceName &&
		entry.amount
	) {
		const change = { kind: entry.resourceType, amount: actionDelta(entry) }
		return actionLabel({
			...change,
			name:
				nameOf?.(subject(entryKind(change), entry.resourceId)) ??
				entry.resourceName,
		})
	}
	return `Получение заряда перка «${perkName}»`
}

const directActions: Record<string, string> = {
	timer_created: 'Создание таймера',
	timer_ended: 'Завершение таймера',
	game_started: 'Начало игры',
	game_ended: 'Завершение игры',
	game_time_changed: 'Изменение игрового времени',
	point_increased: 'Начисление очков',
	point_decreased: 'Списание очков',
	point_changed: 'Изменение очков',
	item_added: 'Получение предмета',
	item_removed: 'Удаление предмета',
	item_uses_changed: 'Использование предмета',
	item_transferred: 'Передачу предмета',
	reward_granted: 'Выдачу награды',
	wheel_row_applied: 'Применение результата колеса',
	exchange_used: 'Обмен',
	manual_granted: 'Ручное изменение',
	perk_added: 'Получение перка',
	perk_removed: 'Удаление перка',
	perk_transferred: 'Передачу перка',
	perk_charge_added: 'Получение заряда',
	perk_charge_completed: 'Получение последнего заряда',
	perk_charges_changed: 'Изменение зарядов',
	perk_charges_reset: 'Сброс зарядов',
	perk_uses_changed: 'Изменение применений',
	perk_use_granted: 'Получение применения',
	perk_used: 'Использование перка',
	perk_uses_renewed: 'Восстановление применений',
	effect_added: 'Получение эффекта',
	effect_removed: 'Удаление эффекта',
	effect_transferred: 'Передачу эффекта',
}

const wholeReward = 'Всю награду'
const grant = (reward: RewardRule) => subject('reward_granted', reward.id)

function matchesGrant(t: GameTrigger, reward: RewardRule) {
	return overlaps(t, { ...grant(reward), source: reward.trigger })
}

function rewardFires(t: GameTrigger, reward: RewardRule, points: Points) {
	// A reward cannot grant itself or another copy of itself down its branch.
	return (
		overlaps(t, reward.trigger) &&
		sameHolder(t, reward.trigger, points) &&
		![
			t,
			reward.trigger,
			t.source,
			t.ancestor,
			reward.trigger.source,
			reward.trigger.ancestor,
		].some(
			(s) =>
				s?.eventKind === 'reward_granted' && triggerSubject(s) === reward.id,
		)
	)
}

function matchesEntry(
	cancel: CancelTrigger,
	entry: RewardEntry,
	points: Points,
) {
	return (
		!!entry.amount &&
		(entry.kind !== 'points' ||
			!sharedPoint(points, entry.targetId) ||
			cancel.role === 'actor') &&
		overlaps(cancel, subject(entryKind(entry), entry.targetId))
	)
}

export function cancelsReward(
	t: EffectTrigger,
	reward: RewardRule,
	points: Points = [],
) {
	const { cancel } = t
	if (!cancel) return false
	const ownGrant = grant(reward)
	if (isSelf(t, cancel))
		return matchesGrant(t, reward) && matchesGrant(cancel, reward)
	const reaction = rewardFires(t, reward, points)
	if (cancel.eventKind === 'reward_granted')
		return reaction && matchesGrant(cancel, reward)
	return (
		(matchesGrant(t, reward) || reaction) &&
		(!cancel.source || overlaps(cancel.source, ownGrant)) &&
		reward.entries.some((entry) => matchesEntry(cancel, entry, points))
	)
}

function invalidTarget(
	t: EffectTrigger,
	cancel: CancelTrigger,
	rewards: RewardRule[],
	perks: CatalogEntry[],
	points: Points,
) {
	if (!canIntercept(cancel)) return true
	if (isSelf(t, cancel))
		return (
			!canIntercept(t) ||
			t.eventKind !== cancel.eventKind ||
			!sameHolder(t, cancel, points) ||
			!overlaps(t, cancel)
		)

	const id = triggerSubject(cancel)
	const source = cancel.source
	if (
		(cancel.eventKind === 'perk_charge_added' ||
			cancel.eventKind === 'perk_charges_reset') &&
		id != null &&
		source
	) {
		const perk = perks.find((p) => p.id === id && !p.deleted)
		const action =
			cancel.eventKind === 'perk_charge_added' ? 'add_charge' : 'reset_charges'
		return !perk?.ability?.triggers.some(
			(r) => r.action === action && overlaps(r, source),
		)
	}
	if (cancel.eventKind === 'reward_granted' && id != null) {
		return !rewards.some((r) => matchesGrant(cancel, r))
	}
	if (source?.eventKind === 'reward_granted' && source.subjectId != null) {
		const reward = rewards.find((r) => r.id === source.subjectId)
		return (
			!reward ||
			!reward.entries.some((entry) => matchesEntry(cancel, entry, points))
		)
	}
	return false
}

export function cancellationPicker(
	t: EffectTrigger,
	rewards: RewardRule[],
	perks: CatalogEntry[],
	points: Points,
	nameOf?: NameOf,
) {
	const { cancel, eventKind } = t
	const groups: OptionGroup[] = [
		{ options: [{ label: 'Ничего', value: 'none' }] },
	]
	const targets = new Map<string, CancelTrigger>()
	const labels = new Set<string>()
	const duplicates = new Set<string>()
	const cause = subject(eventKind, triggerSubject(t))
	const rewardTitles = new Map<string, { group: OptionGroup; id: number }>()
	const add = (
		group: OptionGroup,
		target: CancelTrigger,
		option: Omit<Option, 'value'>,
	) => {
		const value = triggerKey(target)
		if (targets.has(value)) return
		targets.set(value, target)
		if (labels.has(option.label)) duplicates.add(option.label)
		labels.add(option.label)
		group.options.push({
			value,
			icon: triggerIcon(target.eventKind),
			...option,
		})
	}

	for (const reward of rewards) {
		const reaction = rewardFires(t, reward, points)
		const source = grant(reward)
		if (!reaction && !matchesGrant(t, reward)) continue
		const event = triggerEventText(reward.trigger, nameOf?.(reward.trigger))
		const title = `Награда за событие «${event}»`
		const group: OptionGroup = { title, options: [] }
		for (const entry of reward.entries) {
			if (!entry.amount || !entry.name) continue
			const shared =
				entry.kind === 'points' && sharedPoint(points, entry.targetId)
			add(
				group,
				{
					eventKind: entryKind(entry),
					subjectId: entry.targetId,
					source,
					target: 'consequence',
					...(shared && { role: 'actor' }),
				},
				{
					label: actionLabel(entry),
					resource: { kind: entry.kind, id: entry.targetId },
				},
			)
		}
		if (reaction)
			add(
				group,
				{ ...source, source: cause, target: 'consequence' },
				{ label: wholeReward },
			)
		if (!group.options.length) continue
		const previous = rewardTitles.get(title)
		if (previous) {
			previous.group.title = `Награда №${previous.id} за событие «${event}»`
			group.title = `Награда №${reward.id} за событие «${event}»`
		} else rewardTitles.set(title, { group, id: reward.id })
		groups.push(group)
	}

	for (const perk of perks) {
		if (perk.deleted || !perk.ability || repeatsPerk(t, perk.id)) continue
		const group: OptionGroup = { title: perk.name, options: [] }
		for (const event of perk.ability.triggers) {
			if (
				!overlaps(event, t) ||
				!sameHolder(event, t, points) ||
				repeatsPerk(event, perk.id)
			)
				continue
			const charge = event.action === 'add_charge'
			add(
				group,
				{
					eventKind: charge ? 'perk_charge_added' : 'perk_charges_reset',
					subjectId: perk.id,
					source: cause,
					target: 'consequence',
				},
				{
					label: charge
						? chargeLabel(perk.ability, perk.name, nameOf)
						: `Сброс зарядов перка «${perk.name}»`,
					resource: { kind: 'perk', id: perk.id },
				},
			)
		}
		if (group.options.length) groups.push(group)
	}

	const self: CancelTrigger = {
		eventKind,
		target: 'self',
		...(t.role && { role: t.role }),
	}
	if (
		canIntercept(t) &&
		sameHolder(t, self, points) &&
		Object.hasOwn(directActions, eventKind)
	) {
		const group: OptionGroup = { title: 'Само действие', options: [] }
		add(group, self, { label: directActions[eventKind] })
		groups.push(group)
	}

	for (const group of groups) {
		for (const option of group.options) {
			if (option.label === wholeReward || duplicates.has(option.label))
				option.hint = group.title
		}
	}

	let value = 'none'
	let invalid = false
	if (cancel) {
		value = triggerKey({
			...cancel,
			target: isSelf(t, cancel) ? 'self' : 'consequence',
		})
		if (value === triggerKey({ ...t, cancel: undefined, target: 'self' }))
			value = triggerKey(self)
		if (!targets.has(value)) {
			// A narrower rule from the API must survive unrelated edits byte for byte.
			value = 'custom'
			invalid = invalidTarget(t, cancel, rewards, perks, points)
			groups[0].options.push({
				value,
				icon: triggerIcon(cancel.eventKind),
				label: invalid
					? 'Действие недоступно'
					: triggerEventText(cancel, nameOf?.(cancel)),
				disabled: invalid,
			})
		}
	}

	return {
		groups,
		value,
		invalid,
		select: (selected: string) =>
			selected === 'none'
				? undefined
				: selected === value
					? cancel
					: targets.get(selected),
	}
}

export function cancellationHint(
	t: EffectTrigger,
	rewards: RewardRule[],
	perks: CatalogEntry[],
	points: Points,
	nameOf?: NameOf,
) {
	if (!t.cancel) return ''
	const { groups, value, invalid } = cancellationPicker(
		t,
		rewards,
		perks,
		points,
		nameOf,
	)
	if (invalid) return 'Действие недоступно'
	const option = groups
		.flatMap((g) => g.options)
		.find((o) => o.value === value)!
	if (option.label === wholeReward) return 'Пропустить всю награду'
	const text = option.label
	return 'Пропустить ' + text[0].toLowerCase() + text.slice(1)
}
