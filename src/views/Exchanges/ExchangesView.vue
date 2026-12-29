<script setup lang="ts">
import { compareNames } from '../../utils/alphabetical'
import { usePageState } from '../../composables/usePageState'
import { computed, watch } from 'vue'
import FilterPanel from '../../components/FilterPanel.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import ChoiceList from '../../components/ChoiceList.vue'
import { interfacePages } from '../../interface/application'
import { useExchangesStore } from '../../stores/exchangesStore'
import { useJournalStore } from '../../stores/journalStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import {
	exchangeChange,
	changeText,
	normalizeChangeSearch,
} from '../../utils/formatResource'
import ExchangeDetails from './components/ExchangeDetails.vue'
import exchangesHeaderUrl from './exchanges-header.svg?no-inline'

const location = interfacePages.exchanges
const exchanges = useExchangesStore()
const resources = useResourcesStore()
const journal = useJournalStore()
const availability = usePageState('availability', 'all')
const query = usePageState('query', '')
const selectedId = usePageState<number>('selectedId')
const filters = [
	{ value: 'all', label: 'Все', pinned: true },
	{ value: 'available', label: 'Доступные' },
	{ value: 'unavailable', label: 'Недоступные' },
]
const offers = computed(() => {
	const text = normalizeChangeSearch(query.value)
	return exchanges.list
		.filter((offer) => {
			if (
				availability.value !== 'all' &&
				offer.available !== (availability.value === 'available')
			)
				return false
			if (!text) return true
			return [
				offer.name,
				offer.description,
				...[...offer.sourceEntries, ...offer.targetEntries].flatMap((r) =>
					r.choice ? [r.choice.groupName, r.choice.optionName] : [],
				),
				...offer.sourceEntries.map((e) =>
					changeText(exchangeChange(e, resources.pointTypes)),
				),
				...offer.targetEntries.map((e) =>
					changeText(exchangeChange(e, resources.pointTypes)),
				),
			].some((value) => normalizeChangeSearch(value).includes(text))
		})
		.sort(compareNames)
})
const current = computed(() => {
	if (exchanges.loading || exchanges.failed) return
	return (
		offers.value.find((offer) => offer.id === selectedId.value) ??
		offers.value[0]
	)
})
const empty = computed(() => {
	if (exchanges.loading) return 'Загрузка…'
	if (exchanges.failed) return 'Не удалось загрузить обмены'
	return exchanges.list.length
		? 'Обмены не найдены'
		: 'В партии пока нет обменов'
})

function reset() {
	availability.value = 'all'
}

watch(
	() => journal.revision,
	() => exchanges.load(),
	{ immediate: true },
)
watch(
	[() => exchanges.loading, () => exchanges.failed, () => exchanges.list],
	([loading, failed, list]) => {
		if (
			!loading &&
			!failed &&
			selectedId.value != null &&
			!list.some((offer) => offer.id === selectedId.value)
		)
			selectedId.value = undefined
	},
)
watch([availability, query], () => {
	selectedId.value = current.value?.id
})
const listFilters = computed(() => [availability.value, query.value])
</script>

<template>
	<div class="choice-list">
		<UiPageHeader :location :motif="`${exchangesHeaderUrl}#exchanges-header`" />
		<FilterPanel
			v-model:query="query"
			:filters-active="availability !== 'all'"
			@reset="reset"
			search-label="Поиск обменов"
			:aria-label="location.children.filters.label"
		>
			<UiPicker v-model="availability" label="Доступность" :options="filters" />
		</FilterPanel>
		<ChoiceList
			:title="location.children.list.label"
			count-label="Количество обменов"
			list-label="Выбор обмена"
			:rows="offers"
			:current
			:empty
			:filters="listFilters"
			:failed="exchanges.failed"
			@select="selectedId = $event.id"
			@retry="exchanges.load()"
		>
			<template #default="{ row: offer }"
				><span class="row__name">{{ offer.name }}</span>
				<span v-if="!offer.available" class="row__icons"
					><UiIcon name="lock" :size="15" /><span class="sr-status"
						>Недоступно</span
					></span
				>
			</template>
			<template #details="{ current }">
				<ExchangeDetails :key="current.id" class="card" :offer="current" />
			</template>
		</ChoiceList>
	</div>
</template>

<style scoped src="../../styles/choiceList.css"></style>
<style scoped>
.row__name {
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}
.row__icons {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--text-muted);
}
.sr-status {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
</style>
