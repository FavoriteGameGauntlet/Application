import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wishlistEntryActions } from './wishlist.ts'
import { wheelMinimumCode, wheelMinimumReason } from './wheelMinimum.ts'

test('Members can rename only their own entries and can remove entries from either list', () => {
	for (const ownList of [true, false]) {
		for (const renameAllowed of [true, false]) {
			for (const removeAllowed of [true, false]) {
				assert.deepEqual(
					wishlistEntryActions({
						ownList,
						admin: false,
						readOnly: false,
						renameAllowed,
						removeAllowed,
					}),
					{ rename: ownList && renameAllowed, remove: removeAllowed },
				)
			}
		}
	}
})

test('Admins can manage either list while the party accepts writes', () => {
	for (const ownList of [true, false]) {
		assert.deepEqual(
			wishlistEntryActions({
				ownList,
				admin: true,
				readOnly: false,
				renameAllowed: false,
				removeAllowed: false,
			}),
			{ rename: true, remove: true },
		)
		for (const admin of [true, false])
			assert.deepEqual(
				wishlistEntryActions({
					ownList,
					admin,
					readOnly: true,
					renameAllowed: true,
					removeAllowed: true,
				}),
				{ rename: false, remove: false },
			)
	}
})

test('Each wheel source uses its own minimum', () => {
	assert.equal(wheelMinimumCode.games, 'WheelMinimumGamesForSpin')
	assert.equal(wheelMinimumCode.changes, 'WheelMinimumChangesForSpin')
	assert.equal(wheelMinimumCode.wishlist, 'WishlistMinimumGames')
})

test('The minimum accepts the exact threshold and rejects fewer available entries', () => {
	assert.equal(wheelMinimumReason(4, 3), undefined)
	assert.equal(wheelMinimumReason(3, 3), undefined)
	assert.ok(wheelMinimumReason(2, 3))
	assert.equal(wheelMinimumReason(2, 2), undefined)
})
