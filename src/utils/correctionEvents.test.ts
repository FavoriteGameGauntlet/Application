import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { JournalEntry } from '../api-facade/contracts'
import { correctionEvents } from './correctionEvents.ts'

const event = (id: number, parent?: JournalEntry['parent']): JournalEntry => ({
	id,
	parent,
	createdDate: '2026-04-04T11:00:00Z',
	actorLogin: 'player',
	eventKind: 'manual_granted',
})
const chain = [
	event(1),
	event(2, { kind: 'cause', eventId: 1 }),
	event(3, { kind: 'cause', eventId: 1 }),
	event(4, { kind: 'cause', eventId: 2 }),
	event(5, { kind: 'correction', eventId: 2 }),
	event(6, { kind: 'cause', eventId: 5 }),
	event(7, { kind: 'cause' }),
	event(8, { kind: 'cause', eventId: 4 }),
]
test('A selected branch includes late results but no ancestors, siblings or corrections', () => {
	assert.deepEqual(
		correctionEvents(chain, 2).map((e) => e.id),
		[2, 4, 8],
	)
})
test('A correction can itself be the source', () => {
	assert.deepEqual(
		correctionEvents(chain, 5).map((e) => e.id),
		[5, 6],
	)
})
test('A hidden link cannot attach an unrelated event or reconstruct a missing source', () => {
	assert.deepEqual(
		correctionEvents(chain, 1).map((e) => e.id),
		[1, 2, 3, 4, 8],
	)
	assert.deepEqual(correctionEvents(chain, 9), [])
	assert.deepEqual(
		correctionEvents(chain, 7).map((e) => e.id),
		[7],
	)
})
