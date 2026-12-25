import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	previewPlan,
	previewStart,
	previewStatus,
	previewStep,
	type PreviewSettings,
} from './triggerPreview.ts'

const timer = { eventKind: 'timer_ended' }
const spin = {
	kind: 'points',
	targetId: 5,
	name: 'Прокруты',
	amount: 1,
} as const
const base: PreviewSettings = {
	plan: previewPlan(),
	perks: [],
	rewards: [],
	points: [{ id: 5, startValue: 0, minimum: 0, maximum: 1, isShared: false }],
}

test('Finishing an any group leaves the other conditions in the plan active', () => {
	const rule = { eventCount: 1, triggers: [timer] }
	const plan = previewPlan({
		mode: 'all',
		rules: [
			{ mode: 'any', rules: [rule, { durationInSeconds: 60 }] },
			{ durationInSeconds: 120 },
		],
	})
	const s = previewStep({ ...base, plan }, previewStart(), timer)
	assert.deepEqual(
		previewStatus(plan, s).progress.map((p) => p.active),
		[false, false, true],
	)
	assert.equal(previewStatus(plan, { ...s, elapsed: 120 }).done, true)
	assert.equal('id' in rule, false)
})

test('One cancellation covers both parts of the same reward, even on the last use', () => {
	const cancel = {
		eventKind: 'point_increased',
		subjectId: 5,
		source: { eventKind: 'reward_granted', subjectId: 7 },
	}
	const plan = previewPlan({
		mode: 'any',
		rules: [{ eventCount: 1, triggers: [{ ...timer, cancel }] }],
	})
	const settings = {
		...base,
		plan,
		rewards: [{ id: 7, trigger: timer, entries: [spin, spin] }],
	}
	const start = previewStart()
	const first = previewStep(settings, start, timer)
	assert.deepEqual(
		first.rows.map((r) => r.skipped),
		[true, true],
	)
	assert.deepEqual(first.counts, { 1: 1 })
	assert.deepEqual(start, previewStart())
	const next = previewStep(settings, first, timer)
	assert.deepEqual(
		next.rows.map((r) => r.after - r.before),
		[1, 0],
	)
})

test('A debit at the lower bound changes no points and spends no cancellation', () => {
	const debit = { eventKind: 'point_decreased', pointTypeId: 5 }
	const plan = previewPlan({
		mode: 'all',
		rules: [
			{ eventCount: 1, triggers: [{ ...debit, cancel: debit }] },
			{ eventCount: 1, triggers: [{ eventKind: 'point_changed' }] },
			{ eventCount: 1, triggers: [debit] },
		],
	})
	const s = previewStep({ ...base, plan }, previewStart(), debit, {
		...spin,
		amount: -1,
	})
	assert.equal(s.rows[0].skipped, false)
	assert.deepEqual(s.counts, { 2: 1 })
})

test('Resetting a charge delays the next use and a full perk stops charging', () => {
	const reset = { eventKind: 'game_started' }
	const ability: PreviewSettings['ability'] = {
		chargesMax: 2,
		uses: { start: 0, max: 1 },
		triggers: [
			{ ...timer, action: 'add_charge' },
			{ ...reset, action: 'reset_charges' },
		],
	}
	const settings = { ...base, ability }
	const first = previewStep(settings, previewStart(), timer)
	assert.equal(previewStep(settings, first, reset).rows[0].after, 0)
	const second = previewStep(settings, first, timer)
	assert.deepEqual(
		second.rows.map((r) => r.after),
		[0, 1],
	)
	assert.deepEqual(
		previewStep(settings, second, timer).rows.map((r) => r.after),
		[0, 1],
	)
})
