import { usePageState } from '../../../composables/usePageState'
import { computed, onMounted, ref, watch } from 'vue'
import { RouteName } from '../../../router/routeNames'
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
	const query = usePageState('query', '')
	const scope = usePageState('scope', '')
	const perks = ref<CatalogEntry[]>([])
	const filterId = usePageState<number>('condition')
	const name = route.name
	watch(
		() => route.query.condition,
		(value, previous) => {
			if (
				route.name !== name ||
				(value === undefined && previous === undefined)
			)
				return
			const id = Number(value)
			filterId.value = Number.isInteger(id) && id > 0 ? id : undefined
			if (filterId.value) {
				query.value = ''
				scope.value = ''
			}
		},
		{ immediate: true },
	)
	function clearCondition() {
		filterId.value = undefined
		if (route.query.condition !== undefined) {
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
		if (
			name === RouteName.AdminConditions &&
			scope.value &&
			!resources.pointTypes.some((p) => String(p.id) === scope.value)
		)
			scope.value = ''
		if (
			filterId.value &&
			!conditionOf(filterId.value) &&
			route.query.condition === undefined
		)
			filterId.value = undefined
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
