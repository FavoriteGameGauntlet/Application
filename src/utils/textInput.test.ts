import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	nameMaxLength,
	memberDisplayNameMaxLength,
} from '../constants/nameLimits.ts'
import { descriptionField } from '../components/formDialog.ts'
import { characterCount, limitTextInput } from './textInput.ts'

for (const limit of [
	nameMaxLength,
	memberDisplayNameMaxLength,
	descriptionField.maxLength,
]) {
	test(`accepts ${limit} code points and drops the next one`, () => {
		const full = '🎮'.repeat(limit)
		assert.equal(limitTextInput(full, full.length, limit), undefined)
		assert.deepEqual(limitTextInput(full + 'Я', full.length + 1, limit), {
			value: full,
			caret: full.length,
		})
	})

	test(`keeps both sides of a paste into text limited to ${limit}`, () => {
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

test('counts line breaks and emoji in a multiline description', () => {
	const limit = descriptionField.maxLength
	const prefix = 'я'.repeat(limit - 2)
	const full = prefix + '\n🎮'
	assert.equal(characterCount(full), limit)
	assert.equal(limitTextInput(full, full.length, limit), undefined)
	assert.deepEqual(
		limitTextInput(prefix + '\n🎲🎮', prefix.length + 3, limit),
		{
			value: full,
			caret: prefix.length + 1,
		},
	)
})

test('an existing overlong description can shrink without losing other text', () => {
	const limit = descriptionField.maxLength
	const old = 'а'.repeat(limit) + '🎲🎮я'
	const shorter = old.slice(1)
	assert.equal(limitTextInput(shorter, 0, limit, old), undefined)
	assert.deepEqual(limitTextInput('X' + shorter, 1, limit, shorter), {
		value: shorter,
		caret: 0,
	})
})
