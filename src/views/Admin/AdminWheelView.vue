<script setup lang="ts">
import { providePageTab, usePageState } from '../../composables/usePageState'
import { useResourceCard } from '../../composables/useResourceCard'
import { computed, ref, watch } from 'vue'
import { useSessionStore } from '../../stores/sessionStore'
import { useAdminWheelStore } from '../../stores/adminWheelStore'
import { interfacePages as pages } from '../../interface/application'
import {
	nameField,
	descriptionField,
	actionSkipsField,
	manualChangeField,
} from '../../components/formDialog'
import { applyModeOptions } from '../../utils/applyMode'
import {
	actionsToForm,
	parseActions,
	parsedRows,
	problemOf,
} from '../../utils/formRows'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import WheelGroups from './components/WheelGroups.vue'
import CatalogBrowser from '../Catalog/CatalogBrowser.vue'
import { wheelEntry } from '../../components/catalogTable'
import { wheelEntries, type Index } from '../Catalog/catalog'
import type {
	WheelCatalogGroup,
	WheelCatalogEntry,
	ApplyMode,
} from '../../api-facade/contracts'
import type {
	FormField,
	FormSection,
	FormValues,
	FormRow,
} from '../../components/formDialog'
import UiTabs from '../../components/ui/UiTabs.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import { motifs } from './components/headers'

const { trigger } = useResourceCard()
const store = useAdminWheelStore()
const session = useSessionStore()
const places = pages['admin-wheel'].children
const catalog = ref<InstanceType<typeof CatalogBrowser>>()
const tabs = (['changes', 'changeGroups', 'games', 'gameGroups'] as const).map(
	(value) => ({ value, label: places[value].label }),
)
const tab = usePageState('tab', 'changes')
providePageTab(() => tab.value)
const showGroups = computed(
	() => tab.value === 'changeGroups' || tab.value === 'gameGroups',
)
const kind = computed(() =>
	tab.value === 'games' || tab.value === 'gameGroups' ? 'games' : 'changes',
)
const entries = computed(() => wheelEntries(store.groups))
const index: Index = new Map()
watch([kind, () => session.season?.id], () => store.load(kind.value), {
	immediate: true,
})

const changes = computed(() => store.kind === 'changes')
const editable = computed(() => store.groups.filter((g) => !g.system))
const dialog = ref<{ entry?: WheelCatalogEntry; target?: WheelCatalogGroup }>()

const removal = ref<{ group: WheelCatalogGroup; entry: WheelCatalogEntry }>()
const hasRows = ref(false)
function addEntry(target?: WheelCatalogGroup) {
	if (!editable.value.length) return
	dialog.value = {
		target:
			target ?? (editable.value.length === 1 ? editable.value[0] : undefined),
	}
	hasRows.value = false
}
function selectEntry(group: WheelCatalogGroup, id: number, remove = false) {
	const entry = group.entries.find((e) => e.id === id)
	if (!entry || group.system || session.isReadOnly) return
	if (remove) removal.value = { group, entry }
	else {
		dialog.value = { entry, target: group }
		hasRows.value = !!entry.entries.length
	}
}
const initial = computed(() => {
	const e = dialog.value?.entry
	return {
		name: e?.name ?? '',
		group: String(dialog.value?.target?.id ?? ''),
		description: e?.description ?? '',
		entries: e ? actionsToForm(e.entries) : [],
		allowActionSkips: e?.allowActionSkips ?? false,
		isManualChange: e?.isManualChange ?? false,
		applies: e?.applyMode ?? 'all',
	}
})
const sections = computed<FormSection[]>(() => {
	const fields: FormField[] = dialog.value?.entry
		? [nameField]
		: [
				{
					key: 'group',
					label: 'Группа',
					type: 'select',
					required: 'группу',
					options: editable.value.map((g) => ({
						label: g.name,
						resource: { kind: 'group' as const, group: g },
						value: String(g.id),
					})),
				},
				nameField,
			]
	if (!changes.value) return [{ fields }]
	return [
		{ fields: [...fields, descriptionField] },
		{
			title: 'Когда выпал',
			aside: {
				key: 'applies',
				type: 'segment',
				label: 'Что применяется',
				options: applyModeOptions,
				disabled: !hasRows.value,
			},
			fields: [
				{
					key: 'entries',
					label: '',
					type: 'rows',
					variant: 'action',
					addLabel: 'Действие',
					check: (v) => problemOf(parseActions(v.entries as FormRow[])),
				},
				actionSkipsField(),
				manualChangeField(),
			],
		},
	]
})
async function save(v: FormValues) {
	if (session.isReadOnly || !dialog.value) return
	const { entry, target } = dialog.value
	const group = entry
		? target
		: editable.value.find((g) => String(g.id) === v.group)
	if (!group) return
	const input = {
		name: String(v.name).trim(),
		description: String(v.description ?? '').trim(),
		entries: changes.value
			? parsedRows(parseActions(v.entries as FormRow[]))
			: [],
		allowActionSkips: changes.value && !!v.allowActionSkips,
		isManualChange: changes.value && !!v.isManualChange,
		applyMode: (v.applies ?? 'all') as ApplyMode,
	}
	const old = new Set(group.entries.map((e) => e.id))
	if (await store.saveEntry(group, entry, input)) {
		dialog.value = undefined
		if (!entry)
			catalog.value?.focusEntry(
				group.id,
				store.groups
					.find((g) => g.id === group.id)
					?.entries.find((e) => !old.has(e.id))?.id,
			)
	}
}
async function confirmRemoval() {
	if (session.isReadOnly || !removal.value) return
	const { group, entry } = removal.value
	if (await store.removeEntry(group, entry)) removal.value = undefined
}
</script>
<template>
	<div class="choice-list">
		<UiPageHeader :location="pages['admin-wheel']" :motif="motifs.wheel" />
		<UiTabs
			v-model="tab"
			:items="tabs"
			arrow-navigation
			:aria-label="pages['admin-wheel'].label"
		/>
		<WheelGroups v-if="showGroups" :key="kind" />
		<CatalogBrowser
			:key="kind"
			v-if="!showGroups"
			ref="catalog"
			view="wheel"
			:kind
			:entries
			:groups="store.groups"
			:index
			:state="store.state"
			@retry="store.load()"
			admin
		>
			<template #add="{ group: target }">
				<UiButton
					icon="plus"
					:disabled="session.isReadOnly || store.busy || !editable.length"
					:title="
						session.readOnlyReason ||
						(!editable.length ? 'Сначала создайте группу' : undefined)
					"
					@click="addEntry(target)"
					>Добавить</UiButton
				>
			</template>
			<template #actions="{ group, entry }">
				<div class="tools">
					<UiIconButton
						icon="pencil"
						:label="changes ? 'Изменить пункт' : 'Изменить игру'"
						:disabled="session.isReadOnly || store.busy"
						@click="selectEntry(group, entry.id)"
					/>
					<UiIconButton
						icon="trash-2"
						:label="changes ? 'Удалить пункт' : 'Удалить игру'"
						:disabled="session.isReadOnly || store.busy"
						@click="selectEntry(group, entry.id, true)"
					/>
				</div>
			</template>
		</CatalogBrowser>
	</div>
	<FormDialog
		:location="changes ? places.entry : places.game"
		:open="!!dialog"
		:title="
			changes
				? dialog?.entry
					? 'Изменить пункт'
					: 'Новый пункт'
				: dialog?.entry
					? 'Изменить игру'
					: 'Добавить игру'
		"
		:submit-label="dialog?.entry ? 'Сохранить' : 'Добавить'"
		:sections
		:busy="store.busy"
		:initial
		@close="dialog = undefined"
		@save="save"
		@change="hasRows = !!($event.entries as FormRow[] | undefined)?.length"
	>
		<template v-if="dialog?.entry && dialog.target" #subtitle>
			<span v-bind="trigger({ kind: 'group', group: dialog.target })"
				>Группа «{{ dialog.target.name }}»</span
			>
		</template></FormDialog
	>
	<ConfirmDialog
		:location="changes ? places.removeEntry : places.removeGame"
		:open="!!removal"
		:busy="store.busy"
		:text="
			removal
				? {
						resource: {
							kind: 'catalog',
							view: 'wheel',
							entry: wheelEntry(removal.group, removal.entry),
						},
						name: removal.entry.name,
						after: ' больше не выпадет на колесе.',
					}
				: ''
		"
		@close="removal = undefined"
		@confirm="confirmRemoval"
	/>
</template>
<style scoped src="../../styles/choiceList.css"></style>
<style scoped>
.tools {
	display: flex;
	align-items: center;
	gap: 4px;
}
</style>
