<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import { triggerResource } from '../../components/catalogTable'
import { useResourceCard } from '../../composables/useResourceCard'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import AdminList from './components/AdminList.vue'
import { useSessionStore } from '../../stores/sessionStore'
import { computed, watch, onBeforeUnmount, onMounted, ref } from 'vue'
import type {
	CatalogOption,
	ChangeRow,
	RewardRule,
	RewardTrigger,
} from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import type {
	FormCheck,
	FormRow,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import UiChange from '../../components/ui/UiChange.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { interfacePages } from '../../interface/application'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { duplicateRewardMessage } from '../../api-facade/errors'
import { useRewardsStore } from '../../stores/rewardsStore'
import { useToastStore } from '../../stores/toastStore'
import {
	gameEndStateLabels,
	triggerEventGroups,
	triggerEventLabel,
	triggerFilterOf,
} from '../../utils/eventTrigger'
import {
	changeRowsToForm,
	parseRewardRows,
	problemOf,
	triggerFilterFromForm,
	triggerFilterValue,
	type Parsed,
} from '../../utils/formRows'
import { useResourcesStore } from '../../stores/resourcesStore'
import {
	changeText,
	rewardChange,
	normalizeChangeSearch,
} from '../../utils/formatResource'
import { LoadingStatus, makeLoadingState } from '../../utils/loadingState'

const { trigger } = useResourceCard()

const sessionStore = useSessionStore()

const location = interfacePages['admin-rewards']
const resources = useResourcesStore()
const changesOf = (rule: RewardRule) =>
	rule.entries.map((e) => rewardChange(e, resources.pointTypes))
const rewards = useRewardsStore()
const catalog = useAdminCatalogStore()
const toast = useToastStore()
const { status, isLoaded, isError } = makeLoadingState()
const opening = ref(false)
const editing = ref<{ rule?: RewardRule }>()
const removing = ref<RewardRule>()
const eventKind = ref('')
let disposed = false

onBeforeUnmount(() => {
	disposed = true
})

const optionsOf = (targets: CatalogOption[], kind?: 'points' | 'item') =>
	targets.map(({ id, name }) => ({
		value: String(id),
		label: name,
		resource: kind ? { kind, id } : undefined,
	}))

const filters = computed(() => ({
	'point-type': {
		any: 'Любые очки',
		missing: 'Тип очков удалён',
		options: optionsOf(catalog.targets.points, 'points'),
	},
	'end-state': {
		any: 'Любой исход',
		missing: 'Исход недоступен',
		options: Object.entries(gameEndStateLabels).map(([value, label]) => ({
			value,
			label,
		})),
	},
	exchange: {
		any: 'Любой обмен',
		missing: 'Обмен удалён',
		options: optionsOf(catalog.exchangeOptions),
	},
	item: {
		any: 'Любой предмет',
		missing: 'Предмет удалён',
		options: optionsOf(catalog.targets.item, 'item'),
	},
}))

const filterLabel = (trigger: RewardTrigger) => {
	const kind = triggerFilterOf(trigger.eventKind)
	if (!kind) return ''
	const value = triggerFilterValue(trigger)
	const { any, missing, options } = filters.value[kind]
	return value
		? (options.find((option) => option.value === value)?.label ?? missing)
		: any
}

const initial = computed<FormValues>(() => {
	const rule = editing.value?.rule
	return {
		eventKind: rule?.trigger.eventKind ?? '',
		filter: rule ? triggerFilterValue(rule.trigger) : '',
		entries: changeRowsToForm(rule?.entries ?? []),
	}
})

const entriesOf = (values: FormValues): Parsed<ChangeRow> => {
	const entries = parseRewardRows(
		(values.entries as FormRow[] | undefined) ?? [],
	)
	if ('problem' in entries) return entries
	const row = entries.value.findIndex(
		({ kind, targetId }) =>
			!catalog.targets[kind].some(({ id }) => id === targetId),
	)
	return row < 0
		? entries
		: {
				problem: {
					text: `В строке ${row + 1} нужно выбрать доступный ресурс`,
					row,
					cell: 'target',
				},
			}
}

const checks: FormCheck[] = [
	{
		fields: ['eventKind', 'filter'],
		check: ({ eventKind, filter }) =>
			rewards.list.some(
				({ id, trigger }) =>
					id !== editing.value?.rule?.id &&
					trigger.eventKind === eventKind &&
					triggerFilterValue(trigger) === (filter ?? ''),
			)
				? duplicateRewardMessage
				: undefined,
	},
]

const sections = computed<FormSection[]>(() => {
	const kind = triggerFilterOf(eventKind.value)
	const filter = kind ? filters.value[kind] : undefined
	const savedEvent = editing.value?.rule?.trigger.eventKind
	const groups =
		savedEvent &&
		!triggerEventGroups.some(({ options }) =>
			options.some(({ value }) => value === savedEvent),
		)
			? [
					...triggerEventGroups,
					{
						title: 'Другое',
						options: [{ value: savedEvent, label: savedEvent }],
					},
				]
			: triggerEventGroups
	return [
		{
			columns: 'repeat(2, minmax(0, 1fr))',
			fields: [
				{
					key: 'eventKind',
					type: 'select',
					label: 'Событие',
					required: 'событие',
					groups,
					clearOnSelect: 'filter',
				},
				{
					key: 'filter',
					type: 'select',
					label: 'Уточнение',
					disabled: !filter,
					placeholder:
						filter?.any ??
						(eventKind.value ? 'Без уточнения' : 'Сначала выбери событие'),
					options: filter
						? [{ value: '', label: filter.any }, ...filter.options]
						: [],
					check: ({ filter: value }) =>
						filter &&
						value &&
						!filter.options.some((option) => option.value === value)
							? { text: `${filter.missing}. Выбери другое уточнение.` }
							: undefined,
				},
			],
		},
		{
			fields: [
				{
					key: 'entries',
					type: 'rows',
					variant: 'reward',
					label: 'Изменения',
					check: (values) => problemOf(entriesOf(values)),
				},
			],
		},
	]
})

const load = async () => {
	status.value = LoadingStatus.LOADING
	try {
		await Promise.all([rewards.load(), catalog.loadTargets()])
		status.value = LoadingStatus.LOADED
	} catch (e) {
		status.value = LoadingStatus.ERROR
		if (!disposed) toast.error(e)
	}
}
onMounted(load)

const openEditor = async (id?: number) => {
	if (opening.value || rewards.busy) return
	opening.value = true
	try {
		const rule = id === undefined ? undefined : await rewards.get(id)
		if (disposed) return
		eventKind.value = rule?.trigger.eventKind ?? ''
		editing.value = { rule }
	} catch (e) {
		if (!disposed) toast.error(e)
	} finally {
		opening.value = false
	}
}

const menuOf = (rule: RewardRule): RowMenuItems => [
	{ label: 'Изменить', icon: 'pencil', select: () => openEditor(rule.id) },
	{
		label: 'Удалить',
		icon: 'trash-2',
		danger: true,
		select: () => {
			removing.value = rule
		},
	},
]

const save = async (values: FormValues) => {
	const entries = entriesOf(values)
	if ('problem' in entries) return
	const event = String(values.eventKind)
	const filter = typeof values.filter === 'string' ? values.filter : ''
	const trigger = { eventKind: event, ...triggerFilterFromForm(event, filter) }
	if (
		await rewards.save(editing.value?.rule?.id, {
			trigger,
			entries: entries.value,
		})
	)
		editing.value = undefined
}

const remove = async () => {
	if (removing.value && (await rewards.remove(removing.value.id)))
		removing.value = undefined
}
const query = usePageState('query', '')
const category = usePageState('category', '')
const eventOptions = computed(() =>
	choices(
		...Array.from(
			new Set(rewards.list.map((r) => r.trigger.eventKind)),
			(k) => [k, triggerEventLabel(k)],
		),
	),
)
watch([eventOptions, isLoaded], ([opts]) => {
	if (isLoaded.value && !opts.some((o) => o.value === category.value))
		category.value = ''
})
const col = column<RewardRule>
const columns = [
	col('Событие', (r) => triggerEventLabel(r.trigger.eventKind)),
	col('Уточнение', (r) => filterLabel(r.trigger) || null),
	col('Изменения', (r) => changesOf(r).map(changeText).join(' ')),
]

const rows = computed(() => {
	const q = normalizeChangeSearch(query.value)
	return rewards.list
		.filter((r) => !category.value || r.trigger.eventKind === category.value)
		.filter(
			(rule) =>
				!q ||
				[
					triggerEventLabel(rule.trigger.eventKind),
					filterLabel(rule.trigger),
					...rule.entries.map((entry) => entry.name),
					...changesOf(rule).map(changeText),
				].some((text) => normalizeChangeSearch(text).includes(q)),
		)
})
</script>

<template>
	<AdminList
		@clear="category = ''"
		motif="resources"
		:rows="rows"
		class="entries"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location
		:no-add="!isLoaded"
		@add="openEditor()"
		:columns="columns"
		:filters="[category]"
		title="Правила наград"
		empty="Правил наград пока нет."
		:busy="!isLoaded"
		:error="isError ? 'Не удалось загрузить правила наград.' : undefined"
		@retry="load"
	>
		<template #fields
			><UiPicker
				v-model="category"
				:active="!!category"
				label="Событие"
				:options="eventOptions" /></template
		><template #default="{ sorted }">
			<UiRowMenu
				show-trigger
				v-for="rule in sorted"
				:key="rule.id"
				class="row"
				role="row"
				label="Действия с правилом"
				:items="menuOf(rule)"
				:disabled-reason="
					sessionStore.readOnlyReason ??
					(opening || rewards.busy ? 'Выполняется запрос' : undefined)
				"
			>
				<span class="primary" role="cell">{{
					triggerEventLabel(rule.trigger.eventKind)
				}}</span>
				<span
					class="filter"
					role="cell"
					v-bind="trigger(triggerResource(rule.trigger))"
					>{{ filterLabel(rule.trigger) || '—' }}</span
				>
				<template v-if="rule.entries.length">
					<div class="table-cell-list" role="cell">
						<UiChange
							v-for="(change, index) in changesOf(rule)"
							:key="index"
							v-bind="trigger(change.resource)"
							:change="change"
						/>
					</div>
				</template>
				<span v-else class="filter" role="cell">Без изменений</span>
			</UiRowMenu>
		</template></AdminList
	>
	<FormDialog
		:location="location.children.entry"
		:open="!!editing"
		:title="editing?.rule ? 'Изменить правило' : undefined"
		:submit-label="editing?.rule ? 'Сохранить' : 'Создать'"
		:width="600"
		:sections
		:checks
		:initial
		:busy="rewards.busy"
		@change="eventKind = String($event.eventKind ?? '')"
		@close="editing = undefined"
		@save="save"
	/>
	<ConfirmDialog
		:location="location.children.remove"
		:open="!!removing"
		text="После удаления это правило перестанет срабатывать."
		:busy="rewards.busy"
		@close="removing = undefined"
		@confirm="remove"
	/>
</template>

<style scoped>
.entries {
	--columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.65fr);
}

.row.ui-row-menu--open {
	background: var(--surface-sunken);
}

.event {
	font-weight: 600;
	color: var(--text-strong);
}

.filter {
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
