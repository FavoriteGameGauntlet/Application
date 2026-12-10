<script setup lang="ts">
import { useSessionStore } from '../../stores/sessionStore'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type {
	CatalogOption,
	ChangeRow,
	RewardRule,
	RewardTrigger,
} from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import ListHead from '../../components/ListHead.vue'
import type {
	FormCheck,
	FormRow,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import UiButton from '../../components/ui/UiButton.vue'
import UiChange from '../../components/ui/UiChange.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { interfacePages } from '../../interface/application'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import {
	duplicateRewardMessage,
	useRewardsStore,
} from '../../stores/rewardsStore'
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
import { rewardChange } from '../../utils/formatResource'
import { LoadingStatus, makeLoadingState } from '../../utils/loadingState'

const sessionStore = useSessionStore()

const location = interfacePages['admin-rewards']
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

const optionsOf = (targets: CatalogOption[]) =>
	targets.map(({ id, name }) => ({ value: String(id), label: name }))

const filters = computed(() => ({
	'point-type': {
		any: 'Любые очки',
		missing: 'Тип очков удалён',
		options: optionsOf(catalog.targets.points),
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
		options: optionsOf(catalog.targets.item),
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
					placeholder: 'Выбрать событие',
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
</script>

<template>
	<section class="rewards">
		<ListHead
			:add-disabled-reason="sessionStore.readOnlyReason"
			:location
			:count="isLoaded ? rewards.list.length : undefined"
			:no-add="!isLoaded"
			@add="openEditor()"
		/>
		<div v-if="isError" class="state" role="alert">
			<span>Не удалось загрузить правила наград.</span>
			<UiButton variant="secondary" @click="load">Повторить</UiButton>
		</div>
		<div v-else-if="!isLoaded" class="state" role="status">Загрузка…</div>
		<div v-else class="table" role="table" aria-label="Правила наград">
			<div class="row row--head" role="row">
				<span role="columnheader">Событие</span>
				<span role="columnheader">Уточнение</span>
				<span role="columnheader">Изменения</span>
			</div>
			<UiRowMenu
				v-for="rule in rewards.list"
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
				<span class="event" role="cell">{{
					triggerEventLabel(rule.trigger.eventKind)
				}}</span>
				<span class="filter" role="cell">{{ filterLabel(rule.trigger) }}</span>
				<template v-if="rule.entries.length">
					<div class="changes" role="cell">
						<UiChange
							v-for="(change, index) in rule.entries.map(rewardChange)"
							:key="index"
							:tone="change.tone"
							>{{ change.text }}</UiChange
						>
					</div>
				</template>
				<span v-else class="filter" role="cell">Без изменений</span>
			</UiRowMenu>
			<div v-if="!rewards.list.length" class="state" role="status">
				Правил наград пока нет.
			</div>
		</div>
	</section>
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
.rewards {
	display: grid;
	gap: 16px;
}

.table {
	container-type: inline-size;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.65fr);
	align-items: center;
	gap: 16px;
	min-height: 60px;
	padding: 14px 60px 14px 16px;
	border-top: 1px solid var(--border-subtle);
	overflow-wrap: anywhere;
}

.row--head {
	min-height: 0;
	padding-block: 12px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
	border: 0;
}

.row:not(.row--head):hover,
.row.ui-row-menu--open {
	background: var(--surface-sunken);
}

.event {
	font-weight: 600;
	color: var(--text-strong);
}

.filter,
.state {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.changes,
.state {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	min-width: 0;
}

.state {
	justify-content: center;
	gap: 12px;
	padding: 24px 16px;
}

@container (max-width: 515px) {
	.row--head {
		display: none;
	}
	.row {
		grid-template-columns: minmax(0, 1fr);
		gap: 5px;
	}
	.filter:empty {
		display: none;
	}
}
</style>
