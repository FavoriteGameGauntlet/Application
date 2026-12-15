import type { UserItem } from '../api-facade/contracts'

/** how many copies of the item the user holds */
export const countItems = (items: UserItem[], itemId: number) =>
	items.filter((i) => i.itemId === itemId).length

/** Keep the inventory order within each group so the numbers match the item picker. */
export const groupItems = (items: UserItem[]) => {
	const groups = new Map<
		number,
		{ itemId: number; name: string; copies: UserItem[] }
	>()

	for (const item of items) {
		const group = groups.get(item.itemId)
		if (group) group.copies.push(item)
		else
			groups.set(item.itemId, {
				itemId: item.itemId,
				name: item.name,
				copies: [item],
			})
	}

	return [...groups.values()]
}
