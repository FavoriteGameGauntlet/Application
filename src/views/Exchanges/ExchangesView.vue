<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import FilterPanel from '../../components/FilterPanel.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import { interfacePages } from '../../interface/application'
import { useExchangesStore } from '../../stores/exchangesStore'
import { useJournalStore } from '../../stores/journalStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { formatResource } from '../../utils/formatResource'
import ExchangeDetails from './components/ExchangeDetails.vue'
import exchangesHeaderUrl from './exchanges-header.svg?no-inline'

const location = interfacePages.exchanges
const exchanges = useExchangesStore()
const resources = useResourcesStore()
const journal = useJournalStore()
const availability = ref('all')
const query = ref('')
const selectedId = ref<number>()
const choices = useTemplateRef<InstanceType<typeof UiScrollArea>>('choices')
const filters = [
	{ value: 'all', label: 'Все' },
	{ value: 'available', label: 'Доступные' },
	{ value: 'unavailable', label: 'Недоступные' },
]
const offers = computed(() => {
	const text = query.value.trim().toLowerCase()
	return exchanges.list.filter((offer) => {
		if (
			availability.value !== 'all' &&
			offer.available !== (availability.value === 'available')
		)
			return false
		if (!text) return true
		return [
			offer.name,
			offer.description,
			...[...offer.sourceEntries, ...offer.targetEntries].map((entry) =>
				formatResource(entry, resources.pointTypes),
			),
		].some((value) => value.toLowerCase().includes(text))
	})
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
	query.value = ''
	selectedId.value = undefined
}

watch(
	() => journal.revision,
	() => exchanges.load(),
	{ immediate: true },
)
watch([availability, query], () => {
	selectedId.value = current.value?.id
	choices.value?.el?.scrollTo(0, 0)
})
watch(
	[availability, query, () => current.value?.id, () => exchanges.loading],
	() => {
		choices.value?.el
			?.querySelector('[aria-pressed=true]')
			?.scrollIntoView({ block: 'nearest' })
	},
	{ flush: 'post' },
)
</script>

<template>
	<div class="exchanges">
		<UiPageHeader :location :motif="`${exchangesHeaderUrl}#exchanges-header`" />
		<FilterPanel
			v-model:query="query"
			search-label="Поиск обменов"
			:aria-label="location.children.filters.label"
		>
			<UiPicker v-model="availability" label="Доступность" :options="filters" />
		</FilterPanel>
		<div
			class="layout"
			:class="{
				'layout--empty': !current,
			}"
		>
			<section class="card list">
				<UiTableHeader
					class="list__header"
					:title="location.children.list.label"
					:count="current ? offers.length : 0"
					count-label="Количество обменов"
					live-count
				/>
				<div v-if="!current" class="empty" role="status">
					{{ empty }}
					<UiButton
						v-if="exchanges.failed"
						size="sm"
						variant="outline"
						@click="exchanges.load()"
						>Повторить загрузку</UiButton
					>
					<UiButton
						v-else-if="!exchanges.loading && exchanges.list.length"
						size="sm"
						variant="outline"
						@click="reset"
						>Сбросить фильтры</UiButton
					>
				</div>
				<UiScrollArea
					v-else
					ref="choices"
					class="choices"
					aria-label="Выбор обмена"
					role="group"
				>
					<button
						v-for="offer in offers"
						:key="offer.id"
						class="row"
						:class="{ 'row--on': offer.id === current.id }"
						type="button"
						:aria-pressed="offer.id === current.id"
						@click="selectedId = offer.id"
					>
						<span class="row__name">{{ offer.name }}</span>
						<span v-if="!offer.available" class="row__icons"
							><UiIcon name="lock" :size="15" /><span class="sr-status"
								>Недоступно</span
							></span
						>
					</button>
				</UiScrollArea>
			</section>
			<ExchangeDetails
				v-if="current"
				:key="current.id"
				class="card"
				:offer="current"
			/>
		</div>
	</div>
</template>

<style scoped>
.card {
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.list {
	display: flex;
	min-width: 0;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
}

.list__header {
	white-space: nowrap;
}

.exchanges {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: 0;
	min-height: 0;
	gap: var(--space-4);
	container-type: inline-size;
}

.layout {
	display: grid;
	grid-template-columns: 340px minmax(0, 1fr);
	gap: var(--space-5);
	min-height: 0;
	flex: 1;
}
.choices {
	flex: 1;
}

.row {
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	gap: 12px;
	align-items: center;
	width: 100%;
	padding: 14px 16px 14px 20px;
	font: inherit;
	color: inherit;
	text-align: left;
	background: transparent;
	border: 0;
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
}

.row:hover,
.row--on {
	background: var(--surface-sunken);
}

.row--on::before {
	content: '';
	position: absolute;
	top: 14px;
	bottom: 14px;
	left: 0;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}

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
.row:focus-visible {
	outline-offset: -3px;
}
@container (max-width:940px) {
	.layout {
		grid-template-columns: minmax(min-content, 31%) minmax(0, 1fr);
		gap: 16px;
	}
}
.layout--empty {
	grid-template-columns: 1fr;
}
.empty {
	display: flex;
	flex: 1;
	align-items: center;
	justify-content: center;
	flex-direction: column;
	gap: var(--space-3);
	color: var(--text-muted);
}
</style>
