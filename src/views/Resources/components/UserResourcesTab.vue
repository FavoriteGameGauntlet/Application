<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { Login, ResourceKind } from '../../../api-facade/contracts'
import ConfirmDialog from '../../../components/ConfirmDialog.vue'
import FilterPanel from '../../../components/FilterPanel.vue'
import UseDialog from '../../../components/UseDialog.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
import UiTabs from '../../../components/ui/UiTabs.vue'
import { resourceInterface } from '../../../interface/application'
import { useJournalStore } from '../../../stores/journalStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import ItemSelection from './ItemSelection.vue'
import ResourceDrawer from './ResourceDrawer.vue'
import ResourceTable from './ResourceTable.vue'
import { resourceRows, type ResourceRow } from './resourceRows'
import { useResourceActions } from './useResourceActions'

const { kind } = defineProps<{ kind: ResourceKind }>()
const user = defineModel<string>('user', { required: true })
const store = useResourcesStore()
const session = useSessionStore()
const members = useMembersStore()
const journal = useJournalStore()
const users = computed(() =>
	members.users.map((p) => ({
		value: p.login,
		label: members.nameOf(p.login),
	})),
)
const query = ref('')
const effectStates = reactive(new Map<Login, 'effects' | 'pending'>())
const view = computed(() =>
	kind === 'effects' ? (effectStates.get(user.value) ?? 'effects') : kind,
)
function selectState(value: string | undefined) {
	if (value === 'effects' || value === 'pending')
		effectStates.set(user.value, value)
}
const inventory = computed(() => store.byUser[user.value])
const pending = computed(() => store.pendingEndChanges[user.value])
const catalog = computed(() =>
	kind === 'effects' ? store.catalogEntries.effects : undefined,
)
const effects = resourceInterface.effects.children
const retry = ref(0)
const failed = ref(false)
const loading = computed(
	() =>
		!inventory.value ||
		(kind === 'effects' &&
			(!catalog.value || !pending.value || !effectStates.has(user.value))),
)
const states = computed(() => [
	{ value: 'effects', label: 'Активные' },
	{
		value: 'pending',
		label: effects.pending.label,
		mark:
			!failed.value &&
			!loading.value &&
			pending.value?.length &&
			!session.isReadOnly &&
			store.canApplyEndChange(user.value)
				? 'Есть изменения, которые можно применить'
				: undefined,
	},
])
watch(
	[user, () => journal.revision, retry],
	async ([login], _, onCleanup) => {
		let active = true
		onCleanup(() => {
			active = false
		})
		failed.value = false
		try {
			await Promise.all([
				store.loadUser(login),
				kind === 'effects' && store.loadPendingEndChanges(login),
				kind === 'effects' && store.loadCatalogEntries(kind),
			])
			if (active && kind === 'effects' && !effectStates.has(login)) {
				const onlyPending =
					!inventory.value?.effects.length && pending.value?.length
				effectStates.set(login, onlyPending ? 'pending' : 'effects')
			}
		} catch (e) {
			if (!active) return
			failed.value = true
			useToastStore().error(e)
		}
	},
	{ immediate: true },
)

const rows = computed(() =>
	resourceRows(
		view.value,
		inventory.value,
		pending.value ?? [],
		catalog.value ?? [],
	),
)
const selectedId = ref<number>()
const itemId = ref<number>()
const selected = computed(() =>
	rows.value.find((row) => row.id === selectedId.value),
)
const selectedItem = computed(() =>
	selected.value?.kind === 'items'
		? selected.value.copies.find((item) => item.id === itemId.value)
		: undefined,
)
const {
	commands,
	dialog,
	closeDialog,
	subject,
	confirm,
	blocked,
	itemGroup,
	choosing,
	chosenId,
} = useResourceActions(user, rows)
const useLocation = computed(() =>
	kind === 'items'
		? resourceInterface.items.children.use
		: kind === 'perks'
			? resourceInterface.perks.children.use
			: effects.changes,
)
let origin: HTMLElement | undefined
function open(row: ResourceRow) {
	origin =
		document.activeElement instanceof HTMLElement
			? document.activeElement
			: undefined
	selectedId.value = row.id
	itemId.value =
		row.kind === 'items' && row.copies.length === 1
			? row.copies[0].id
			: undefined
}
function close() {
	selectedId.value = undefined
	itemId.value = undefined
	origin?.focus({ preventScroll: true })
	origin = undefined
}
function menu(row: ResourceRow): RowMenuItems {
	return [
		{ label: 'Открыть', icon: 'eye', select: () => open(row) },
		...commands(
			row,
			false,
			selected.value === row ? selectedItem.value : undefined,
		),
	]
}
watch(user, () => {
	query.value = ''
})
watch([user, view], closeDialog)
watch([user, view, query, failed], () => {
	selectedId.value = undefined
	itemId.value = undefined
	origin = undefined
})
watch(selected, (row) => {
	if (!row) {
		selectedId.value = undefined
		return
	}
	if (row.kind === 'items' && !selectedItem.value)
		itemId.value = row.copies.length === 1 ? row.copies[0].id : undefined
})
</script>
<template>
	<FilterPanel
		v-model:query="query"
		class="filters"
		:class="{ 'filters--effects': kind === 'effects' }"
		:aria-label="resourceInterface[kind].children.filters.label"
		search-label="Поиск по названию ресурса"
	>
		<UiPicker
			v-model="user"
			label="Игрок"
			:options="users"
			:title="members.nameOf(user)"
		/>
		<template v-if="kind === 'effects'" #actions>
			<UiField group label="Состояние">
				<UiTabs
					class="effect-states"
					variant="pill"
					arrow-navigation
					:model-value="view"
					:items="states"
					aria-label="Состояние эффектов"
					@update:model-value="selectState"
				/>
			</UiField>
		</template>
	</FilterPanel>
	<ResourceTable
		:key="view"
		:view
		:user
		:rows
		:query
		:menu
		:selected-id
		:loading
		:failed
		@open="open"
		@retry="retry++"
	/>
	<ResourceDrawer
		v-if="selected"
		:key="selected.id"
		v-model="itemId"
		:user
		:row="selected"
		:commands="commands(selected, true, selectedItem)"
		@close="close"
	/>
	<UseDialog
		v-if="subject"
		:key="'use-' + chosenId"
		:location="useLocation"
		:subject
		:submit-disabled="blocked"
		@close="closeDialog"
		@confirm="confirm"
	>
		<template v-if="itemGroup">
			<span v-if="choosing" class="caption">Выбери номер предмета</span>
			<ItemSelection
				v-model="chosenId"
				:copies="itemGroup.copies"
				:fixed="!choosing"
				require-uses
			/>
		</template>
	</UseDialog>
	<ConfirmDialog
		v-if="dialog?.command === 'discard' && itemGroup"
		:location="resourceInterface.items.children.discard"
		open
		:text="`«${itemGroup.name}» исчезнет без применения у игрока ${members.nameOf(user)}.`"
		:confirm-disabled="blocked"
		ok-label="Сбросить"
		@close="closeDialog"
		@confirm="confirm"
	>
		<template #details>
			<span v-if="choosing" class="caption">Выбери номер предмета</span>
			<ItemSelection
				v-model="chosenId"
				:copies="itemGroup.copies"
				:fixed="!choosing"
			/>
		</template>
	</ConfirmDialog>
	<ConfirmDialog
		v-if="dialog?.command === 'end'"
		:location="effects.end"
		open
		:text="`Завершить эффект «${dialog.row.name}» у игрока ${members.nameOf(user)}? При досрочном завершении изменения не применятся.`"
		:confirm-disabled="blocked"
		ok-label="Завершить"
		@close="closeDialog"
		@confirm="confirm"
	/>
</template>
<style scoped>
.filters {
	flex-shrink: 0;
}
.filters.filters--effects {
	flex-wrap: nowrap;
}
.filters--effects :deep(.filter-panel__actions) {
	flex: none;
}
.filters--effects :deep(.filter-panel__search) {
	min-width: 0;
}
.effect-states {
	padding-block: 3px;
	white-space: nowrap;
}
.effect-states :deep(.ui-tabs__tab:hover) {
	color: var(--text-strong);
}
.caption {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
}
</style>
