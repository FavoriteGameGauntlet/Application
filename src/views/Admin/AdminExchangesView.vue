<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import { useResourceCard } from '../../composables/useResourceCard'
import { useAdminRows } from './components/useAdminRows'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import AdminList from './components/AdminList.vue'
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref, watch } from 'vue'
import type {
	AdminExchange,
	ApplyMode,
	SpinCostRow,
} from '../../api-facade/contracts'
import {
	nameField,
	descriptionField,
	type FormField,
	type FormRow,
	type FormSection,
	type FormValues,
} from '../../components/formDialog'
import FormDialog from '../../components/FormDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiRowMenu from '../../components/ui/UiRowMenu.vue'
import { useEntryStatus, entryMenu } from './components/useEntryStatus'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { applyModeFacts, applyModeOptions } from '../../utils/applyMode'
import UiChange from '../../components/ui/UiChange.vue'
import {
	exchangeChange,
	changeText,
	normalizeChangeSearch,
} from '../../utils/formatResource'
import {
	changeRowsToForm,
	parseCostRows,
	parsedRows,
	problemOf,
} from '../../utils/formRows'

const { trigger } = useResourceCard()

const sessionStore = useSessionStore()

const store = useAdminCatalogStore()
const resourcesStore = useResourcesStore()

/** the exchange that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = ref<{ exchange?: AdminExchange }>()

/** the two sides with a sign between them */
const sides = 'minmax(0, 1fr) 40px minmax(0, 1fr)'

/** a side with no rows has nothing to pick from, so its segment is off */
const hasSourceRows = ref(false)
const hasTargetRows = ref(false)

const applies = (key: string, label: string, hasRows: boolean): FormField => ({
	key,
	type: 'segment',
	label,
	options: applyModeOptions,
	disabled: !hasRows,
})

const sections = computed<FormSection[]>(() => [
	{
		fields: [nameField, descriptionField],
	},
	{
		columns: sides,
		fields: [
			{
				key: 'sourceEntries',
				label: 'Игрок отдаёт',
				required: 'отдаваемый ресурс',
				type: 'rows',
				variant: 'cost',
				addLabel: 'Ресурс',
				check: (values) =>
					problemOf(parseCostRows(values.sourceEntries as FormRow[])),
				aside: applies(
					'sourceApplies',
					'Что игрок отдаёт',
					hasSourceRows.value,
				),
			},
			{ key: 'arrow', label: '', type: 'arrow' },
			{
				key: 'targetEntries',
				label: 'Игрок получает',
				required: 'получаемый ресурс',
				type: 'rows',
				variant: 'cost',
				addLabel: 'Ресурс',
				check: (values) =>
					problemOf(parseCostRows(values.targetEntries as FormRow[])),
				aside: applies(
					'targetApplies',
					'Что игрок получает',
					hasTargetRows.value,
				),
			},
		],
	},
])

const onChange = (values: FormValues) => {
	hasSourceRows.value = (values.sourceEntries as FormRow[]).length > 0
	hasTargetRows.value = (values.targetEntries as FormRow[]).length > 0
}

const sideRows = (refs: AdminExchange['sourceEntries']): FormRow[] =>
	changeRowsToForm(
		refs.map(
			(r): SpinCostRow => ({
				kind: r.kind,
				targetId: r.id,
				amount: 'amount' in r ? r.amount : 1,
			}),
		),
	)

const initial = computed<FormValues>(() => ({
	name: editing.value?.exchange?.name ?? '',
	description: editing.value?.exchange?.description ?? '',
	sourceEntries: sideRows(editing.value?.exchange?.sourceEntries ?? []),
	targetEntries: sideRows(editing.value?.exchange?.targetEntries ?? []),
	sourceApplies: editing.value?.exchange?.sourceApplyMode ?? 'all',
	targetApplies: editing.value?.exchange?.targetApplyMode ?? 'all',
}))

watch(initial, onChange)

const side = (
	refs: AdminExchange['sourceEntries'],
	mode: ApplyMode,
	giving: boolean,
) => {
	const changes = refs.map((r) =>
		exchangeChange(r, giving, resourcesStore.pointTypes),
	)
	return {
		changes,
		labels: changes.map(changeText),
		selection: refs.length ? applyModeFacts[mode] : undefined,
	}
}

const query = usePageState('query', '')

const kind = usePageState('kind', '')
const resources = choices(
	['points', 'Очки'],
	['item', 'Предметы'],
	['perk', 'Перки'],
	['effect', 'Эффекты'],
)
const matching = computed(() =>
	store.exchanges
		.map((exchange) => ({
			exchange,
			deleted: exchange.deleted,
			give: side(exchange.sourceEntries, exchange.sourceApplyMode, true),
			get: side(exchange.targetEntries, exchange.targetApplyMode, false),
		}))
		.filter(
			({ exchange: x, give, get }) =>
				(!kind.value || x.targetEntries.some((e) => e.kind === kind.value)) &&
				[x.name, x.description, ...give.labels, ...get.labels].some((t) =>
					normalizeChangeSearch(t).includes(normalizeChangeSearch(query.value)),
				),
		),
)
const { rows, status, statuses } = useEntryStatus(matching)
const col = column<(typeof matching.value)[number]>
const columns = [
	col('Обмен', (r) => r.exchange.name),
	col('Игрок отдаёт', (r) => r.give.labels[0] ?? '—'),
	col('Игрок получает', (r) => r.get.labels[0] ?? '—'),
]
const menuOf = (exchange: AdminExchange) =>
	entryMenu(
		exchange.deleted ? 'Обмен удалён' : undefined,
		() => {
			editing.value = { exchange }
		},
		(deleted) => store.setExchangeDeleted(exchange, deleted),
	)

const onSave = async (values: FormValues) => {
	const name = String(values.name).trim()

	const input = {
		name,
		description: String(values.description).trim(),
		sourceEntries: parsedRows(parseCostRows(values.sourceEntries as FormRow[])),
		sourceApplyMode: values.sourceApplies as ApplyMode,
		targetEntries: parsedRows(parseCostRows(values.targetEntries as FormRow[])),
		targetApplyMode: values.targetApplies as ApplyMode,
	}

	if (await store.saveExchange(editing.value?.exchange?.id, input)) {
		if (!editing.value?.exchange && status.value === 'deleted')
			status.value = 'active'
		editing.value = undefined
	}
}

const { loadingRows, failedRows, loadRows } = useAdminRows(() =>
	store.loadExchanges(),
)
void loadRows()
</script>

<template>
	<AdminList
		v-model:status="status"
		:statuses
		@clear="kind = ''"
		:has-entries="!!store.exchanges.length"
		motif="exchanges"
		:rows="rows"
		class="entries"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location="pages['admin-exchanges']"
		@add="editing = {}"
		:filters="[kind]"
		:columns="columns"
		title="Предложения"
		empty="Обменов пока нет."
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить обмены.' : undefined"
		@retry="loadRows"
	>
		<template #fields
			><UiPicker
				v-model="kind"
				:active="!!kind"
				label="Тип награды"
				:options="resources"
			/>
		</template>
		<template #default="{ sorted }">
			<UiRowMenu
				show-trigger
				:disabled-reason="sessionStore.readOnlyReason"
				v-for="row in sorted"
				:key="row.exchange.id"
				class="row"
				:class="{ 'row--dead': row.exchange.deleted }"
				role="row"
				label="Действия с обменом"
				:items="menuOf(row.exchange)"
			>
				<div
					class="cell name"
					role="cell"
					:title="row.exchange.description || undefined"
					:aria-description="row.exchange.description || undefined"
				>
					<span class="primary">{{ row.exchange.name }}</span>
					<UiBadge v-if="row.exchange.deleted" tone="danger">Удалено</UiBadge>
				</div>

				<div
					v-for="key in ['give', 'get'] as const"
					:key="key"
					class="cell exchange-side"
					role="cell"
				>
					<span v-if="row[key].selection" class="subtle">
						{{ row[key].selection }}
					</span>
					<ul v-if="row[key].labels.length" class="table-cell-list" role="list">
						<li v-for="(change, i) in row[key].changes" :key="i">
							<UiChange v-bind="trigger(change.resource)" :change="change" />
						</li>
					</ul>
					<span v-else>—</span>
				</div>
			</UiRowMenu>
		</template></AdminList
	>
	<FormDialog
		:location="pages['admin-exchanges'].children.entry"
		:open="!!editing"
		:title="
			editing?.exchange ? `Изменить «${editing.exchange.name}»` : undefined
		"
		:submit-label="editing?.exchange ? 'Сохранить' : 'Создать'"
		:width="840"
		:sections
		:initial
		@close="editing = undefined"
		@change="onChange"
		@save="onSave"
	/>
</template>

<style scoped>
.entries {
	--columns: minmax(0, 1.25fr) repeat(2, minmax(0, 1fr));
}

.row--dead .cell {
	opacity: 0.8;
}

.cell {
	min-width: 0;
}

.exchange-side {
	align-self: start;
	display: grid;
	gap: 4px;
}

.exchange-side ul {
	gap: 3px;
	margin: 0;
	padding: 0;
	list-style: none;
}

.name {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}
</style>
