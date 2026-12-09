import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	nameMaxLength,
	memberDisplayNameMaxLength,
} from '../constants/nameLimits.ts'
import { limitTextInput } from './textInput.ts'

for (const limit of [nameMaxLength, memberDisplayNameMaxLength]) {
	test(`accepts ${limit} code points and drops the next one`, () => {
		const full = '🎮'.repeat(limit)
		assert.equal(limitTextInput(full, full.length, limit), undefined)
		assert.deepEqual(limitTextInput(full + 'Я', full.length + 1, limit), {
			value: full,
			caret: full.length,
		})
	})

	test(`keeps both sides of a paste into a name limited to ${limit}`, () => {
		const prefix = 'а'.repeat(limit - 3)
		const suffix = '🎲я'
		const pasted = '🎮🎮'
		const caret = prefix.length + pasted.length
		assert.deepEqual(limitTextInput(prefix + pasted + suffix, caret, limit), {
			value: prefix + '🎮' + suffix,
			caret: prefix.length + '🎮'.length,
		})
	})
}

test('typing inside a full name keeps the following text', () => {
	assert.deepEqual(limitTextInput('аxбв', 2, 3), { value: 'абв', caret: 1 })
})
