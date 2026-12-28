<script setup lang="ts">
import { providePanelState, providePageTab } from '../composables/usePageState'
import { computed, ref, useTemplateRef, watch, toRefs } from 'vue'
import { partyInterface, resourceInterface } from '../interface/application'
import { useJournalStore } from '../stores/journalStore'
import { useMembersStore } from '../stores/membersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import { useToastStore } from '../stores/toastStore'
import { useResourceCard } from '../composables/useResourceCard'
import ResourceList from './ResourceList.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import UiOptionList from './ui/UiOptionList.vue'
import UiPopover from './ui/UiPopover.vue'
import UiTableHeader from './ui/UiTableHeader.vue'
import UiTabs from './ui/UiTabs.vue'
import UiUserAvatar from './ui/UiUserAvatar.vue'

defineProps<{ pinned: boolean }>()
defineEmits<{ close: []; pin: [] }>()
const closeButton = useTemplateRef('closeButton')
defineExpose({
	focusClose: () => closeButton.value?.$el.focus({ preventScroll: true }),
})

const kinds = ['items', 'points', 'perks', 'effects'] as const
type ResourceCategory = (typeof kinds)[number]
const resourceCategories = kinds.map((value) => ({
	value,
	label: resourceInterface[value].label,
	icon: resourceInterface[value].icon,
}))

const journalStore = useJournalStore()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()
const session = useSessionStore()

const { user, category, queries } = toRefs(
	providePanelState('resources-panel', {
		user: session.login,
		category: 'items' as ResourceCategory,
		queries: new Map<string, string>(),
	}),
)
const listKey = computed(() => JSON.stringify([user.value, category.value]))
providePageTab(() => listKey.value)
const query = computed({
	get: () => queries.value.get(listKey.value) ?? '',
	set: (text: string) => queries.value.set(listKey.value, text),
})
const playersOpen = ref(false)
const playerButton = useTemplateRef<HTMLButtonElement>('playerButton')
const searchButton = useTemplateRef('searchButton')
const searchBox = useTemplateRef<HTMLDivElement>('searchBox')
const editing = ref(false)
const showSearch = computed(() => editing.value || Boolean(query.value.trim()))
function selectPlayer(login: string) {
	user.value = login
	playersOpen.value = false
	playerButton.value?.focus({ preventScroll: true })
}
function openSearch() {
	if (!showSearch.value) {
		editing.value = true
		return
	}
	if (!query.value.trim()) return clearSearch()
	searchBox.value?.querySelector('input')?.focus()
}
function clearSearch() {
	query.value = ''
	editing.value = false
	searchButton.value?.$el.focus({ preventScroll: true })
}
function onBlur() {
	editing.value = false
	if (!query.value.trim()) query.value = ''
}
const currentName = computed(() => membersStore.nameOf(user.value))

const emptyLabels = {
	items: 'Нет предметов',
	points: 'Нет очков',
	perks: 'Нет перков',
	effects: 'Нет эффектов',
}
const { close, previewPlayer } = useResourceCard()

const loadFailed = ref(false)
const selected = computed(() => resourcesStore.byUser[user.value])

watch(
	() => membersStore.userOptions,
	(options) => {
		if (!options.some((option) => option.value === user.value))
			user.value = session.login
	},
	{ immediate: true },
)

const emptyLabel = computed(() => {
	if (loadFailed.value) return 'Не удалось загрузить ресурсы'
	if (!selected.value) return 'Загрузка…'
	return query.value.trim() ? 'Ничего не найдено' : emptyLabels[category.value]
})

const retry = ref(0)
watch(
	[category, () => journalStore.revision, retry],
	async ([kind]) => {
		if (kind !== 'effects') return
		try {
			await resourcesStore.loadCatalogEntries('effects')
		} catch (e) {
			useToastStore().error(e)
		}
	},
	{ immediate: true },
)
watch(
	[user, () => journalStore.revision, retry],
	async ([login], _, onCleanup) => {
		if (!login) return
		let active = true
		onCleanup(() => {
			active = false
		})
		loadFailed.value = false
		try {
			await resourcesStore.loadUser(login)
		} catch (e) {
			if (!active) return
			loadFailed.value = true
			useToastStore().error(e)
		}
	},
	{ immediate: true },
)

watch([user, category], () => {
	editing.value = false
})

watch([user, category, query, playersOpen, () => journalStore.revision], close)
</script>

<template>
	<aside
		class="player-panel"
		:aria-label="partyInterface.children.resources.label"
	>
		<header class="player-panel__head">
			<h2>{{ partyInterface.children.resources.label }}</h2>
			<UiIconButton
				size="sm"
				icon="pin"
				:variant="pinned ? 'secondary' : 'ghost'"
				:label="pinned ? 'Открепить панель' : 'Закрепить панель'"
				:aria-pressed="pinned"
				@click="$emit('pin')"
			/>
			<UiIconButton
				ref="closeButton"
				icon="x"
				size="sm"
				label="Закрыть ресурсы игрока"
				@click="$emit('close')"
			/>
		</header>

		<UiTabs
			v-model="category"
			class="player-panel__tools"
			:items="resourceCategories"
			variant="pill"
			icons-only
			arrow-navigation
			aria-label="Тип ресурса"
		/>
		<div class="player-actions">
			<button
				ref="playerButton"
				class="player-summary"
				type="button"
				:aria-label="'Выбрать игрока. ' + currentName"
				aria-haspopup="listbox"
				:aria-expanded="playersOpen"
				v-bind="previewPlayer(playersOpen ? undefined : user)"
				@click="playersOpen = !playersOpen"
				@keydown.down.prevent="playersOpen = true"
			>
				<UiUserAvatar
					title=""
					:name="currentName"
					:color="membersStore.colorOf(user)"
					:src="membersStore.avatarOf(user)"
					:size="24"
				/>
				<span data-card-label>{{ currentName }}</span>
				<UiIcon
					:name="playersOpen ? 'chevron-up' : 'chevron-down'"
					:size="16"
				/>
			</button>
			<UiIconButton
				ref="searchButton"
				type="button"
				size="sm"
				icon="search"
				label="Поиск ресурсов"
				:variant="showSearch ? 'secondary' : 'ghost'"
				:aria-expanded="showSearch"
				aria-controls="resource-search"
				@mousedown.prevent
				@click="openSearch"
			/>
		</div>
		<UiPopover
			:anchor="playerButton"
			:open="playersOpen"
			:min-width="238"
			@close="playersOpen = false"
		>
			<UiOptionList
				:groups="[{ options: membersStore.userOptions }]"
				:selected="user"
				@select="selectPlayer"
			/>
		</UiPopover>
		<div
			v-if="showSearch"
			id="resource-search"
			ref="searchBox"
			class="resource-search"
			@keydown.esc.stop.prevent="!$event.isComposing && clearSearch()"
		>
			<UiInput
				v-model="query"
				clear-search
				@clear="clearSearch"
				compact
				:auto-focus="editing"
				aria-label="Поиск ресурсов"
				placeholder="Поиск ресурсов"
				autocomplete="off"
				@focus="editing = true"
				@blur="onBlur"
				@keydown.enter.prevent="
					!$event.isComposing && searchButton?.$el.focus()
				"
			/>
		</div>
		<ResourceList :key="listKey" :resources="selected" :category :query>
			<template #header="{ count }">
				<UiTableHeader
					class="player-panel__header"
					:title="resourceInterface[category].label"
					:count
					count-label="Количество ресурсов"
					live-count
				/>
			</template>
			<template #empty>
				<div class="empty" role="status">
					{{ emptyLabel }}
					<UiButton
						v-if="loadFailed"
						size="sm"
						variant="outline"
						@click="retry++"
						>Повторить</UiButton
					>
				</div>
			</template>
		</ResourceList>
	</aside>
</template>

<style scoped>
.player-panel {
	height: 100%;
	display: flex;
	flex-direction: column;
	background: var(--surface-page);
	font: var(--type-body-sm);
	color: var(--text-strong);
	border-left: 1px solid var(--border-subtle);
}
.player-panel__head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--space-1);
	height: var(--space-16);
	padding-inline: var(--list-panel-inset);
	padding-bottom: var(--space-2);
}
.player-panel__head h2 {
	margin: 0 auto 0 0;
	font: var(--type-h4);
	color: var(--text-strong);
}
.player-panel__tools {
	flex: none;
	margin: 0 var(--list-panel-inset) var(--space-3);
	padding-block: 3px;
}
.player-actions {
	display: flex;
	align-items: center;
	flex: none;
	gap: var(--space-2);
	padding: 0 var(--list-panel-inset) var(--space-3);
}
.player-summary {
	display: flex;
	align-items: center;
	gap: 6px;
	min-height: var(--space-8);
	flex: 1;
	min-width: 0;
	cursor: pointer;
	color: var(--text-strong);
	font: var(--type-body-sm);
	border-radius: var(--radius-sm);
}
.player-summary:hover {
	background: var(--surface-sunken);
}
.player-summary > span:nth-child(2) {
	flex: 1;
	overflow: hidden;
	text-overflow: ellipsis;
	text-align: left;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow-wrap: anywhere;
}
.player-summary :deep(.ui-user-avatar) {
	flex-shrink: 0;
}
.resource-search {
	flex: none;
	margin: 0 var(--list-panel-inset) var(--space-3);
}
.player-panel__header,
.player-panel :deep(.resource-list__rows) {
	background: var(--surface-card);
	border-top: 1px solid var(--border-subtle);
}
.player-panel :deep(.resource-list__rows) {
	padding: 0 0 16px 10px;
}
.empty {
	display: grid;
	justify-items: center;
	gap: 12px;
	padding: 24px 12px;
	color: var(--text-muted);
}
</style>
