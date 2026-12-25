import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { effectSummary } from './effectCondition.ts'
import { triggerEventGroups, triggerIcon } from './eventTrigger.ts'

test('Each event has distinct artwork in the picker and its summary', () => {
	const artwork = new Set<string>()
	for (const { options } of triggerEventGroups) {
		for (const { value, icon } of options) {
			assert.equal(icon, triggerIcon(value))
			assert.match(icon, /^trigger-/)
			const svg = readFileSync(
				new URL('../assets/icons/' + icon + '.svg', import.meta.url),
				'utf8',
			)
			assert.ok(!artwork.has(svg), value)
			artwork.add(svg)
		}
	}
})

test('A timer event is separate from the effect duration and a group of conditions', () => {
	const duration = { durationInSeconds: 30 }
	const timer = { eventCount: 2, triggers: [{ eventKind: 'timer_ended' }] }
	const time = effectSummary({ mode: 'all', rules: [duration] })
	const event = effectSummary({ mode: 'all', rules: [timer] })
	const group = effectSummary({ mode: 'all', rules: [duration, timer] })
	assert.equal(event.icon, triggerIcon('timer_ended'))
	assert.notEqual(event.icon, time.icon)
	assert.equal(group.icon, 'trigger-group')
	assert.equal(triggerIcon('unknown'), 'trigger-event')
})
