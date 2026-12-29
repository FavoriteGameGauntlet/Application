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
		fields: ['entries', 'isManualChange'],
		check: (values) =>
			!String(values.name ?? '').trim() ||
			formActions(values, 'entries').entries.length ||
			values.isManualChange
				? undefined
				: 'В обмене должно быть хотя бы одно действие или ручное изменение',
	},
]

const editor = pages['admin-exchanges'].children.entry
const tabs = [
	{ key: 'exchange', label: editor.children.basic.label },
	{ key: 'actions', label: editor.children.actions.label },
]
const sections: FormSection[] = [
	{ fields: [{ ...nameField, label: 'Название обмена' }, descriptionField] },
	{
		tab: 'actions',
		fields: [actionsField('entries'), manualChangeField()],
	},
]

const initial = computed<FormValues>(() => ({
	name: editing.value?.exchange?.name ?? '',
	description: editing.value?.exchange?.description ?? '',
	entries: actionDraft(editing.value?.exchange),
	isManualChange: editing.value?.exchange?.isManualChange ?? false,
}))

const actionSummary = (
	refs: AdminExchange['entries'],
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
			actions: actionSummary(
				exchange.entries,
				exchange.applyMode,
				exchange.allowActionSkips,
			),
		}))
		.filter(
			({ exchange: x, actions }) =>
				(!kind.value || x.entries.some((e) => e.resourceType === kind.value)) &&
				[x.name, x.description, ...actions.labels].some((t) =>
					normalizeChangeSearch(t).includes(normalizeChangeSearch(query.value)),
				),
		),
)
const { rows, status, statuses } = useEntryStatus(matching)
const col = column<(typeof matching.value)[number]>
const columns = [
	col('Обмен', (r) => r.exchange.name),
	col('Действия', (r) => r.actions.labels[0] ?? '—'),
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

	return {
		name,
		description: String(values.description).trim(),
		...formActions(values, 'entries'),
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
			<h3>Действия</h3>
			<ActionChoices
				v-if="row.actions.selection"
				:list="row.actions.selection"
			/><template v-else>
				<UiBadge v-if="row.actions.optional">Можно пропускать</UiBadge>
				<div v-for="(change, i) in row.actions.changes" :key="i">
					<UiChange :change />
				</div>
				<span v-if="!row.actions.changes.length">Нет действий</span></template
			>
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
