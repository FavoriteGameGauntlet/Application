import assert from 'node:assert/strict'
import { test } from 'node:test'
import type {
	CatalogEntry,
	EffectTrigger,
	RewardRule,
} from '../api-facade/contracts'
import {
	cancellationPicker,
	cancelsReward,
	matchesTriggerKind,
	overlaps,
} from './triggerCancellation.ts'

const timer = { eventKind: 'timer_ended' }
const spin = {
	kind: 'points',
	targetId: 5,
	name: 'Прокруты',
	amount: 1,
} as const
const reward: RewardRule = { id: 8, trigger: timer, entries: [spin] }
const grant = { eventKind: 'reward_granted', subjectId: reward.id }
const prize = {
	eventKind: 'point_increased',
	subjectId: spin.targetId,
	source: grant,
}

function picker(
	t: EffectTrigger,
	rewards = [reward],
	perks: CatalogEntry[] = [],
) {
	return cancellationPicker(t, rewards, perks, [{ id: 9, isShared: true }])
}

function targets(p: ReturnType<typeof picker>) {
	return p.groups
		.flatMap((g) => g.options)
		.map((o) => p.select(o.value))
		.filter((c) => c !== undefined)
}

test('A timer can suppress just one kind of change in one reward', () => {
	const rule: RewardRule = {
		...reward,
		entries: [
			spin,
			spin,
			{ ...spin, amount: 0 },
			{ ...spin, targetId: 9, amount: -2, name: 'Общий счёт' },
			{ kind: 'item', targetId: 3, name: 'Аптечка', amount: 1 },
		],
	}
	const p = picker(timer, [rule])
	assert.deepEqual(targets(p), [
		{ ...prize, target: 'consequence' },
		{
			...prize,
			eventKind: 'point_decreased',
			target: 'consequence',
			subjectId: 9,
			role: 'actor',
		},
		{ ...prize, eventKind: 'item_added', target: 'consequence', subjectId: 3 },
		{ ...grant, source: timer, target: 'consequence' },
		{ ...timer, target: 'self' },
	])
	const t = { ...timer, cancel: prize }
	assert.ok(cancelsReward(t, rule))
	assert.ok(!cancelsReward(t, { ...rule, id: 99 }))
	assert.ok(!cancelsReward(t, { ...rule, entries: [] }))
	assert.ok(picker(t, []).invalid)
	assert.ok(picker(t, [{ ...rule, entries: [] }]).invalid)
})

test('The same event kind may cancel itself or an award with a different subject', () => {
	const cause = { eventKind: 'point_increased', pointTypeId: 4 }
	const rules = [{ ...reward, trigger: cause }]
	const choices = targets(picker(cause, rules))
	assert.ok(
		choices.some((c) => c.target === 'consequence' && c.subjectId === 5),
	)
	assert.ok(
		choices.some((c) => c.target === 'self' && c.eventKind === cause.eventKind),
	)
	for (const cancel of choices) {
		const p = picker({ ...cause, cancel }, rules)
		assert.ok(!p.invalid)
		assert.notEqual(p.value, 'custom')
		assert.deepEqual(p.select(p.value), cancel)
	}
})

test('Saved rules keep their implicit targets, alternative ID spellings and advanced filters', () => {
	for (const cancel of [
		timer,
		prize,
		{ eventKind: prize.eventKind, pointTypeId: 5, source: grant },
	]) {
		const p = picker({ ...timer, cancel })
		assert.ok(!p.invalid)
		assert.notEqual(p.value, 'custom')
		assert.equal(p.select(p.value), cancel)
		assert.equal(p.select('none'), undefined)
	}
	const custom = { ...prize, actorLogin: 'player', ancestor: timer }
	const p = picker({ ...timer, cancel: custom })
	assert.equal(p.value, 'custom')
	assert.ok(!p.invalid)
	assert.equal(p.select(p.value), custom)
})

test('A result can still trigger a reward but it cannot veto the original intent', () => {
	for (const trigger of [
		{ eventKind: 'item_limit_reached' },
		{
			eventKind: 'point_changed',
			actualChangeValue: { operator: 'gt', value: 0 },
		},
		{ eventKind: 'point_changed', finalValue: { operator: 'eq', value: 30 } },
	] as const) {
		const p = picker(trigger, [{ ...reward, trigger }])
		assert.ok(targets(p).length)
		assert.ok(targets(p).every((c) => c.target === 'consequence'))
		assert.ok(
			picker({ ...trigger, cancel: { eventKind: trigger.eventKind } }).invalid,
		)
	}
})

test('Perk consequences cancel the charge operation, including the last charge', () => {
	const perk: CatalogEntry = {
		id: 17,
		name: 'Бонус',
		description: '',
		deleted: false,
		ability: {
			applyMode: 'all',
			allowActionSkips: false,
			skipMissingRemovals: false,
			isManualChange: false,
			entries: [],
			uses: { max: 1, start: 0 },
			chargesMax: 1,
			triggers: [
				{ ...timer, action: 'add_charge' },
				{ ...timer, action: 'reset_charges' },
			],
		},
	}
	const cancel = {
		eventKind: 'perk_charge_added',
		subjectId: perk.id,
		source: timer,
	}
	const p = picker({ ...timer, cancel }, [], [perk])
	assert.equal(p.select(p.value), cancel)
	assert.deepEqual(
		targets(p).map((c) => c.eventKind),
		['perk_charge_added', 'perk_charges_reset', 'timer_ended'],
	)
	assert.ok(picker({ ...timer, cancel }).invalid)
	for (const source of [
		{ eventKind: 'perk_uses_changed', subjectId: perk.id },
		{ eventKind: 'perk_charge_completed', subjectId: perk.id },
	]) {
		const p = picker({ ...timer, ancestor: source }, [], [perk])
		assert.deepEqual(targets(p), [{ ...timer, target: 'self' }])
	}
	for (const kind of [
		'perk_charge_added',
		'perk_charge_completed',
		'perk_charges_changed',
		'perk_use_granted',
		'perk_uses_changed',
	]) {
		assert.ok(matchesTriggerKind(kind, 'perk_charge_completed'))
	}
	assert.ok(!matchesTriggerKind('perk_charge_completed', 'perk_charge_added'))
	assert.ok(
		!overlaps(
			{ eventKind: 'perk_charge_added' },
			{ eventKind: 'perk_charges_reset' },
		),
	)
})

test('A rule cannot reward an event caused by its own grant', () => {
	for (const trigger of [
		{ ...timer, source: grant },
		{ ...timer, ancestor: grant },
	]) {
		const rule = { ...reward, trigger }
		assert.deepEqual(targets(picker(timer, [rule])), [
			{ ...timer, target: 'self' },
		])
		assert.ok(!cancelsReward({ ...timer, cancel: prize }, rule))
	}
})

test('A source filter on reward_granted must match the current rule', () => {
	const fromTimer = { ...grant, source: timer }
	const edited = { ...reward, trigger: { eventKind: 'game_ended' } }
	for (const t of [
		{ ...timer, cancel: fromTimer },
		{ ...fromTimer, cancel: grant },
		{ ...fromTimer, cancel: prize },
	]) {
		assert.ok(cancelsReward(t, reward))
		assert.ok(!cancelsReward(t, edited))
	}
	assert.ok(picker({ ...timer, cancel: fromTimer }, [edited]).invalid)
	assert.deepEqual(targets(picker(fromTimer, [edited])), [
		{ eventKind: 'reward_granted', target: 'self' },
	])
})

test('Shared points have an actor but no affected player, even under a wildcard', () => {
	const any = { eventKind: 'point_increased' }
	const shared = { ...any, subjectId: 9, role: 'actor' } as const
	const rule = { ...reward, trigger: shared }
	assert.deepEqual(targets(picker(any, [rule])), [{ ...any, target: 'self' }])
	assert.ok(
		targets(picker(shared, [rule])).some(
			(c) => c.source?.subjectId === reward.id,
		),
	)
	assert.ok(
		!cancelsReward(
			{ ...any, cancel: { ...prize, target: 'consequence' } },
			rule,
			[{ id: 9, isShared: true }],
		),
	)
})

test('The picker excludes incompatible resource, direction, outcome and holder', () => {
	const point = { eventKind: 'point_changed', pointTypeId: 5 }
	assert.ok(overlaps(point, prize))
	assert.ok(!overlaps({ ...point, eventKind: 'point_decreased' }, prize))
	assert.ok(!overlaps({ ...point, pointTypeId: 9 }, prize))
	assert.ok(
		!overlaps(
			{ eventKind: 'game_ended', gameEndState: 'completed' },
			{ eventKind: 'game_ended', gameEndState: 'rerolled' },
		),
	)
	const transfer = { eventKind: 'item_transferred' }
	const receiver = { ...transfer, role: 'receiver' } as const
	assert.deepEqual(
		targets(picker(receiver, [{ ...reward, trigger: transfer }])),
		[{ ...receiver, target: 'self' }],
	)
})
