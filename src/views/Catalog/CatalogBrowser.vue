<script setup lang="ts">
import { compareNames } from '../../utils/alphabetical'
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
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import FilterPanel, { type SortControl } from '../../components/FilterPanel.vue'
import CatalogEntryCard from '../../components/CatalogEntryCard.vue'
import { price, repeatRule } from '../../components/catalogDetails'
import {
	entryKey,
	type CatalogCardView as Tab,
	type CatalogCardEntry as Entry,
} from '../../components/catalogTable'
import { useTriggerNames } from '../../composables/useTriggerNames'
import { effectSummary } from '../../utils/effectCondition'
import { quantity } from '../../utils/quantity'
import {
	related,
	filters,
	matches,
	searchTerms,
	type Index,
	summary,
	type WheelKind,
} from './catalog'

import { useResourcesStore } from '../../stores/resourcesStore'

import type { WheelCatalogGroup } from '../../api-facade/contracts'

const { trigger, close } = useResourceCard()

const {
	view,
	kind = 'changes',
	entries,
	groups = [],
	index,
	state,
	incomplete = false,
	linksLoading = false,
	admin = false,
	sort,
	extraFilters = [],
	menu,
} = defineProps<{
	view: Tab
	kind?: WheelKind
	entries: Entry[]
	groups?: WheelCatalogGroup[]
	index: Index
	state?: 'error' | 'loading'
	incomplete?: boolean
	linksLoading?: boolean
	admin?: boolean
	editingEntry?: Entry
	addDisabledReason?: string
	sort?: SortControl
	extraFilters?: string[]
	menu?: (entry: Entry) => RowMenuItems
	disabledReason?: string
	total?: (entry: Entry) => string
}>()
const emit = defineEmits<{
	add: [group?: WheelCatalogGroup]
	retry: []
	reset: []
}>()
const savedId = defineModel<number>('savedId')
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
const pointTypes = computed(() =>
	admin && !wheel.value ? resources.pointTypes : resources.visiblePointTypes,
)
const fields = computed(() =>
	filters(view, entries, pointTypes.value, groups, index),
)
function resetFilters() {
	picked.value = fields.value.map(() => '')
	emit('reset')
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
	if (entry.deleted) facts.push({ text: 'Удалено' })
	if (entry.group && entry.isManualChange && entry.entries?.length)
		facts.push({ text: 'Затем ручное изменение' })
	if (entry.group) facts.push({ text: entry.group.name })
	if (view === 'effects') facts.push(effectSummary(entry.endPlan))
	if (view === 'perks' && entry.ability?.triggers.length)
		facts.push({
			text: quantity(entry.ability.triggers.length, 'событие'),
			icon: 'trigger-event',
		})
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
const nameOf = useTriggerNames()
const rows = computed(() => {
	const matchesQuery = filtered.value.filter(
		(e) =>
			!query.value.trim() ||
			matches(
				query.value,
				searchTerms(view, e, index, pointTypes.value, nameOf),
			),
	)
	if (!sort) matchesQuery.sort(compareNames)
	return matchesQuery.map((entry) => ({
		entry,
		id: entryKey(entry),
		content: rowContent(entry),
		items: menu?.(entry),
	}))
})
function select(id: string) {
	selected.value = id
	close()
}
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
				: entries.length || extraFilters.some(Boolean)
					? 'Ничего не найдено'
					: 'Пока ничего нет',
)
watch(
	[fields, () => state, () => linksLoading],
	([options, status, loading]) => {
		if (status) return
		// Point source options arrive with the other catalogues and the wheel.
		if (loading && (view === 'points' || view === 'shared')) return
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
watch(
	[savedId, () => state],
	([id, status]) => {
		if (id === undefined || status) return
		selected.value = String(id)
		if (!rows.value.some((row) => row.id === selected.value)) {
			query.value = ''
			resetFilters()
		}
		savedId.value = undefined
	},
	{ immediate: true },
)
const listFilters = computed(() => [
	key.value,
	query.value,
	...picked.value,
	...extraFilters,
	sort?.key ?? '',
	String(sort?.descending),
])
</script>

<template>
	<FilterPanel
		:inert="!!$slots.editor"
		v-model:query="query"
		:class="{ 'filters--wheel': wheel }"
		:aria-label="catalogInterface.filters.label"
		:search-label="
			wheel
				? 'Поиск по названию, описанию, группе и результату'
				: 'Поиск по вкладке'
		"
		:sort
		:extra-active="extraFilters.some(Boolean)"
		:filters-active="
			picked.some(Boolean) || extraFilters.some(Boolean) || !!sort?.key
		"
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
		<template v-if="$slots.extra" #extra><slot name="extra" /></template>
	</FilterPanel>
	<ChoiceList
		:key
		:title
		:rows
		:current
		:editor-id="editingEntry && entryKey(editingEntry)"
		:total="admin ? undefined : filtered.length"
		:filters="listFilters"
		:empty
		:failed="state === 'error'"
		:addable="admin && !pickedGroup?.system"
		:add-disabled-reason="state ? empty : addDisabledReason"
		@add="emit('add', pickedGroup)"
		@retry="$emit('retry')"
	>
		<template v-if="$slots.editor" #editor>
			<slot name="editor" />
		</template>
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
							:key="i"
							:change="cost"
						/>
					</template>
				</template>
			</div>
		</template>
		<template #row="{ row, selected: isSelected }">
			<UiRowMenu
				v-if="row.items"
				:items="row.items"
				:disabled-reason
				context-only
				:label="'Действия с записью «' + row.entry.name + '»'"
				@open="select(row.id)"
			>
				<ResourceRow
					perk-type-text
					:content="row.content"
					:aria-pressed="isSelected"
					@click="select(row.id)"
				/>
			</UiRowMenu>
			<ResourceRow
				v-else
				perk-type-text
				:content="row.content"
				:aria-pressed="isSelected"
				@click="selected = row.id"
			/>
		</template>
		<template #details="{ current }">
			<CatalogEntryCard
				:links
				:admin="admin && !wheel"
				:total="total?.(current.entry)"
				:incomplete
				:preview-group="!admin || kind !== 'changes'"
				@retry="$emit('retry')"
				:key="key + '-' + current.id"
				class="card"
				:view
				:entry="current.entry"
				:source="picked[0]"
				:query
			>
				<slot
					v-if="!current.entry.group?.system"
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
.filters--wheel {
	--filter-field-width: auto;
}
</style>
