export function wishlistEntryActions(rules: {
	ownList: boolean
	admin: boolean
	readOnly: boolean
	renameAllowed: boolean
	removeAllowed: boolean
}) {
	return {
		rename:
			!rules.readOnly &&
			(rules.admin || (rules.ownList && rules.renameAllowed)),
		remove: !rules.readOnly && (rules.admin || rules.removeAllowed),
	}
}
