import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { EffectEndPlan, EffectTrigger } from '../api-facade/contracts'
import { fromEndPlan } from '../api-facade/http/triggers.ts'
import { triggerKey } from './eventTrigger.ts'
import {
	changeEvent,
	changeSubject,
	eventProblems,
	planProblems,
} from './triggerDraft.ts'

const catalog = {
	loading: { value: false },
	failed: { value: false },
	available: () => true,
	picker: () => ({ invalid: false }),
}
const points = {
	eventKind: 'point_increased',
	pointTypeId: 7,
	pointTypeName: 'Опыт',
}
const timer = { eventKind: 'timer_ended' }
const skip: EffectTrigger = {
	...timer,
	cancel: {
		eventKind: 'point_increased',
		subjectId: 7,
		target: 'consequence',
		source: { eventKind: 'reward_granted', subjectId: 3 },
	},
}

test('Switching the point direction keeps its selector, switching families clears it', () => {
	const shared = changeSubject(points, '8', true)
	assert.deepEqual(shared, {
		eventKind: points.eventKind,
		subjectId: 8,
		role: 'actor',
	})
	assert.deepEqual(changeEvent(shared, 'point_decreased'), {
		...shared,
		eventKind: 'point_decreased',
	})
	assert.deepEqual(changeEvent(shared, timer.eventKind), timer)
	assert.deepEqual(changeEvent(skip, 'game_ended'), { eventKind: 'game_ended' })
	assert.equal(points.pointTypeId, 7)
})

test('Aliases and default roles compare equally without merging different resources or actions', () => {
	const same = {
		eventKind: points.eventKind,
		subjectId: 7,
		role: 'affected',
	} as const
	assert.equal(triggerKey(points), triggerKey(same))
	assert.deepEqual(
		eventProblems(
			[
				{ ...points, action: 'add_charge' },
				{ ...points, action: 'reset_charges' },
				{ ...same, subjectId: 8, action: 'add_charge' },
				{ ...same, action: 'add_charge' },
			],
			catalog,
		).map((p) => p.row),
		[3],
	)
})

test('Duplicates are local to the same group and include the threshold and skipped action', () => {
	const count = { eventCount: 1, triggers: [timer] }
	const plan: EffectEndPlan = {
		mode: 'all',
		rules: [
			count,
			{ ...count, eventCount: 2 },
			{ ...count, triggers: [skip] },
			{
				mode: 'any',
				rules: [
					count,
					{ ...count, triggers: [points] },
					{
						...count,
						triggers: [{ eventKind: points.eventKind, subjectId: 7 }],
					},
				],
			},
		],
	}
	assert.deepEqual(
		planProblems(plan, catalog).map((p) => [p.group, p.row, p.control]),
		[[3, 2, 'event']],
	)
})

test('Validation identifies the inner page and the failing alternative of a shared counter', () => {
	const plan: EffectEndPlan = {
		mode: 'any',
		rules: [
			{
				mode: 'all',
				rules: [
					{ durationInSeconds: 0 },
					{ eventCount: 2 ** 31, triggers: [points, skip] },
				],
			},
			{ mode: 'any', rules: [] },
		],
	}
	const problems = planProblems(plan, {
		...catalog,
		available: (t) => t.eventKind !== points.eventKind,
		picker: () => ({ invalid: true }),
	})
	assert.deepEqual(
		problems.map((p) => [p.group, p.row, p.control, p.alternative]),
		[
			[0, 0, 'duration', undefined],
			[0, 1, 'subject', 0],
			[0, 1, 'skip', 1],
			[0, 1, 'count', undefined],
			[undefined, 1, undefined, undefined],
		],
	)
})

test('An edited plan preserves ids and detailed selectors. A new copy omits ids and catalogue labels', () => {
	const event = { ...points, actorLogin: 'player', ancestor: timer }
	const plan: EffectEndPlan = {
		mode: 'any',
		rules: [
			{ id: 5, durationInSeconds: 90 },
			{
				name: 'Группа',
				mode: 'all',
				rules: [{ id: 7, eventCount: 3, triggers: [skip, event] }],
			},
		],
	}
	const json = (updating: boolean) =>
		JSON.parse(JSON.stringify(fromEndPlan(plan, updating)))
	const updated = json(true)
	assert.deepEqual(updated, {
		mode: 'any',
		rules: [
			plan.rules[0],
			{
				name: 'Группа',
				mode: 'all',
				rules: [
					{
						id: 7,
						eventCount: 3,
						triggers: [
							skip,
							{
								eventKind: points.eventKind,
								pointTypeId: 7,
								actorLogin: 'player',
								ancestor: timer,
							},
						],
					},
				],
			},
		],
	})
	const copy = json(false)
	assert.equal('id' in copy.rules[0], false)
	assert.equal('id' in copy.rules[1].rules[0], false)
	assert.deepEqual(
		copy.rules[1].rules[0].triggers,
		json(true).rules[1].rules[0].triggers,
	)
})
