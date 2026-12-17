import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { CatalogEntry, Condition } from '../../../api-facade/contracts'
import { useAdminCatalogStore } from '../../../stores/adminCatalogStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import { LoadingStatus, makeLoadingState } from '../../../utils/loadingState'

export function useConditionList(includeDeletedPerks: boolean) {
	const conditions = useConditionsStore()
	const grants = useConditionalGrantsStore()
	const resources = useResourcesStore()
	const catalog = useAdminCatalogStore()
	const route = useRoute()
	const router = useRouter()
	const loading = makeLoadingState()
	const query = ref('')
	const scope = ref('')
	const perks = ref<CatalogEntry[]>([])
	const filterId = computed(() => {
		const id = Number(route.query.condition)
		return Number.isInteger(id) && id > 0 ? id : undefined
	})
	function clearCondition() {
		if (filterId.value) {
			const query = { ...route.query }
			delete query.condition
			void router.replace({ query })
		}
	}
	function clearFilters() {
		scope.value = ''
		clearCondition()
	}
	const conditionOf = (id: number) => conditions.list.find((c) => c.id === id)
	const filterTag = computed(() =>
		loading.isLoaded.value && filterId.value
			? 'Условие: ' + (conditionOf(filterId.value)?.name ?? 'удалено')
			: undefined,
	)
	const pointName = (c?: Condition) =>
		resources.pointTypes.find((p) => p.id === c?.pointTypeId)?.name ??
		'Тип очков удалён'
	const perkName = (id: number) =>
		perks.value.find((p) => p.id === id)?.name ?? 'Перк удалён'

	async function readOptions() {
		const [list] = await Promise.all([
			catalog.fetchCatalog('perks', includeDeletedPerks),
			resources.loadPointTypes(),
			conditions.load(),
			grants.load(),
		])
		perks.value = list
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
		loading,
		query,
		scope,
		filterId,
		filterTag,
		clearCondition,
		clearFilters,
		perks,
		pointName,
		perkName,
		conditionOf,
		load,
		readOptions,
	}
}
