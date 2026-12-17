<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { catalogInterface } from '../../interface/application'
import ChoiceList from '../../components/ChoiceList.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import FilterPanel from '../../components/FilterPanel.vue'
import CatalogEntryCard from '../../components/CatalogEntryCard.vue'
import { price, repeatRule } from '../../components/catalogDetails'
import {
	entryKey,
	type CatalogCardView as Tab,
	type CatalogCardEntry as Entry,
} from '../../components/catalogTable'
import { quantity } from '../../utils/quantity'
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
import { useSessionStore } from '../../stores/sessionStore'

import type { WheelCatalogGroup } from '../../api-facade/contracts'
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
const session = useSessionStore()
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
const query = ref('')
const picked = ref<string[]>([])
const selected = ref<
	Partial<Record<Exclude<Tab, 'wheel'> | WheelKind, string>>
>({})

watch(
	() => session.season?.id,
	() => {
		selected.value = {}
		reset()
	},
)
const pickedGroup = computed(() =>
	wheel.value
		? groups.find((g) => String(g.id) === picked.value[0])
		: undefined,
)
function focusEntry(groupId: number, entryId?: number) {
	query.value = ''
	picked.value = [String(groupId)]
	selected.value[key.value] =
		entryId === undefined ? undefined : groupId + '-' + entryId
}
defineExpose({ focusEntry })
const fields = computed(() =>
	filters(view, entries, resources.visiblePointTypes, groups, index),
)
function resetFilters() {
	picked.value = fields.value.map(() => '')
}
function reset() {
	query.value = ''
	resetFilters()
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
		.map((entry) => ({ entry, id: entryKey(entry), brief: summary(entry) })),
)
const current = computed(
	() =>
		rows.value.find((row) => row.id === selected.value[key.value]) ??
		rows.value[0],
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
watch(key, reset, { immediate: true })
watch(fields, (options) => {
	if (state) return
	for (const [i, field] of options.entries()) {
		if (!field.options.some((o) => o.value === picked.value[i]))
			picked.value[i] = ''
	}
})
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
		stacked
		:row-class="
			view === 'items'
				? 'row--item'
				: view === 'perks'
					? 'row--perk'
					: undefined
		"
		@retry="$emit('retry')"
		@select="selected[key] = $event.id"
	>
		<template v-if="$slots.add && !state && !pickedGroup?.system" #actions
			><slot name="add" :group="pickedGroup"
		/></template>
		<template #empty>
			<div
				v-if="emptyGroup && !emptyGroup.system && !state"
				class="empty-group"
			>
				<span>{{ emptyGroup.name }}</span>
				<span>{{ repeatRule(emptyGroup) }}</span>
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
		</template>
		<template #default="{ row: { entry, brief } }">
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
				v-if="view === 'effects' && !entry.duration && !entry.endCondition"
				class="clock"
				>Пока не снимут</span
			>
		</template>
		<template #details="{ current }">
			<CatalogEntryCard
				:links
				:incomplete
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
<style scoped src="../../styles/resourceSummary.css"></style>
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
