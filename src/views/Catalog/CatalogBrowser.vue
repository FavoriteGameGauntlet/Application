<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import UiChange from '../../components/ui/UiChange.vue'
import { useResourceCard } from '../../composables/useResourceCard'
import { computed, watch } from 'vue'
import { catalogInterface } from '../../interface/application'
import ChoiceList from '../../components/ChoiceList.vue'
import ResourceRow, {
	type ResourceRowContent,
} from '../../components/ResourceRow.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import FilterPanel from '../../components/FilterPanel.vue'
import CatalogEntryCard from '../../components/CatalogEntryCard.vue'
import { price, repeatRule } from '../../components/catalogDetails'
import {
	entryKey,
	type CatalogCardView as Tab,
	type CatalogCardEntry as Entry,
} from '../../components/catalogTable'
import { effectThreshold } from '../../utils/effectCondition'
import {
	related,
	filters,
	period,
	matches,
	searchTerms,
	type Index,
	summary,
	type WheelKind,
} from './catalog'

import { useResourcesStore } from '../../stores/resourcesStore'

import type { WheelCatalogGroup } from '../../api-facade/contracts'

const { trigger } = useResourceCard()

const {
	view,
	kind,
	entries,
	groups,
	index,
	state,
	incomplete = false,
	admin = false,
} = defineProps<{
	view: Tab
	kind: WheelKind
	entries: Entry[]
	groups: WheelCatalogGroup[]
	index: Index
	state?: 'error' | 'loading'
	incomplete?: boolean
	admin?: boolean
}>()
defineEmits<{ retry: [] }>()
const key = computed(() => (view === 'wheel' ? kind : view))
const wheel = computed(() => view === 'wheel')
const resources = useResourcesStore()
const title = computed(() =>
	view === 'wheel'
		? kind === 'games'
			? 'Игры'
			: admin
				? 'Пункты'
				: 'Пункты колеса'
		: view === 'points'
			? 'Типы очков'
			: catalogInterface[view].label,
)
const query = usePageState('query', '')
const picked = usePageState<string[]>('filters', [])
const selected = usePageState<string>('selected')
const pickedGroup = computed(() =>
	wheel.value
		? groups.find((g) => String(g.id) === picked.value[0])
		: undefined,
)
function focusEntry(groupId: number, entryId?: number) {
	query.value = ''
	picked.value = [String(groupId)]
	selected.value = entryId === undefined ? undefined : groupId + '-' + entryId
}
defineExpose({ focusEntry })
const fields = computed(() =>
	filters(view, entries, resources.visiblePointTypes, groups, index),
)
function resetFilters() {
	picked.value = fields.value.map(() => '')
}
const filtered = computed(() =>
	state
		? []
		: entries.filter((e) =>
				fields.value.every(
					(field, i) => !picked.value[i] || field.test(e, picked.value[i]),
				),
			),
)
function rowContent(entry: Entry): ResourceRowContent {
	const facts: NonNullable<ResourceRowContent['facts']> = []
	if (entry.group && entry.isManualChange && entry.entries?.length)
		facts.push({ text: 'Затем ручное изменение' })
	if (entry.group) facts.push({ text: entry.group.name })
	if (entry.duration) facts.push({ text: period(entry), icon: 'clock' })
	if (entry.endCondition)
		facts.push({ text: effectThreshold(entry.endCondition), icon: 'flag' })
	if (view === 'effects' && !entry.duration && !entry.endCondition)
		facts.push({ text: 'Пока не снимут' })
	return {
		name: entry.name,
		perkKind: entry.perkKind,
		brief: summary(entry),
		count:
			view === 'items' && entry.usesMax != null
				? {
						value: entry.usesMax,
						title: 'Максимум применений: ' + entry.usesMax,
					}
				: undefined,
		facts,
	}
}
const rows = computed(() =>
	filtered.value
		.filter(
			(e) =>
				!query.value.trim() ||
				matches(
					query.value,
					searchTerms(view, e, index, resources.visiblePointTypes),
				),
		)
		.map((entry) => ({
			entry,
			id: entryKey(entry),
			content: rowContent(entry),
		})),
)
const current = computed(
	() => rows.value.find((row) => row.id === selected.value) ?? rows.value[0],
)
const links = computed(() => {
	const entry = current.value?.entry
	return (
		entry &&
		related(
			entry,
			index.get(entry) ?? [],
			entry.unitForms ? picked.value[0] : undefined,
			query.value,
		)
	)
})
const emptyGroup = computed(() =>
	pickedGroup.value?.entries.length === 0 ? pickedGroup.value : undefined,
)
const empty = computed(() =>
	state === 'error'
		? 'Не удалось загрузить каталог'
		: state === 'loading'
			? 'Загрузка…'
			: emptyGroup.value
				? emptyGroup.value.system
					? 'Список желаемого у каждого игрока свой'
					: kind === 'games'
						? 'В группе нет игр'
						: 'В группе нет пунктов'
				: entries.length
					? 'Ничего не найдено'
					: 'Пока ничего нет',
)
watch(
	[fields, () => state],
	([options, status]) => {
		if (status) return
		for (const [i, field] of options.entries()) {
			if (!field.options.some((o) => o.value === picked.value[i]))
				picked.value[i] = ''
		}
	},
	{ immediate: true },
)
watch(
	[() => entries, () => state],
	([list, status]) => {
		if (
			!status &&
			selected.value &&
			!list.some((entry) => entryKey(entry) === selected.value)
		)
			selected.value = undefined
	},
	{ immediate: true },
)
const listFilters = computed(() => [key.value, query.value, ...picked.value])
</script>
<template>
	<FilterPanel
		v-model:query="query"
		class="filters"
		:class="{ 'filters--wheel': wheel, 'filters--admin': admin }"
		:aria-label="catalogInterface.filters.label"
		:search-label="
			wheel
				? 'Поиск по названию, описанию, группе и результату'
				: 'Поиск по вкладке'
		"
		:filters-active="picked.some(Boolean)"
		@reset="resetFilters"
	>
		<slot name="filters" />
		<UiPicker
			v-for="(field, i) in fields"
			:key="field.label"
			:options="field.options"
			:label="field.label"
			v-model="picked[i]"
			:active="!!picked[i]"
			:panel-width="wheel ? undefined : 224"
		/>
	</FilterPanel>
	<ChoiceList
		:key
		:title
		:rows
		:current
		:total="admin ? undefined : filtered.length"
		:filters="listFilters"
		:empty
		:failed="state === 'error'"
		@retry="$emit('retry')"
	>
		<template v-if="$slots.add && !state && !pickedGroup?.system" #actions
			><slot name="add" :group="pickedGroup"
		/></template>
		<template #empty>
			<div
				v-if="emptyGroup && !emptyGroup.system && !state"
				class="empty-group"
			>
				<span v-bind="trigger({ kind: 'group', group: emptyGroup })">{{
					emptyGroup.name
				}}</span>
				<span>{{ repeatRule(emptyGroup) }}</span>
				<template v-if="kind === 'changes'">
					<span v-if="!emptyGroup.cost.length">Бесплатно</span>
					<template v-else>
						<span>Цена прокрута</span>
						<UiChange
							v-for="(cost, i) in price(emptyGroup, resources.pointTypes)"
							v-bind="trigger(cost.resource)"
							:key="i"
							:change="cost"
						/>
					</template>
				</template>
			</div>
		</template>
		<template #row="{ row, selected: isSelected }">
			<ResourceRow
				:content="row.content"
				:aria-pressed="isSelected"
				@click="selected = row.id"
			/>
		</template>
		<template #details="{ current }">
			<CatalogEntryCard
				:links
				:incomplete
				:preview-group="!admin || kind !== 'changes'"
				@retry="$emit('retry')"
				:key="key + '-' + current.id"
				class="card"
				:view
				:entry="current.entry"
				:source="picked[0]"
				:query
				><slot
					v-if="current.entry.group && !current.entry.group.system"
					name="actions"
					:entry="current.entry"
					:group="current.entry.group"
			/></CatalogEntryCard>
		</template>
	</ChoiceList>
</template>
<style scoped>
.empty-group {
	display: grid;
	gap: var(--space-1);
	font: var(--type-body-sm);
	text-align: center;
	overflow-wrap: anywhere;
	max-width: 100%;
	padding-inline: var(--space-4);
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
		max-content max-content minmax(var(--form-control-height), 1fr)
		minmax(0, var(--list-search-width));
}

.filters--wheel.filters--admin {
	grid-template-columns: minmax(145px, 224px) 1fr minmax(
			155px,
			var(--list-search-width)
		);
}
@container (max-width:940px) {
	.filters--wheel.filters--admin {
		grid-template-columns: minmax(145px, 224px) 1fr minmax(160px, 32%);
	}
}
</style>
