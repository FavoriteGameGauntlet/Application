<script setup lang="ts" generic="Row">
import { compareText } from '../../../utils/alphabetical'
import { computed, toRef, watch } from 'vue'
import { usePageState } from '../../../composables/usePageState'
import {
	useResourceCard,
	type CardSource,
} from '../../../composables/useResourceCard'
import type { InterfaceLocation } from '../../../interface/locations'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiPageHeader from '../../../components/ui/UiPageHeader.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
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
	editorId?: number | string
	inlineEditId?: number | string
	name: (row: Row) => string
	previewSource?: (row: Row) => CardSource
	icon?: (row: Row) => string
	summary?: (row: Row) => string | undefined
	summaryBelow?: boolean
	group?: (row: Row) => string
	menu: (row: Row) => RowMenuItems | undefined
	disabledReason?: string
	motif: keyof typeof motifs
	filters?: (string | number | undefined)[]
	statuses?: { value: string; label: string }[]
	addDisabledReason?: string
	noAdd?: boolean
	busy?: boolean
	error?: string
	empty: string
	hasEntries?: boolean
}>()
const emit = defineEmits<{ clear: []; add: []; retry: [] }>()
const status = defineModel<string>('status')
const query = defineModel<string>('query', { required: true })
const { close, preview } = useResourceCard()
const {
	sorted,
	selected,
	sort,
	reset: resetSort,
} = useColumns(
	toRef(props, 'rows'),
	props.columns,
	(a, b) =>
		(props.group && compareText(props.group(a), props.group(b))) ||
		compareText(props.name(a), props.name(b)),
)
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
		sort.value.key,
		sort.value.descending,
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
const editingInline = computed(
	() =>
		props.inlineEditId !== undefined &&
		current.value?.id === props.inlineEditId,
)
watch(
	[saved, choices, () => props.inlineEditId],
	([savedId, rows, editingId]) => {
		const id = savedId ?? editingId
		if (id === undefined || props.busy || props.error) return
		chosen.value = id
		if (!rows.some((c) => c.id === id)) {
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
			:inert="editingInline || !!$slots.editor"
			v-model:query="query"
			:sort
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
		</FilterPanel>
		<ChoiceList
			:title
			:list-locked="editingInline"
			:rows="choices"
			:current
			:editor-id
			:filters
			:empty
			:failed="!!error"
			:addable="!noAdd"
			:add-disabled-reason="
				addDisabledReason || error || (busy ? 'Выполняется запрос' : undefined)
			"
			@add="$emit('add')"
			@retry="$emit('retry')"
		>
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
						v-bind="preview(previewSource?.(choice.row))"
						:class="{ 'choice--stacked': summaryBelow }"
						type="button"
						:aria-pressed="active"
						@click="chosen = choice.id"
					>
						<span data-card-label :class="{ 'with-icon': icon }"
							><UiIcon
								v-if="icon"
								:name="icon(choice.row)"
								:size="18"
								first-line
							/>{{ choice.name }}</span
						><small v-if="summary">{{ summary(choice.row) }}</small>
					</button></UiRowMenu
				>
			</template>
			<template v-if="$slots.editor" #editor>
				<slot name="editor" />
			</template>
			<template #details="{ current: choice }">
				<UiScrollArea
					:key="choice.id"
					class="card details"
					tabindex="0"
					:remember="'detail:' + choice.id"
				>
					<div class="head">
						<slot name="heading" :row="choice.row"
							><h2 :class="{ 'with-icon': icon }">
								<UiIcon
									v-if="icon"
									:name="icon(choice.row)"
									:size="22"
									first-line
								/>{{ choice.name }}
							</h2></slot
						>
						<UiRowMenu
							v-if="choice.menu"
							inline="labeled"
							:items="choice.menu"
							:disabled-reason="
								disabledReason ??
								(editingInline ? 'Заверши редактирование значения' : undefined)
							"
						/>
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
.head,
.choice {
	display: flex;
	align-items: center;
	gap: var(--space-2);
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
.with-icon {
	display: flex;
	gap: var(--space-2);
	min-width: 0;
}
.choice small {
	color: var(--text-muted);
	font: var(--type-caption);
}
.choice:not(.choice--stacked) small {
	max-width: 45%;
	text-align: right;
	flex-shrink: 0;
}
.choice--stacked {
	flex-direction: column;
	align-items: stretch;
	gap: var(--space-1);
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
h2.with-icon {
	flex-basis: max-content;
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
[inert] {
	opacity: 0.65;
}
</style>
