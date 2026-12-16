<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { partyInterface, resourceInterface } from '../interface/application'
import { useJournalStore } from '../stores/journalStore'
import { useMembersStore } from '../stores/membersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import { useToastStore } from '../stores/toastStore'
import { groupItems } from '../utils/userItems'
import ItemUses from './ItemUses.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import UiOptionList from './ui/UiOptionList.vue'
import UiPopover from './ui/UiPopover.vue'
import UiScrollArea from './ui/UiScrollArea.vue'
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

const user = ref(session.login)
const category = ref<ResourceCategory>('items')
const query = ref('')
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
const results = useTemplateRef('results')

const loadFailed = ref(false)
const selected = computed(() => resourcesStore.byUser[user.value])

const userOptions = computed(() =>
	membersStore.users.map((p) => ({
		value: p.login,
		label: membersStore.nameOf(p.login),
	})),
)

watch(userOptions, (options) => {
	if (!options.some((option) => option.value === user.value))
		user.value = session.login
})

const emptyLabel = computed(() => {
	if (loadFailed.value) return 'Не удалось загрузить ресурсы'
	if (!selected.value) return 'Загрузка…'
	return query.value.trim() ? 'Ничего не найдено' : emptyLabels[category.value]
})

const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	const resources = selected.value

	if (!resources) return []

	const all = {
		items: () =>
			groupItems(resources.items).map((item) => ({
				id: item.itemId,
				name: item.name,
				note: '',
				value: `×${item.copies.length}`,
				copies: item.copies,
			})),
		points: () =>
			resourcesStore.personalTypes.map((type) => ({
				id: type.id,
				name: type.name,
				note: '',
				value: String(resources.points[type.id] ?? '—'),
				copies: undefined,
			})),
		perks: () =>
			resources.perks.map((perk) => ({
				id: perk.id,
				name: perk.name,
				note: perk.kind === 'active' ? 'активный' : 'пассивный',
				value: '',
				copies: undefined,
			})),
		effects: () =>
			resources.effects.map((effect) => ({
				id: effect.id,
				name: effect.name,
				note: '',
				value: resourcesStore.effectTimeLeft(user.value, effect) ?? '',
				copies: undefined,
			})),
	}

	return all[category.value]().filter(
		(r) => !q || r.name.toLowerCase().includes(q),
	)
})

watch(
	[user, () => journalStore.revision],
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
	query.value = ''
})

watch([user, category, query], () => {
	results.value?.el?.scrollTo(0, 0)
})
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
				:title="currentName"
				@click="playersOpen = !playersOpen"
				@keydown.down.prevent="playersOpen = true"
			>
				<UiUserAvatar
					:name="currentName"
					:color="membersStore.colorOf(user)"
					:src="membersStore.avatarOf(user)"
					:size="24"
				/>
				<span>{{ currentName }}</span>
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
				:groups="[{ options: userOptions }]"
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
				compact
				auto-focus
				aria-label="Поиск ресурсов"
				placeholder="Поиск ресурсов"
				autocomplete="off"
				@focus="editing = true"
				@blur="onBlur"
				@keydown.enter.prevent="
					!$event.isComposing && searchButton?.$el.focus()
				"
			/>
			<UiIconButton
				v-if="query.trim()"
				class="resource-search__clear"
				type="button"
				size="sm"
				icon="x"
				label="Очистить поиск"
				@click="clearSearch"
			/>
		</div>
		<UiTableHeader
			class="player-panel__header"
			:title="resourceInterface[category].label"
			:count="rows.length"
			count-label="Количество ресурсов"
			live-count
		/>
		<UiScrollArea ref="results" class="rows">
			<div v-for="row in rows" :key="row.id" class="row">
				<div class="row__main">
					<span class="row__name" :title="row.name">
						{{ row.name }}
					</span>
					<span v-if="row.note" class="row__note">{{ row.note }}</span>
					<span
						v-if="row.value"
						class="row__value"
						:class="{ 'row__value--count': row.copies }"
						>{{ row.value }}</span
					>
				</div>

				<ItemUses v-if="row.copies" class="copies" :copies="row.copies" />
			</div>

			<span v-if="!rows.length" class="rows__empty" role="status">{{
				emptyLabel
			}}</span>
		</UiScrollArea>
	</aside>
</template>

<style scoped>
.player-panel {
	height: 100%;
	display: flex;
	flex-direction: column;
	background: var(--surface-card);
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
	position: relative;
	flex: none;
	margin: 0 var(--list-panel-inset) var(--space-3);
}
.resource-search :deep(.ui-input) {
	padding-inline-end: var(--space-10);
}
.resource-search__clear {
	position: absolute;
	top: var(--space-1);
	right: var(--space-1);
}

.player-panel__header {
	border-top: 1px solid var(--border-subtle);
}

.rows {
	flex: 1;
	display: flex;
	flex-direction: column;
	padding: 0 0 var(--space-4) var(--list-panel-inset);
	border-top: 1px solid var(--border-subtle);
}

.row,
.rows__empty {
	flex: none;
	/* Keep the scrollbar inside the right inset. */
	inline-size: min(100%, var(--list-search-width));
}

.row + .row {
	border-top: 1px solid var(--border-subtle);
}

.row {
	display: flex;
	flex-direction: column;
	padding: 10px 0;
}

.row:has(.copies) {
	padding: var(--space-3) 0;
}

.row:has(.copies):last-child {
	padding-bottom: 0;
}

.row__main {
	display: flex;
	align-items: center;
	gap: 8px;
}

.row__name {
	flex: 1;
	min-width: 0;
	overflow-wrap: anywhere;
}

.row:has(.copies) .row__name {
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
}

.row__note {
	flex-shrink: 0;
	color: var(--text-muted);
}

.row__value {
	flex-shrink: 0;
	font: var(--type-mono);
	font-weight: var(--fw-semibold);
}

.row__value--count {
	padding: 2px 7px;
	border-radius: var(--radius-sm);
	background: var(--surface-sunken);
}

.row .copies {
	margin-top: var(--space-1);
}

.rows__empty {
	padding: var(--space-4) 0 6px;
	text-align: center;
	color: var(--text-muted);
}
</style>
