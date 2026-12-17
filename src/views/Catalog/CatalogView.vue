<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { interfacePages, catalogInterface } from '../../interface/application'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiField from '../../components/ui/UiField.vue'
import FilterPanel from '../../components/FilterPanel.vue'
import CatalogDetails from './components/CatalogDetails.vue'
import motif from './catalog-header.svg?no-inline'
import { catalogViews } from '../../components/catalogTable'
import { quantity } from '../../utils/quantity'
import { effectThreshold } from '../../utils/effectCondition'
import {
	filters,
	period,
	matches,
	searchTerms,
	wheelEntries,
	price,
	summary,
	entryKey,
	type Tab,
	type Entry,
	type WheelKind,
} from './catalog'

import { useCatalogData } from './useCatalogData'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'

const resources = useResourcesStore()
const session = useSessionStore()
const tabs = [
	...catalogViews,
	{ value: 'wheel', label: catalogInterface.wheel.label },
]
const kinds = [
	{ value: 'changes', label: catalogInterface.wheel.children.changes.label },
	{ value: 'games', label: catalogInterface.wheel.children.games.label },
]
const view = ref<Tab>('points')
const kind = ref<WheelKind>('changes')
const wheel = computed(() => view.value === 'wheel')
const key = computed(() => (view.value === 'wheel' ? kind.value : view.value))
const title = computed(() =>
	view.value === 'wheel'
		? kind.value === 'games'
			? 'Игры'
			: 'Пункты колеса'
		: view.value === 'points'
			? 'Типы очков'
			: catalogInterface[view.value].label,
)
const query = ref('')
const picked = ref(['', ''])
const selected = ref<
	Partial<Record<Exclude<Tab, 'wheel'> | WheelKind, string>>
>({})
const choices = useTemplateRef<InstanceType<typeof UiScrollArea>>('choices')

const { catalog, index, state, incomplete, retry, wheelGroups } =
	useCatalogData(key)
watch(
	() => session.season?.id,
	() => {
		selected.value = {}
		reset()
	},
)
const groups = computed(() => wheelGroups.value[kind.value] ?? [])
const entries = computed<Entry[]>(() =>
	view.value === 'wheel'
		? wheelEntries(groups.value)
		: catalog.value[view.value],
)
const fields = computed(() =>
	filters(
		view.value,
		entries.value,
		resources.visiblePointTypes,
		groups.value,
		index.value,
	),
)
const active = computed(() => query.value.trim() || picked.value.some(Boolean))
function reset() {
	query.value = ''
	picked.value = ['', '']
}
const filtered = computed(() =>
	state.value
		? []
		: entries.value.filter((e) =>
				fields.value.every(
					(field, i) => !picked.value[i] || field.test(e, picked.value[i]),
				),
			),
)
const rows = computed(() =>
	filtered.value
		.filter(
			(e) =>
				!query.value.trim() ||
				matches(
					query.value,
					searchTerms(view.value, e, index.value, resources.visiblePointTypes),
				),
		)
		.map((entry) => ({ entry, id: entryKey(entry), brief: summary(entry) })),
)
const current = computed(
	() =>
		rows.value.find((row) => row.id === selected.value[key.value]) ??
		rows.value[0],
)
const emptyGroup = computed(() =>
	wheel.value
		? groups.value.find(
				(group) =>
					String(group.id) === picked.value[0] && !group.entries.length,
			)
		: undefined,
)
const empty = computed(() =>
	state.value === 'error'
		? 'Не удалось загрузить каталог'
		: state.value === 'loading'
			? 'Загрузка…'
			: emptyGroup.value
				? kind.value === 'games'
					? 'В группе нет игр'
					: 'В группе нет пунктов'
				: entries.value.length
					? 'Ничего не найдено'
					: 'Пока ничего нет',
)
watch(key, reset)
watch(fields, (options) => {
	if (state.value) return
	for (const [i, field] of options.entries()) {
		if (!field.options.some((o) => o.value === picked.value[i]))
			picked.value[i] = ''
	}
})
watch([key, query, picked], () => choices.value?.el?.scrollTo(0, 0), {
	deep: true,
})
watch(
	[key, query, picked, () => current.value?.id],
	() =>
		choices.value?.el
			?.querySelector('[aria-pressed=true]')
			?.scrollIntoView({ block: 'nearest' }),
	{ flush: 'post', deep: true },
)
</script>
<template>
	<div class="choice-list">
		<UiPageHeader
			:location="interfacePages.catalog"
			:motif="motif + '#catalog-header'"
		/>
		<UiTabs
			:items="tabs"
			:model-value="view"
			@update:model-value="view = $event as Tab"
		/>
		<FilterPanel
			v-model:query="query"
			class="filters"
			:class="{ 'filters--wheel': wheel }"
			:aria-label="catalogInterface.filters.label"
			:search-label="
				wheel
					? 'Поиск по названию, описанию, группе и результату'
					: 'Поиск по вкладке'
			"
			@keydown.esc="
				!$event.defaultPrevented && !$event.isComposing && (query = '')
			"
		>
			<UiField v-if="wheel" group label="Содержимое">
				<UiTabs
					variant="pill"
					compact
					arrow-navigation
					:model-value="kind"
					@update:model-value="kind = $event as WheelKind"
					aria-label="Содержимое"
					:items="kinds"
				/>
			</UiField>
			<UiPicker
				v-for="(field, i) in fields"
				:key="field.label"
				:options="field.options"
				:label="field.label"
				v-model="picked[i]"
				:active="!!picked[i]"
				:panel-width="224"
			/>
			<template #actions>
				<UiIconButton
					v-if="active && current"
					icon="x"
					label="Сбросить фильтры"
					@click="reset"
				/>
			</template>
		</FilterPanel>
		<div class="layout" :class="{ 'layout--empty': !current }">
			<section class="card list">
				<UiTableHeader
					class="list__header"
					:title
					:count="rows.length"
					:total="filtered.length"
					live-count
				/>
				<div v-if="!current" class="empty" role="status">
					{{ empty }}
					<div v-if="emptyGroup && !state" class="empty-group">
						<span>{{ emptyGroup.name }}</span>
						<span>{{
							emptyGroup.noRepeat ? 'Без повторов' : 'Повторы разрешены'
						}}</span>
						<template v-if="kind === 'changes'">
							<span v-if="!emptyGroup.cost.length">Бесплатно</span>
							<template v-else>
								<span>Цена прокрута</span>
								<span
									v-for="(cost, i) in price(emptyGroup, resources.pointTypes)"
									:key="i"
									>{{ cost }}</span
								>
							</template>
						</template>
					</div>
					<UiButton
						v-if="state === 'error'"
						size="sm"
						variant="outline"
						@click="retry"
						>Повторить загрузку</UiButton
					>
					<UiButton
						v-else-if="active && !state"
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
					role="group"
					:aria-label="title"
				>
					<button
						v-for="{ entry, id, brief } of rows"
						:key="key + '-' + id"
						type="button"
						class="row row--stacked"
						:class="{
							'row--on': id === current.id,
							'row--item': view === 'items',
							'row--perk': view === 'perks',
						}"
						:aria-pressed="id === current.id"
						@click="selected[key] = id"
					>
						<span class="headline"
							><b :title="entry.name">{{ entry.name }}</b>
							<strong
								v-if="view === 'items' && entry.usesMax != null"
								class="quantity"
								:title="'Максимум применений: ' + entry.usesMax"
								>×{{ entry.usesMax }}</strong
							>
							<span v-if="entry.perkKind" class="perk-type"
								>{{ entry.perkKind === 'active' ? 'Активный' : 'Пассивный'
								}}<span class="perk-unit"> перк</span></span
							>
						</span>
						<span v-if="brief" class="summary" :class="brief.tone">
							{{ brief.text }}
							<span v-if="brief.more" class="more">{{
								view === 'perks'
									? 'и ещё ' + quantity(brief.more, 'изменение')
									: 'ещё ' + brief.more
							}}</span>
						</span>
						<span
							v-if="wheel && entry.isManualChange && entry.entries?.length"
							class="clock"
							>Затем ручное изменение</span
						>
						<span v-if="entry.group" class="clock">{{ entry.group.name }}</span>
						<span v-if="entry.duration" class="clock"
							><UiIcon name="clock" :size="15" />{{ period(entry) }}</span
						>
						<span v-if="entry.endCondition" class="clock condition"
							><UiIcon name="flag" :size="15" />{{
								effectThreshold(entry.endCondition)
							}}</span
						>
						<span
							v-if="
								view === 'effects' && !entry.duration && !entry.endCondition
							"
							class="clock"
							>Пока не снимут</span
						>
					</button>
				</UiScrollArea>
			</section>
			<CatalogDetails
				v-if="current"
				:index
				:incomplete
				@retry="retry"
				:key="key + '-' + current.id"
				class="card"
				:view
				:entry="current.entry"
				:source="picked[0]"
				:query
			/>
		</div>
	</div>
</template>
<style scoped src="../../styles/choiceList.css"></style>
<style scoped src="../../styles/resourceSummary.css"></style>
<style scoped>
.choices {
	container-type: inline-size;
}
.empty-group {
	display: grid;
	gap: var(--space-1);
	font: var(--type-body-sm);
	text-align: center;
	overflow-wrap: anywhere;
	max-width: 100%;
	padding-inline: var(--space-4);
}
.headline {
	flex-wrap: wrap;
	row-gap: var(--space-1);
}
.headline b {
	display: -webkit-box;
	-webkit-line-clamp: 3;
	-webkit-box-orient: vertical;
	overflow: hidden;
}
.row--item .headline {
	flex-wrap: nowrap;
}

@container (max-width:820px) {
	.filters {
		--filter-field-width: calc(
			(100% - var(--form-control-height) - 3 * var(--space-3)) / 3
		);
		--filter-search-width: var(--filter-field-width);
	}
}

.filters--wheel.filters {
	--filter-field-width: auto;
	--filter-search-width: 100%;
	display: grid;
	grid-template-columns:
		max-content minmax(0, 224px) minmax(0, 180px) minmax(
			var(--form-control-height),
			1fr
		)
		minmax(0, var(--list-search-width));
}
@container (max-width: 930px) {
	.filters.filters--wheel {
		grid-template-columns:
			max-content minmax(0, 1.15fr) minmax(0, 1fr)
			var(--form-control-height) minmax(0, 1fr);
	}
}
</style>
