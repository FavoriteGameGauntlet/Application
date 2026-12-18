<script setup lang="ts" generic="Row extends { id: number; name: string }">
import { computed, watch } from 'vue'
import { usePageState } from '../../../composables/usePageState'
import { useResourceCard } from '../../../composables/useResourceCard'
import { useMembersStore } from '../../../stores/membersStore'
import { resourceInterface } from '../../../interface/application'
import ChoiceList from '../../../components/ChoiceList.vue'
import FilterPanel from '../../../components/FilterPanel.vue'
import ResourceRow, {
	type ResourceRowContent,
} from '../../../components/ResourceRow.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import { sortedRows, type Column } from './resourceRows'

const {
	kind,
	rows,
	columns,
	content,
	menu,
	loading,
	failed,
	initialId,
	showAll,
} = defineProps<{
	kind: keyof typeof resourceInterface
	title?: string
	rows: Row[]
	columns: Column<Row>[]
	content: (row: Row) => ResourceRowContent
	menu?: (row: Row, selected: boolean) => RowMenuItems | undefined
	empty: string
	failed: boolean
	loading: boolean
	initialId?: number
	showAll?: boolean
}>()
const emit = defineEmits<{ retry: []; change: [] }>()
const user = defineModel<string>('user', { required: true })
const members = useMembersStore()
const { close } = useResourceCard()
const query = usePageState('query', '')
const selectedId = usePageState<number>('selected')
if (showAll) query.value = ''
if (initialId !== undefined) selectedId.value = initialId
const sortKey = usePageState('order', '')
const descending = usePageState('descending', false)
const options = computed(() => [
	{ value: '', label: 'По умолчанию' },
	...columns.map((c) => ({ value: c.label, label: c.label })),
])
const column = computed(() => columns.find((c) => c.label === sortKey.value))
function changeSort(key: string) {
	sortKey.value = key
	descending.value = column.value?.direction === 'descending'
}
const visible = computed(() => {
	if (loading || failed) return []
	const search = query.value.trim().toLowerCase()
	const found = rows.filter((row) => row.name.toLowerCase().includes(search))
	return column.value
		? sortedRows(
				found,
				column.value,
				descending.value ? 'descending' : 'ascending',
			)
		: found
})
const currentId = computed(() =>
	visible.value.some((row) => row.id === selectedId.value)
		? selectedId.value
		: visible.value[0]?.id,
)
const choices = computed(() =>
	visible.value.map((row) => ({
		id: row.id,
		row,
		items: menu?.(row, row.id === currentId.value),
	})),
)
const filters = computed(() => [
	query.value,
	sortKey.value,
	String(descending.value),
])
watch(currentId, () => {
	close()
	emit('change')
})
watch(
	[() => rows, () => loading, () => failed],
	() => {
		if (!loading && !failed && !rows.some((row) => row.id === selectedId.value))
			selectedId.value = undefined
	},
	{ immediate: true },
)
</script>
<template>
	<FilterPanel
		class="filters"
		v-model:query="query"
		:aria-label="resourceInterface[kind].children.filters.label"
		search-label="Поиск по названию ресурса"
	>
		<UiPicker
			v-if="kind !== 'shared'"
			v-model="user"
			label="Игрок"
			:options="members.userOptions"
			:title="members.nameOf(user)"
		/>
		<slot name="state" />
		<div class="sort">
			<UiPicker
				label="Сортировка"
				:options
				:model-value="sortKey"
				:panel-width="220"
				@update:model-value="changeSort"
			/>
			<UiIconButton
				v-if="column"
				:icon="descending ? 'chevron-down' : 'chevron-up'"
				:label="descending ? 'По убыванию' : 'По возрастанию'"
				@click="descending = !descending"
			/>
		</div>
	</FilterPanel>
	<ChoiceList
		:title="title ?? resourceInterface[kind].label"
		:rows="choices"
		:current="choices.find((c) => c.id === currentId)"
		:total="loading || failed ? undefined : rows.length"
		:filters
		:failed
		:empty="
			failed
				? 'Не удалось загрузить ресурсы'
				: loading
					? 'Загрузка…'
					: rows.length
						? 'Ничего не найдено'
						: empty
		"
		@retry="emit('retry')"
	>
		<template v-if="$slots.actions" #actions><slot name="actions" /></template>
		<template #row="{ row: choice, selected }">
			<UiRowMenu
				v-if="choice.items"
				:items="choice.items"
				show-trigger
				:label="'Действия с ресурсом «' + choice.row.name + '»'"
				@open="close"
			>
				<ResourceRow
					class="with-menu"
					:aria-pressed="selected"
					:content="content(choice.row)"
					@click="selectedId = choice.id"
				/>
			</UiRowMenu>
			<ResourceRow
				v-else
				:aria-pressed="selected"
				:content="content(choice.row)"
				@click="selectedId = choice.id"
			/>
		</template>
		<template #details="{ current: choice }">
			<section
				class="card resource-details"
				:aria-label="resourceInterface[kind].children.card.label"
			>
				<slot :row="choice.row" />
			</section>
		</template>
	</ChoiceList>
</template>
<style scoped>
.filters {
	flex: none;
}
.sort {
	display: flex;
	align-items: flex-end;
	gap: 4px;
	width: var(--filter-field-width, 210px);
}
.sort > .ui-picker-field {
	flex: 1;
}
.with-menu {
	--resource-row-padding: 14px 54px 14px 20px;
}
.resource-details {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
	container-type: inline-size;
}
@container (max-width:1020px) {
	.filters {
		--filter-field-width: 190px;
	}
	.filters:has(.ui-tabs) {
		--filter-field-width: 165px;
		flex-wrap: nowrap;
	}
	.filters:has(.ui-tabs) :deep(.filter-panel__search) {
		flex-basis: 100px;
	}
}
@container (max-width:830px) {
	.filters:has(.ui-tabs) .sort {
		width: 165px;
	}
	.filters:has(.ui-tabs) {
		--filter-field-width: 120px;
		gap: var(--space-2);
		padding-inline: var(--space-3);
	}
}
</style>
