<script setup lang="ts">
import { useEditorTarget } from '../../composables/useEditorDraft'
import { usePageState } from '../../composables/usePageState'
import { useAdminRows } from './components/useAdminRows'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import AdminList from './components/AdminList.vue'
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref } from 'vue'
import type { AdminExchange, ApplyMode } from '../../api-facade/contracts'
import {
	nameField,
	actionSkipsField,
	manualChangeField,
	descriptionField,
	type FormCheck,
	type FormField,
	type FormRow,
	type FormSection,
	type FormValues,
} from '../../components/formDialog'
import FormDialog from '../../components/FormDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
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
	actionsToForm,
	parseActions,
	parsedRows,
	problemOf,
} from '../../utils/formRows'

const sessionStore = useSessionStore()

const store = useAdminCatalogStore()
const resourcesStore = useResourcesStore()

/** the exchange that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = useEditorTarget<{ exchange?: AdminExchange }>()

/** a side with no rows has nothing to pick from, so its segment is off */
const hasSourceRows = ref(false)
const hasTargetRows = ref(false)

function actionList(side: 'source' | 'target'): FormField {
	const first = side === 'source'
	const key = `${side}Entries`
	return {
		key,
		label: first ? 'Стоимость' : 'Результат',
		type: 'rows',
		variant: 'action',
		defaultAction: first ? 'remove' : 'add',
		addLabel: 'Действие',
		check: (values) => problemOf(parseActions(values[key] as FormRow[])),
		aside: {
			key: `${side}Applies`,
			type: 'segment',
			label: first ? 'Действия стоимости' : 'Действия результата',
			options: applyModeOptions,
			forced: (first ? hasSourceRows.value : hasTargetRows.value)
				? undefined
				: 'all',
		},
	}
}

const checks: FormCheck[] = [
	{
		fields: ['sourceEntries', 'targetEntries', 'isManualChange'],
		check: (values) =>
			!String(values.name ?? '').trim() ||
			(values.sourceEntries as FormRow[]).length ||
			(values.targetEntries as FormRow[]).length ||
			values.isManualChange
				? undefined
				: 'В обмене должно быть хотя бы одно действие или ручное изменение',
	},
]

const sections = computed<FormSection[]>(() => [
	{ fields: [{ ...nameField, label: 'Название обмена' }, descriptionField] },
	{
		fields: [actionList('source'), actionSkipsField('sourceAllowActionSkips')],
	},
	{
		fields: [actionList('target'), actionSkipsField('targetAllowActionSkips')],
	},
	{ fields: [manualChangeField()] },
])

const onChange = (values: FormValues) => {
	hasSourceRows.value = (values.sourceEntries as FormRow[]).length > 0
	hasTargetRows.value = (values.targetEntries as FormRow[]).length > 0
}

const initial = computed<FormValues>(() => ({
	name: editing.value?.exchange?.name ?? '',
	description: editing.value?.exchange?.description ?? '',
	sourceEntries: actionsToForm(editing.value?.exchange?.sourceEntries ?? []),
	targetEntries: actionsToForm(editing.value?.exchange?.targetEntries ?? []),
	sourceAllowActionSkips:
		editing.value?.exchange?.sourceAllowActionSkips ?? false,
	targetAllowActionSkips:
		editing.value?.exchange?.targetAllowActionSkips ?? false,
	isManualChange: editing.value?.exchange?.isManualChange ?? false,
	sourceApplies: editing.value?.exchange?.sourceApplyMode ?? 'all',
	targetApplies: editing.value?.exchange?.targetApplyMode ?? 'all',
}))

const side = (
	refs: AdminExchange['sourceEntries'],
	mode: ApplyMode,
	optional: boolean,
) => {
	const changes = refs.map((r) => exchangeChange(r, resourcesStore.pointTypes))
	return {
		changes,
		labels: changes.map(changeText),
		optional,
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
			first: side(
				exchange.sourceEntries,
				exchange.sourceApplyMode,
				exchange.sourceAllowActionSkips,
			),
			second: side(
				exchange.targetEntries,
				exchange.targetApplyMode,
				exchange.targetAllowActionSkips,
			),
		}))
		.filter(
			({ exchange: x, first, second }) =>
				(!kind.value ||
					[...x.sourceEntries, ...x.targetEntries].some(
						(e) => e.resourceType === kind.value,
					)) &&
				[x.name, x.description, ...first.labels, ...second.labels].some((t) =>
					normalizeChangeSearch(t).includes(normalizeChangeSearch(query.value)),
				),
		),
)
const { rows, status, statuses } = useEntryStatus(matching)
const col = column<(typeof matching.value)[number]>
const columns = [
	col('Обмен', (r) => r.exchange.name),
	col('Стоимость', (r) => r.first.labels[0] ?? '—'),
	col('Результат', (r) => r.second.labels[0] ?? '—'),
]
const menuOf = (exchange: AdminExchange) =>
	entryMenu(
		exchange.deleted ? 'Обмен удалён' : undefined,
		() => {
			editing.value = { exchange }
		},
		(deleted) => store.setExchangeDeleted(exchange, deleted),
	)

const saving = usePageState('saving', false)
const onSave = async (values: FormValues) => {
	if (saving.value || sessionStore.isReadOnly || !editing.value) return
	const name = String(values.name).trim()

	const input = {
		name,
		description: String(values.description).trim(),
		sourceEntries: parsedRows(parseActions(values.sourceEntries as FormRow[])),
		sourceAllowActionSkips: values.sourceAllowActionSkips === true,
		targetAllowActionSkips: values.targetAllowActionSkips === true,
		isManualChange: values.isManualChange === true,
		sourceApplyMode: values.sourceApplies as ApplyMode,
		targetEntries: parsedRows(parseActions(values.targetEntries as FormRow[])),
		targetApplyMode: values.targetApplies as ApplyMode,
	}

	saving.value = true
	try {
		const saved = await store.saveExchange(editing.value?.exchange?.id, input)
		if (saved) {
			savedId.value = saved.id
			if (!editing.value?.exchange && status.value === 'deleted')
				status.value = 'active'
			editing.value = undefined
		}
	} finally {
		saving.value = false
	}
}

const { loadingRows, failedRows, loadRows } = useAdminRows(() =>
	store.loadExchanges(),
)
void loadRows()
const savedId = usePageState<number | string>('saved')
</script>

<template>
	<AdminList
		:identify="(r) => r.exchange.id"
		:name="(r) => r.exchange.name"
		:menu="(r) => menuOf(r.exchange)"
		:disabled-reason="sessionStore.readOnlyReason"
		:summary="(r) => (r.deleted ? 'Удалено' : undefined)"
		v-model:status="status"
		:statuses
		@clear="kind = ''"
		:has-entries="!!store.exchanges.length"
		motif="exchanges"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location="pages['admin-exchanges']"
		@add="editing = {}"
		:filters="[kind]"
		:columns="columns"
		title="Обмены"
		empty="Обменов пока нет."
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить обмены.' : undefined"
		@retry="loadRows"
	>
		<template #fields>
			<UiPicker
				v-model="kind"
				:active="!!kind"
				label="Тип ресурса"
				:options="resources"
			/>
		</template>
		<template #default="{ row }">
			<UiBadge v-if="row.deleted" tone="danger">Удалено</UiBadge>
			<UiBadge v-if="row.exchange.isManualChange">Ручное изменение</UiBadge>
			<p v-if="row.exchange.description">{{ row.exchange.description }}</p>
			<template v-for="key in ['first', 'second'] as const" :key="key">
				<h3>{{ key === 'first' ? 'Стоимость' : 'Результат' }}</h3>
				<p v-if="row[key].selection">{{ row[key].selection }}</p>
				<UiBadge v-if="row[key].optional">Можно пропускать</UiBadge>
				<div v-for="(change, i) in row[key].changes" :key="i">
					<UiChange :change />
				</div>
				<span v-if="!row[key].changes.length">{{
					key === 'first' ? 'Бесплатно' : 'Нет действий'
				}}</span>
			</template>
		</template>
		<template #editor v-if="editing">
			<FormDialog
				inline
				:busy="saving"
				:location="pages['admin-exchanges'].children.entry"
				:open="!!editing"
				:title="
					editing?.exchange ? `Изменить «${editing.exchange.name}»` : undefined
				"
				:submit-label="editing?.exchange ? 'Сохранить' : 'Создать'"
				:sections
				:checks
				:initial
				@close="editing = undefined"
				@change="onChange"
				@save="onSave"
			/>
		</template>
	</AdminList>
</template>
