<script setup lang="ts">
import { usePageState } from '../../../composables/usePageState'
import { withAll } from '../../../components/filterOptions'
import { Temporal } from '@js-temporal/polyfill'
import { computed, ref, watch } from 'vue'
import type {
	CatalogOption,
	JournalQuery,
	ResourceKind,
	ResourceRef,
} from '../../../api-facade/contracts'
import FilterPanel from '../../../components/FilterPanel.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import { interfacePages } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import { startOfDayIso } from '../../../utils/calendar'
import { historyKindGroups } from '../../../utils/historyEvent'
import UiPeriodCalendar from '../../../components/ui/UiPeriodCalendar.vue'

const { user } = defineProps<{ user?: string }>()
const emit = defineEmits<{ change: [query: JournalQuery] }>()
const members = useMembersStore()
const resources = useResourcesStore()
const toast = useToastStore()
const empty = {
	user: '',
	resource: '' as ResourceRef['kind'] | '',
	id: '',
	event: '',
	from: '',
	to: '',
}
const filters = usePageState('filters', { ...empty }).value
if (user) Object.assign(filters, empty, { user })
else if (
	filters.user &&
	!members.userOptions.some((o) => o.value === filters.user)
)
	filters.user = ''

const eventGroups = [
	{ options: [{ value: '', label: 'Все' }] },
	...historyKindGroups,
]
const resourceOptions = [
	{ value: 'points', label: 'Очки' },
	{ value: 'item', label: 'Предметы' },
	{ value: 'perk', label: 'Перки' },
	{ value: 'effect', label: 'Эффекты' },
]
const catalogKinds = {
	item: 'items',
	perk: 'perks',
	effect: 'effects',
} as const satisfies Record<string, ResourceKind>
const catalog = ref<CatalogOption[]>([])
const names = computed(() =>
	(filters.resource === 'points'
		? resources.visiblePointTypes
		: catalog.value
	).map(({ id, name }) => ({
		value: String(id),
		label: name,
		resource: filters.resource ? { kind: filters.resource, id } : undefined,
	})),
)
watch(
	() => resources.visiblePointIds,
	(ids) => {
		if (
			filters.resource === 'points' &&
			filters.id &&
			!ids.has(Number(filters.id))
		)
			filters.id = ''
	},
	{ immediate: true },
)
const hasExtraFilters = computed(() =>
	Boolean(filters.resource || filters.id || filters.from || filters.to),
)
const changed = computed(() => Object.values(filters).some(Boolean))
watch(
	() => user,
	(value) => {
		filters.user = value ?? ''
	},
)
watch(
	() => filters.resource,
	async (kind, previous, onCleanup) => {
		if (previous !== undefined) filters.id = ''
		catalog.value = []
		if (!kind || kind === 'points') return
		let active = true
		onCleanup(() => {
			active = false
		})
		try {
			const entries = await resources.loadCatalog(catalogKinds[kind])
			if (active) {
				catalog.value = entries
				if (filters.id && !entries.some((e) => String(e.id) === filters.id))
					filters.id = ''
			}
		} catch (e) {
			if (active) toast.error(e)
		}
	},
	{ flush: 'sync', immediate: true },
)
watch(
	(): JournalQuery => ({
		user: filters.user || undefined,
		resource: filters.resource
			? {
					kind: filters.resource,
					id: filters.id ? Number(filters.id) : undefined,
				}
			: undefined,
		sourceEventKinds: filters.event ? [filters.event] : undefined,
		from: filters.from ? startOfDayIso(filters.from) : undefined,
		to: filters.to
			? startOfDayIso(
					Temporal.PlainDate.from(filters.to).add({ days: 1 }).toString(),
				)
			: undefined,
	}),
	(query) => emit('change', query),
	{ immediate: true },
)
</script>
<template>
	<FilterPanel
		:filters-active="changed"
		:extra-active="hasExtraFilters"
		@reset="Object.assign(filters, empty)"
		:aria-label="interfacePages.history.children.filters.label"
	>
		<UiPicker
			v-model="filters.user"
			label="Игрок"
			:options="withAll('Все', members.userOptions)"
		/>
		<UiPicker
			v-model="filters.event"
			label="Вид события"
			:groups="eventGroups"
		/>
		<template #extra>
			<UiPicker
				v-model="filters.resource"
				label="Ресурс"
				:options="withAll('Все ресурсы', resourceOptions)"
			/>
			<UiPicker
				v-model="filters.id"
				label="Название ресурса"
				:options="withAll('Все названия', names)"
				:disabled="!filters.resource"
			/>
			<UiPeriodCalendar
				v-model:start="filters.from"
				v-model:end="filters.to"
				:max-start="filters.to"
				optional-start
			/>
		</template>
	</FilterPanel>
</template>
