<script setup lang="ts">
import { usePageState } from '../../../composables/usePageState'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Login, ResourceKind } from '../../../api-facade/contracts'
import ConfirmDialog from '../../../components/ConfirmDialog.vue'
import { actionSummary } from '../../../components/catalogDetails'
import { effectContent, perkContent } from '../../../components/resourceContent'
import type { ResourceRowContent } from '../../../components/ResourceRow.vue'
import { formatMoment } from '../../../utils/format'
import UseDialog from '../../../components/UseDialog.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import { resourceInterface } from '../../../interface/application'
import { useJournalStore } from '../../../stores/journalStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import ItemSelection from './ItemSelection.vue'
import ResourceDetails from './ResourceDetails.vue'
import ResourceBrowser from './ResourceBrowser.vue'
import {
	columns,
	rowCard,
	resourceRows,
	type ResourceRow,
} from './resourceRows'
import { useResourceActions } from './useResourceActions'
import { useResourceList } from './useResourceList'

const { kind } = defineProps<{ kind: ResourceKind }>()
const user = defineModel<string>('user', { required: true })
const store = useResourcesStore()
const session = useSessionStore()

const journal = useJournalStore()
const members = useMembersStore()

const effectStates = usePageState(
	'effectStates',
	new Map<Login, 'effects' | 'pending'>(),
).value
const view = computed(() =>
	kind === 'effects' ? (effectStates.get(user.value) ?? 'effects') : kind,
)
const { scope, order, reset } = useResourceList(user, () => view.value)
function defaultState(login: Login) {
	return !store.byUser[login]?.effects.length &&
		store.pendingEndChanges[login]?.length
		? 'pending'
		: 'effects'
}
function resetFilters() {
	if (kind !== 'effects') return reset()
	const state = defaultState(session.login)
	reset(state)
	if (effectStates.has(session.login)) effectStates.set(session.login, state)
}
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
const states = [
	{ value: 'effects', label: 'Активные' },
	{ value: 'pending', label: effects.pending.label },
]
const route = useRoute()
const router = useRouter()
const openPending = computed(
	() =>
		kind === 'effects' &&
		route.query.pending === '1' &&
		user.value === session.login,
)
watch(
	openPending,
	(open) => {
		if (!open) return
		selectState('pending')
		// Consume the notification link so it works again on the same tab.
		void router.replace({ query: { ...route.query, pending: undefined } })
	},
	{ immediate: true },
)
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
				effectStates.set(login, defaultState(login))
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
const itemId = ref<number>()
const slotsLeft = computed(() =>
	kind === 'items' && !loading.value && !failed.value
		? store.itemSlotsLeft(user.value)
		: undefined,
)
function content(row: ResourceRow): ResourceRowContent {
	switch (row.kind) {
		case 'items':
			return {
				name: row.name,
				brief: actionSummary(row.copies[0]),
				count: { value: row.copies.length },
			}
		case 'perks':
			return perkContent(row.perk)
		case 'effects':
			return effectContent(
				row.effect,
				store.effectTimeLeft(user.value, row.effect, 'мин'),
				row.entry?.endCondition,
			)
		case 'pending': {
			const time = formatMoment(row.change.completedDate)
			return {
				name: row.name,
				brief: actionSummary(row.change),
				facts: [
					{ text: time, icon: 'clock', label: 'Эффект завершён ' + time },
				],
			}
		}
	}
}
const empty = {
	items: 'Нет предметов',
	perks: 'Нет перков',
	effects: 'Нет активных эффектов',
	pending: 'Нет ожидающих эффектов',
}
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
function menu(row: ResourceRow, selected: boolean) {
	return commands(row, false, selected ? itemId.value : undefined)
}
watch([user, view], () => {
	closeDialog()
	itemId.value = undefined
})
</script>
<template>
	<ResourceBrowser
		:key="scope"
		v-model:order="order"
		:state-active="kind === 'effects' && view !== defaultState(user)"
		@reset="resetFilters"
		:kind
		:show-all="openPending"
		v-model:user="user"
		:rows
		:columns="columns[view]"
		:content
		:menu
		:loading
		:failed
		:empty="empty[view]"
		@retry="retry++"
		@change="itemId = undefined"
	>
		<template v-if="kind === 'effects'" #state>
			<UiPicker
				label="Состояние"
				:model-value="view"
				:options="states"
				:active="view !== defaultState(user)"
				@update:model-value="selectState"
			/>
		</template>
		<template v-if="slotsLeft !== undefined" #actions>
			<span class="slots"
				>Свободно мест <b>{{ slotsLeft }}</b></span
			>
		</template>
		<template #default="{ row }">
			<ResourceDetails
				:key="row.id"
				v-model="itemId"
				:user
				:row
				:commands="commands(row, true, itemId)"
			/>
		</template>
	</ResourceBrowser>
	<UseDialog
		v-if="subject"
		:location="useLocation"
		:subject
		:submit-disabled="blocked"
		@close="closeDialog"
		@confirm="confirm"
	>
		<template v-if="itemGroup && choosing">
			<span class="caption">Выбери экземпляр предмета</span>
			<ItemSelection
				v-model="chosenId"
				:copies="itemGroup.copies"
				require-uses
				preview-use
			/>
		</template>
	</UseDialog>
	<ConfirmDialog
		v-if="dialog?.command === 'discard' && itemGroup"
		:location="resourceInterface.items.children.discard"
		open
		:text="{
			resource: rowCard(dialog.row),
			name: itemGroup.name,
			after: ` будет удалён у игрока ${members.nameOf(user)} без применения.`,
		}"
		:confirm-disabled="blocked"
		@close="closeDialog"
		@confirm="confirm"
	>
		<template v-if="choosing" #details>
			<span class="caption">Выбери экземпляр предмета</span>
			<ItemSelection v-model="chosenId" :copies="itemGroup.copies" />
		</template>
	</ConfirmDialog>
	<ConfirmDialog
		v-if="dialog?.command === 'end'"
		:location="effects.end"
		open
		:text="{
			resource: rowCard(dialog.row),
			before: 'Завершить эффект ',
			name: dialog.row.name,
			after: ` у игрока ${members.nameOf(user)}? При досрочном завершении изменения не применятся.`,
		}"
		:confirm-disabled="blocked"
		ok-label="Завершить"
		@close="closeDialog"
		@confirm="confirm"
	/>
</template>
<style scoped>
.slots {
	color: var(--text-muted);
	font: var(--type-body-sm);
	white-space: normal;
	text-align: right;
}
.slots b {
	color: var(--text-strong);
	font: var(--type-mono);
}
.caption {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
}
</style>
