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
import { computed } from 'vue'
import type { AdminExchange, ApplyMode } from '../../api-facade/contracts'
import {
	nameField,
	manualChangeField,
	descriptionField,
	type FormCheck,
	type FormSection,
	type FormValues,
} from '../../components/formDialog'
import ExchangePreview from '../Exchanges/components/ExchangePreview.vue'
import FormDialog from '../../components/FormDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import { useEntryStatus, entryMenu } from './components/useEntryStatus'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { actionDraft, actionsField, formActions } from '../../utils/actionDraft'
import { groupActions, hasGroups } from '../../utils/applyMode'
import ActionChoices from '../../components/ActionChoices.vue'
import UiChange from '../../components/ui/UiChange.vue'
import {
	exchangeChange,
	changeText,
	normalizeChangeSearch,
} from '../../utils/formatResource'

const sessionStore = useSessionStore()

const store = useAdminCatalogStore()
const resourcesStore = useResourcesStore()

/** the exchange that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = useEditorTarget<{ exchange?: AdminExchange }>()

const checks: FormCheck[] = [
	{
		fields: ['sourceEntries', 'targetEntries', 'isManualChange'],
		check: (values) =>
			!String(values.name ?? '').trim() ||
			formActions(values, 'sourceEntries').entries.length ||
			formActions(values, 'targetEntries').entries.length ||
			values.isManualChange
				? undefined
				: 'В обмене должно быть хотя бы одно действие или ручное изменение',
	},
]

const editor = pages['admin-exchanges'].children.entry
const tabs = [
	{ key: 'exchange', label: editor.children.basic.label },
	{ key: 'source', label: editor.children.source.label },
	{ key: 'target', label: editor.children.target.label },
]
const sections: FormSection[] = [
	{ fields: [{ ...nameField, label: 'Название обмена' }, descriptionField] },
	{
		tab: 'source',
		fields: [actionsField('sourceEntries', 'remove')],
	},
	{
		tab: 'target',
		fields: [actionsField('targetEntries'), manualChangeField()],
	},
]

const initial = computed<FormValues>(() => ({
	name: editing.value?.exchange?.name ?? '',
	description: editing.value?.exchange?.description ?? '',
	sourceEntries: actionDraft({
		entries: editing.value?.exchange?.sourceEntries,
		applyMode: editing.value?.exchange?.sourceApplyMode,
		allowActionSkips: editing.value?.exchange?.sourceAllowActionSkips,
		skipMissingRemovals: editing.value?.exchange?.sourceSkipMissingRemovals,
	}),
	targetEntries: actionDraft({
		entries: editing.value?.exchange?.targetEntries,
		applyMode: editing.value?.exchange?.targetApplyMode,
		allowActionSkips: editing.value?.exchange?.targetAllowActionSkips,
		skipMissingRemovals: editing.value?.exchange?.targetSkipMissingRemovals,
	}),
	isManualChange: editing.value?.exchange?.isManualChange ?? false,
}))

const side = (
	refs: AdminExchange['sourceEntries'],
	mode: ApplyMode,
	optional: boolean,
) => {
	const changes = refs.map((r) => exchangeChange(r, resourcesStore.pointTypes))
	return {
		changes,
		labels: [
			...changes.map(changeText),
			...refs.flatMap((r) =>
				r.choice ? [r.choice.groupName, r.choice.optionName] : [],
			),
		],
		optional,
		selection:
			hasGroups(refs) || mode !== 'all'
				? groupActions(refs, mode, optional)
				: undefined,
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
const exchangeInput = (values: FormValues) => {
	const name = String(values.name).trim()

	const source = formActions(values, 'sourceEntries')
	const target = formActions(values, 'targetEntries')
	return {
		name,
		description: String(values.description).trim(),
		sourceEntries: source.entries,
		sourceApplyMode: source.applyMode,
		sourceAllowActionSkips: source.allowActionSkips,
		sourceSkipMissingRemovals: source.skipMissingRemovals,
		targetEntries: target.entries,
		targetApplyMode: target.applyMode,
		targetAllowActionSkips: target.allowActionSkips,
		targetSkipMissingRemovals: target.skipMissingRemovals,
		isManualChange: values.isManualChange === true,
	}
}
const onSave = async (values: FormValues) => {
	if (saving.value || sessionStore.isReadOnly || !editing.value) return
	const input = exchangeInput(values)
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
		:editor-id="editing?.exchange?.id"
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
				<ActionChoices
					v-if="row[key].selection"
					:list="row[key].selection"
				/><template v-else>
					<UiBadge v-if="row[key].optional">Можно пропускать</UiBadge>
					<div v-for="(change, i) in row[key].changes" :key="i">
						<UiChange :change />
					</div>
					<span v-if="!row[key].changes.length">{{
						key === 'first' ? 'Бесплатно' : 'Нет действий'
					}}</span></template
				>
			</template>
		</template>
		<template #editor v-if="editing">
			<FormDialog
				inline
				:defer-missing="!editing.exchange"
				:busy="saving"
				:location="editor"
				:tabs
				:open="!!editing"
				:title="
					editing?.exchange ? `Изменить «${editing.exchange.name}»` : undefined
				"
				:submit-label="editing?.exchange ? 'Сохранить' : 'Создать'"
				:sections
				:checks
				:initial
				@close="editing = undefined"
				@save="onSave"
			>
				<template #preview="{ values, close }"
					><ExchangePreview :input="exchangeInput(values)" @close="close"
				/></template>
			</FormDialog>
		</template>
	</AdminList>
</template>
