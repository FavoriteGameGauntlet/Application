<script setup lang="ts">
import { computed, ref, watch, shallowRef } from 'vue'
import { useRoute, type LocationQuery } from 'vue-router'
import type { PointType } from '../../../api-facade/contracts'
import { providePageTab } from '../../../composables/usePageState'
import { useJournalStore } from '../../../stores/journalStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import PointsDetails from './PointsDetails.vue'
import ResourceBrowser from './ResourceBrowser.vue'
import type { Column } from './resourceRows'

const { shared } = defineProps<{ shared: boolean }>()
const user = defineModel<string>('user', { required: true })
const store = useResourcesStore()
const journal = useJournalStore()
const route = useRoute()
// Apply the profile return link only once, even if a search temporarily hides the card.
const rankingLink = shallowRef<LocationQuery | undefined>(route.query)
const kind = shared ? 'shared' : 'points'
const scope = computed(() =>
	shared ? kind : JSON.stringify([user.value, kind]),
)
providePageTab(() => scope.value)
const retry = ref(0)
const failed = ref(false)
const loading = ref(true)
watch(
	[() => journal.revision, retry],
	async (_, __, onCleanup) => {
		let active = true
		onCleanup(() => {
			active = false
		})
		if (failed.value) loading.value = true
		failed.value = false
		try {
			if (shared) await store.loadSharedPoints()
			else await store.loadStandings()
		} catch (error) {
			if (!active) return
			failed.value = true
			useToastStore().error(error)
		} finally {
			if (active) loading.value = false
		}
	},
	{ immediate: true },
)

type Balance = PointType & { balance: number | null }
const rows = computed<Balance[]>(() => {
	const balances = shared
		? store.sharedPoints
		: store.standings.find((r) => r.user.login === user.value)?.points
	return (shared ? store.sharedTypes : store.personalTypes).map((type) => ({
		...type,
		balance: balances?.[type.id] ?? null,
	}))
})
const columns: Column<Balance>[] = [
	{ label: 'Название', direction: 'ascending', value: (r) => r.name },
	{ label: 'Значение', direction: 'descending', value: (r) => r.balance },
	{ label: 'Минимум', direction: 'ascending', value: (r) => r.minimum },
	{ label: 'Максимум', direction: 'ascending', value: (r) => r.maximum },
]
</script>
<template>
	<ResourceBrowser
		:key="scope"
		v-model:user="user"
		:kind
		:rows
		:columns
		:content="(row) => row"
		:initial-id="
			!shared && typeof route.query.pointType === 'string'
				? Number(route.query.pointType)
				: undefined
		"
		:show-all="route.query.all === '1'"
		:loading
		:failed
		:empty="shared ? 'В пати нет общих очков' : 'В пати пока нет типов очков'"
		@retry="retry++"
	>
		<template #default="{ row }">
			<PointsDetails
				:point="row"
				:balance="row.balance"
				:user
				:initial="rankingLink"
				@vue:mounted="rankingLink = undefined"
			/>
		</template>
	</ResourceBrowser>
</template>
