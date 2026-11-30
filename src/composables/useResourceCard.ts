import type {
	CatalogEntry,
	ItemEntryRow,
	ResourceRef,
} from '../api-facade/contracts'
import type { CatalogView } from '../components/catalogTable'
import { useResourcesStore } from '../stores/resourcesStore'

export type ResourceCard = { view: CatalogView; entry: CatalogEntry }

const resourceViews = {
	points: 'points',
	item: 'items',
	perk: 'perks',
	effect: 'effects',
} as const satisfies Record<ResourceRef['kind'], CatalogView>

/** The hover card of a point type, an item, a perk or an effect, once its catalogue is read. */
export const useResourceCard = () => {
	const resourcesStore = useResourcesStore()

	return (kind: ResourceRef['kind'], id: number): ResourceCard | undefined => {
		const view = resourceViews[kind]
		const found = resourcesStore.catalogEntryOf(view, id)

		if (!found) return undefined

		return { view: found.isShared ? 'shared' : view, entry: found }
	}
}

/** The resource an item entry changes; an action on a picked copy names none. */
export const resourceOfEntry = (
	row: ItemEntryRow,
): { kind: ResourceRef['kind']; id: number } | undefined => {
	if (row.targetId === undefined) return undefined
	if (row.kind === 'user-item' || row.kind === 'user-item-transfer') {
		return undefined
	}

	return { kind: row.kind, id: row.targetId }
}
