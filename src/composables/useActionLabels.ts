import type { ResourceActionRow } from '../api-facade/contracts'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { withPointUnit } from '../utils/formatResource'

export function useActionLabels() {
	const store = useAdminCatalogStore()
	const resources = useResourcesStore()
	return (row: ResourceActionRow) => {
		const resourceName = store.targets[row.resourceType].find(
			(t) => t.id === row.resourceId,
		)?.name
		return withPointUnit({ ...row, resourceName }, resources.pointTypes)
	}
}
