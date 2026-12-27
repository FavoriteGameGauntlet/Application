import { conditionUses, type ConditionUse } from './conditionUses'
import { usePageState } from '../../../composables/usePageState'
import { onMounted, ref } from 'vue'
import type { CatalogEntry, Condition } from '../../../api-facade/contracts'
import { useAdminCatalogStore } from '../../../stores/adminCatalogStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import { LoadingStatus, makeLoadingState } from '../../../utils/loadingState'

export function useConditionList(view: 'conditions' | 'grants') {
	const conditions = useConditionsStore()
	const grants = useConditionalGrantsStore()
	const resources = useResourcesStore()
	const catalog = useAdminCatalogStore()
	const loading = makeLoadingState()
	const query = usePageState('query', '')
	const scope = usePageState('scope', '')
	const uses = ref<Record<string, ConditionUse[]>>({})
	const perks = ref<CatalogEntry[]>([])
	const conditionOf = (id: number) => conditions.list.find((c) => c.id === id)
	const pointName = (c?: Condition) =>
		c && c.kind !== 'points'
			? { any: 'Все участники', online: 'Онлайн', offline: 'Офлайн' }[c.kind]
			: (resources.pointTypes.find((p) => p.id === c?.pointTypeId)?.name ??
				'Тип очков удалён')
	const perkName = (id: number) =>
		perks.value.find((p) => p.id === id)?.name ?? 'Перк удалён'

	async function readOptions() {
		const [list] = await Promise.all([
			catalog.fetchCatalog('perks', view === 'conditions'),
			resources.loadPointTypes(),
			conditions.load(),
			grants.load(),
		])
		if (view === 'conditions') uses.value = await conditionUses(list)
		perks.value = list
		if (
			view === 'conditions' &&
			scope.value &&
			!['any', 'online', 'offline'].includes(scope.value) &&
			!resources.pointTypes.some((p) => String(p.id) === scope.value)
		)
			scope.value = ''
		loading.status.value = LoadingStatus.LOADED
	}
	async function load() {
		loading.status.value = LoadingStatus.LOADING
		try {
			await readOptions()
		} catch (e) {
			loading.status.value = LoadingStatus.ERROR
			useToastStore().error(e)
		}
	}
	onMounted(load)
	return {
		uses,
		loading,
		query,
		scope,
		perks,
		pointName,
		perkName,
		conditionOf,
		load,
		readOptions,
	}
}
