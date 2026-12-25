<script setup lang="ts">
import { useEditorTarget } from '../../composables/useEditorDraft'
import { useTriggerCatalog } from '../../composables/useTriggerCatalog'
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
	ChangeRow,
	RewardRule,
	RewardTrigger,
} from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import type {
	FormTab,
	FormRow,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import ChangeList from '../../components/ChangeList.vue'
import type { RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { interfacePages } from '../../interface/application'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { duplicateRewardMessage } from '../../api-facade/errors'
import { useRewardsStore } from '../../stores/rewardsStore'
import { useToastStore } from '../../stores/toastStore'
import {
	triggerEventLabel,
	triggerIcon,
	triggerKey,
	triggerSubject,
	subjectKind,
	subjectLabels,
} from '../../utils/eventTrigger'
import { triggerDetail } from '../../utils/perkTrigger'
import {
	changeRowsToForm,
	parseRewardRows,
	problemOf,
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
const triggerCatalog = useTriggerCatalog()
watch(
	() => rewards.list.some((r) => subjectKind(r.trigger.eventKind) === 'wheel'),
	(needed) => {
		if (needed) void triggerCatalog.loadWheels()
	},
	{ immediate: true },
)
const toast = useToastStore()
const { status, isLoaded, isError } = makeLoadingState()
const opening = ref(false)
const editing = useEditorTarget<{ rule?: RewardRule }>()
const removing = ref<RewardRule>()
const tabs: FormTab[] = [
	{ key: 'event', label: location.children.entry.children.trigger.label },
	{ key: 'entries', label: location.children.entry.children.entries.label },
]
let disposed = false

onBeforeUnmount(() => {
	disposed = true
})

function filterLabel(t: RewardTrigger) {
	const kind = subjectKind(t.eventKind)
	const id = triggerSubject(t)
	if (t.eventKind === 'game_ended') return triggerDetail(t) || 'Любой исход'
	if (!kind) return ''
	if (!id) return subjectLabels[kind][1]
	return triggerDetail(t, triggerCatalog.nameOf(t))
}
const initial = computed<FormValues>(() => {
	const rule = editing.value?.rule
	return {
		rewardTrigger: [rule?.trigger ?? { eventKind: '' }],
		entries: changeRowsToForm(rule?.entries ?? []),
	}
})

const entriesOf = (values: FormValues): Parsed<ChangeRow> => {
	const entries = parseRewardRows(
		(values.entries as FormRow[] | undefined) ?? [],
	)
	if ('problem' in entries) return entries
	if (!entries.value.length)
		return { problem: { text: 'Добавь изменение в награду', missing: true } }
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

const sections = computed<FormSection[]>(() => [
	{
		tab: 'event',
		fields: [
			{
				key: 'rewardTrigger',
				type: 'triggers',
				label: 'Событие',
				rewardId: editing.value?.rule?.id,
				check: (values) => {
					const [current] = values.rewardTrigger as RewardTrigger[]
					if (
						current &&
						rewards.list.some(
							({ id, trigger }) =>
								id !== editing.value?.rule?.id &&
								triggerKey(trigger) === triggerKey(current),
						)
					)
						return { text: duplicateRewardMessage, row: 0, control: 'event' }
				},
			},
		],
	},
	{
		tab: 'entries',
		fields: [
			{
				key: 'entries',
				type: 'rows',
				variant: 'reward',
				detail: 'reward',
				label: 'Состав награды',
				check: (values) => problemOf(entriesOf(values)),
			},
		],
	},
])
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
	const [trigger] = values.rewardTrigger as RewardTrigger[]
	const saved = await rewards.save(editing.value?.rule?.id, {
		trigger,
		entries: entries.value,
	})
	if (saved && typeof saved === 'object') {
		savedId.value = saved.id
		editing.value = undefined
	}
}

const remove = async () => {
	if (removing.value && (await rewards.remove(removing.value.id)))
		removing.value = undefined
}
const query = usePageState('query', '')
const category = usePageState('category', '')
const composition = usePageState('composition', '')
const compositionOptions = choices(
	['points', 'С очками'],
	['item', 'С предметами'],
)
const eventOptions = computed(() => [
	{ value: '', label: 'Все' },
	...Array.from(
		new Set(rewards.list.map((r) => r.trigger.eventKind)),
		(value) => ({
			value,
			label: triggerEventLabel(value),
			icon: triggerIcon(value),
		}),
	),
])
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
			(r) =>
				!composition.value ||
				r.entries.some((e) => e.kind === composition.value),
		)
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
const savedId = usePageState<number | string>('saved')
</script>

<template>
	<AdminList
		:editor-id="editing?.rule?.id"
		:identify="(r) => r.id"
		:name="(r) => triggerEventLabel(r.trigger.eventKind)"
		:icon="(r) => triggerIcon(r.trigger.eventKind)"
		:summary="(r) => filterLabel(r.trigger)"
		:menu="menuOf"
		:disabled-reason="
			sessionStore.readOnlyReason ??
			(opening || rewards.busy ? 'Выполняется запрос' : undefined)
		"
		@clear="category = composition = ''"
		motif="rewards"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location
		@add="openEditor()"
		:columns="columns"
		:filters="[category, composition]"
		title="Награды"
		empty="Правил наград пока нет."
		:busy="!isLoaded"
		:error="isError ? 'Не удалось загрузить правила наград.' : undefined"
		@retry="load"
	>
		<template #fields>
			<UiPicker
				v-model="category"
				:active="!!category"
				label="Событие"
				:panel-width="330"
				:options="eventOptions"
			/>
			<UiPicker
				v-model="composition"
				:active="!!composition"
				label="Состав"
				:options="compositionOptions"
			/>
		</template>
		<template #default="{ row: rule }">
			<template v-if="filterLabel(rule.trigger)">
				<h3>
					{{
						rule.trigger.eventKind === 'game_ended'
							? 'Исход игры'
							: subjectLabels[subjectKind(rule.trigger.eventKind)!][0]
					}}
				</h3>
				<span v-bind="trigger(triggerResource(rule.trigger))">
					{{ filterLabel(rule.trigger) }}
				</span>
			</template>
			<h3>Изменения</h3>
			<ChangeList
				v-if="rule.entries.length"
				class="changes"
				:changes="changesOf(rule)"
			/>
			<span v-else>Без изменений</span>
		</template>
		<template #editor v-if="editing">
			<FormDialog
				inline
				:location="location.children.entry"
				:open="!!editing"
				:title="editing?.rule ? 'Изменить правило' : undefined"
				:submit-label="editing?.rule ? 'Сохранить' : 'Создать'"
				:sections
				:tabs
				:initial
				:busy="rewards.busy"
				@close="editing = undefined"
				@save="save"
			/>
		</template>
	</AdminList>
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
.changes {
	flex-flow: column nowrap;
	align-items: flex-start;
	gap: var(--space-2);
}
</style>
