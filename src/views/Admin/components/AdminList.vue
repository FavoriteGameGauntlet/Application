<script setup lang="ts" generic="Row">
import { computed, toRef, watch } from 'vue'
import { usePageState } from '../../../composables/usePageState'
import {
	useResourceCard,
	type CardSource,
} from '../../../composables/useResourceCard'
import type { InterfaceLocation } from '../../../interface/locations'
import UiTag from '../../../components/ui/UiTag.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiPageHeader from '../../../components/ui/UiPageHeader.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import FilterPanel from '../../../components/FilterPanel.vue'
import ChoiceList from '../../../components/ChoiceList.vue'
import { useColumns, type Column } from './sort'
import { motifs } from './headers'

const props = defineProps<{
	location: InterfaceLocation
	title: string
	columns: Column<Row>[]
	rows: Row[]
	identify: (row: Row) => number | string
	name: (row: Row) => string
	summary?: (row: Row) => string | undefined
	group?: (row: Row) => string
	resource?: (row: Row) => CardSource
	menu: (row: Row) => RowMenuItems | undefined
	disabledReason?: string
	motif: keyof typeof motifs
	filters?: (string | number | undefined)[]
	filterTag?: string
	statuses?: { value: string; label: string }[]
	addDisabledReason?: string
	noAdd?: boolean
	busy?: boolean
	error?: string
	empty: string
	hasEntries?: boolean
}>()
const emit = defineEmits<{ clear: []; removeTag: []; add: []; retry: [] }>()
const status = defineModel<string>('status')
const query = defineModel<string>('query', { required: true })
const { close, previewLabel } = useResourceCard()
const {
	sorted,
	selected,
	direction,
	sort,
	reset: resetSort,
} = useColumns(toRef(props, 'rows'), props.columns)
const sortOptions = computed(() => [
	{ value: '', label: 'По умолчанию' },
	...props.columns.map((c, i) => ({ value: String(i), label: c.label })),
])
const sortKey = computed(() =>
	selected.value ? String(props.columns.indexOf(selected.value)) : '',
)
function changeSort(key: string) {
	if (key === '') resetSort()
	else sort(props.columns[Number(key)])
}
function clear() {
	if (props.statuses) status.value = 'active'
	emit('clear')
}
function reset() {
	clear()
	resetSort()
}
function select(id: string | number) {
	chosen.value = id
	close()
}
const filtered = computed(
	() =>
		!!props.filters?.some(Boolean) ||
		(!!props.statuses && status.value !== 'active'),
)
const filters = computed(() =>
	[
		query.value,
		status.value,
		sortKey.value,
		direction.value,
		...(props.filters ?? []),
	].map(String),
)
const chosen = usePageState<number | string>('chosen')
const saved = usePageState<number | string>('saved')
const choices = computed(() =>
	props.busy || props.error
		? []
		: sorted.value.map((row, index, rows) => ({
				group:
					props.group &&
					(!selected.value || selected.value.get === props.group) &&
					(!index || props.group(row) !== props.group(rows[index - 1]))
						? props.group(row)
						: undefined,
				row,
				id: props.identify(row),
				name: props.name(row),
				menu: props.menu(row),
			})),
)
const current = computed(
	() => choices.value.find((c) => c.id === chosen.value) ?? choices.value[0],
)
watch(
	[saved, choices],
	([id]) => {
		if (id === undefined || props.busy || props.error) return
		chosen.value = id
		if (!choices.value.some((c) => c.id === id)) {
			query.value = ''
			clear()
		}
		saved.value = undefined
	},
	{ immediate: true },
)
watch(() => current.value?.id, close)
const empty = computed(
	() =>
		props.error ??
		(props.busy
			? 'Загрузка…'
			: query.value.trim() || props.filters?.some(Boolean)
				? 'Ничего не найдено.'
				: status.value === 'deleted'
					? 'Удалённых записей нет.'
					: status.value === 'active' && props.hasEntries
						? 'Действующих записей нет.'
						: props.empty),
)
</script>

<template>
	<section class="choice-list admin-list">
		<UiPageHeader :location :motif="motifs[motif]" />
		<FilterPanel
			:inert="!!$slots.editor"
			v-model:query="query"
			:filters-active="filtered || !!selected"
			@reset="reset"
			aria-label="Фильтры"
		>
			<slot name="fields" />
			<UiPicker
				v-if="statuses"
				v-model="status"
				label="Статус"
				:active="status !== 'active'"
				:options="statuses"
			/>
			<div class="sort">
				<UiPicker
					:model-value="sortKey"
					:active="!!selected"
					label="Сортировка"
					:options="sortOptions"
					@update:model-value="changeSort"
				/>
				<UiIconButton
					v-if="selected"
					:icon="direction === 'descending' ? 'chevron-down' : 'chevron-up'"
					:label="direction === 'descending' ? 'По убыванию' : 'По возрастанию'"
					@click="sort(selected)"
				/>
			</div>
			<template v-if="filterTag" #actions>
				<UiTag removable @remove="$emit('removeTag')"
					><span class="filter-tag" :title="filterTag">{{
						filterTag
					}}</span></UiTag
				>
			</template>
		</FilterPanel>
		<ChoiceList
			:title
			:rows="choices"
			:current
			:filters
			:empty
			:failed="!!error"
			@retry="$emit('retry')"
		>
			<template v-if="!noAdd" #actions>
				<UiButton
					icon="plus"
					size="sm"
					:disabled="!!addDisabledReason || busy || !!error"
					:title="addDisabledReason"
					@click="$emit('add')"
					>Добавить</UiButton
				>
			</template>
			<template #row="{ row: choice, selected: active }">
				<h3 v-if="choice.group" class="group">{{ choice.group }}</h3>
				<UiRowMenu
					:items="choice.menu"
					:disabled-reason
					:label="'Действия с записью «' + choice.name + '»'"
					context-only
					@open="select(choice.id)"
				>
					<button
						class="choice"
						v-bind="previewLabel(resource?.(choice.row))"
						type="button"
						:aria-pressed="active"
						@click="chosen = choice.id"
					>
						<span data-card-label>{{ choice.name }}</span
						><small v-if="summary">{{ summary(choice.row) }}</small>
					</button></UiRowMenu
				>
			</template>
			<template v-if="$slots.editor" #editor>
				<slot name="editor" />
			</template>
			<template #details="{ current: choice }">
				<slot v-if="$slots.card" name="card" :row="choice.row" />
				<UiScrollArea
					v-else
					:key="choice.id"
					class="card details"
					tabindex="0"
					:remember="'detail:' + choice.id"
				>
					<div class="head">
						<slot name="heading" :row="choice.row"
							><h2>{{ choice.name }}</h2></slot
						>
						<div v-if="choice.menu" class="tools">
							<template v-for="(action, i) in choice.menu" :key="action.label">
								<UiButton
									v-if="!i"
									size="sm"
									variant="outline"
									:icon="action.icon"
									:disabled="!!(disabledReason || action.disabledReason)"
									:title="disabledReason || action.disabledReason"
									@click="action.select()"
									>{{ action.label }}</UiButton
								>
								<UiIconButton
									v-else
									:icon="action.icon"
									:label="action.label"
									:title="
										disabledReason || action.disabledReason || action.label
									"
									:disabled="!!(disabledReason || action.disabledReason)"
									size="sm"
									:class="{ danger: action.danger }"
									@click="action.select()"
								/>
							</template>
						</div>
					</div>
					<slot :row="choice.row" />
				</UiScrollArea>
			</template>
		</ChoiceList>
	</section>
</template>
<style scoped src="../../../styles/choiceList.css"></style>
<style scoped>
.admin-list {
	--filter-field-width: clamp(150px, 20cqi, 210px);
}
.filter-tag {
	max-width: 24cqi;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.sort,
.tools,
.head,
.choice {
	display: flex;
	align-items: center;
	gap: var(--space-2);
}
.sort {
	align-items: flex-end;
	gap: 4px;
}
.sort > :first-child {
	flex: 1;
	min-width: 0;
}
.choice {
	position: relative;
	width: 100%;
	text-align: left;
	justify-content: space-between;
	padding: 14px 16px 14px 20px;
	overflow-wrap: anywhere;
	border-top: 1px solid var(--border-subtle);
	font: var(--form-control-font);
	font-weight: 600;
	cursor: pointer;
}
.group {
	margin: 0;
	padding: var(--space-3) var(--space-5);
	background: var(--surface-page);
	font: var(--type-label);
	overflow-wrap: anywhere;
}
.choice small {
	max-width: 45%;
	text-align: right;
	color: var(--text-muted);
	font: var(--type-caption);
	flex-shrink: 0;
}
.choice:hover,
.choice[aria-pressed='true'] {
	background: var(--surface-sunken);
}
.choice[aria-pressed='true']::before {
	content: '';
	position: absolute;
	inset: 12px auto 12px 0;
	width: 3px;
	background: var(--accent);
}
.details {
	min-width: 0;
	min-height: 0;
	overflow-wrap: anywhere;
	padding: var(--space-5);
	font: var(--type-body-sm);
	user-select: text;
}
.head {
	justify-content: space-between;
	flex-wrap: wrap;
	margin-bottom: var(--space-4);
}
h2 {
	font: var(--type-h3);
	margin: 0;
	flex: 1 1 160px;
}
.tools {
	margin-left: auto;
	gap: 4px;
}
.danger {
	color: var(--danger-text);
}
.details :deep(h3) {
	font: var(--form-control-font);
	font-weight: 700;
	margin: var(--space-4) 0 var(--space-2);
	padding-top: var(--space-3);
	border-top: 1px solid var(--border-subtle);
}
.details :deep(p) {
	white-space: pre-line;
}
.admin-list :deep(.list__header) {
	white-space: normal;
	gap: 6px;
	padding-inline: 12px;
}
.admin-list :deep(.table-header__line) {
	white-space: normal;
	font-size: var(--fs-16);
}
.admin-list :deep(.table-header__actions) {
	flex-shrink: 0;
}
.admin-list :deep(.table-header__actions .ui-button) {
	padding-inline: 8px;
}
[inert] {
	opacity: 0.65;
}
</style>
