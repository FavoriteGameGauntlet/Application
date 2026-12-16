<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { partyInterface, resourceInterface } from '../interface/application'
import { useJournalStore } from '../stores/journalStore'
import { useMembersStore } from '../stores/membersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import { useToastStore } from '../stores/toastStore'
import { groupItems } from '../utils/userItems'
import { useResourceCard } from '../composables/useResourceCard'
import { effectThreshold } from '../utils/effectCondition'
import { formatPointValue } from '../utils/format'
import { actionSummary, modifierSummary } from './catalogDetails'
import CatalogHoverCard from './CatalogHoverCard.vue'
import UiButton from './ui/UiButton.vue'
import UiCounter from './ui/UiCounter.vue'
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

const { trigger, card, close, scrollList } = useResourceCard()
const expandedItems = ref(new Set<number>())
watch(user, () => expandedItems.value.clear())

function toggleItem(itemId: number) {
	const expanded = expandedItems.value
	if (!expanded.delete(itemId)) expanded.add(itemId)
}

const retry = ref(0)
const effectConditions = computed(
	() =>
		new Map(
			resourcesStore.catalogEntries.effects?.map((entry) => [
				entry.id,
				entry.endCondition,
			]),
		),
)
watch([category, () => journalStore.revision, retry], async ([kind]) => {
	if (kind !== 'effects') return
	try {
		await resourcesStore.loadCatalogEntries('effects')
	} catch (e) {
		useToastStore().error(e)
	}
})
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	const resources = selected.value

	if (!resources) return []

	const all = {
		items: () =>
			groupItems(resources.items).map(({ itemId, name, copies }) => {
				const reusable = copies.filter((copy) => copy.usesMax > 1)
				const disclosure =
					copies.length > 1 && reusable.length > 0
						? {
								expanded: expandedItems.value.has(itemId),
								toggle: () => toggleItem(itemId),
							}
						: undefined
				return {
					id: itemId,
					key: itemId,
					name,
					kind: 'item' as const,
					count: copies.length,
					disclosure,
					meters: disclosure && !disclosure.expanded ? [] : reusable,
					summary: actionSummary(copies[0]),
				}
			}),
		points: () =>
			resourcesStore.personalTypes.map((type) => ({
				id: type.id,
				key: type.id,
				name: type.name,
				kind: 'points' as const,
				balance: resources.points[type.id],
			})),
		perks: () =>
			resources.perks.map((perk) => ({
				id: perk.id,
				key: perk.id,
				name: perk.name,
				kind: 'perk' as const,
				perk,
				summary:
					modifierSummary(perk) ??
					(perk.ability && actionSummary(perk.ability)),
			})),
		effects: () =>
			resources.effects.map((effect) => {
				const condition = effectConditions.value.get(effect.effectId)
				return {
					id: effect.effectId,
					key: effect.id,
					name: effect.name,
					kind: 'effect' as const,
					summary: modifierSummary(effect),
					time: resourcesStore.effectTimeLeft(user.value, effect, 'мин'),
					endCondition: condition && effectThreshold(condition),
				}
			}),
	}
	return all[category.value]().filter(
		(r) => !q || r.name.toLowerCase().includes(q),
	)
})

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
	query.value = ''
})

watch([user, category, query], () => {
	results.value?.el?.scrollTo(0, 0)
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
		<UiScrollArea ref="results" class="rows" @scroll="scrollList">
			<button
				v-for="row in rows"
				:key="row.kind + row.key"
				type="button"
				class="entry"
				v-bind="trigger(row, row.key)"
				:class="{ 'entry--expandable': row.kind === 'item' && row.disclosure }"
			>
				<span class="headline">
					<b>{{ row.name }}</b>
					<span v-if="row.kind === 'perk'" class="perk-type">{{
						row.perk.kind === 'active' ? 'Активный' : 'Пассивный'
					}}</span>
					<span v-if="row.kind === 'item'" class="item-count">
						<strong class="quantity">×{{ row.count }}</strong>
						<UiIcon
							v-if="row.disclosure"
							:name="row.disclosure.expanded ? 'chevron-up' : 'chevron-down'"
							:size="16"
						/>
					</span>
					<strong
						v-if="row.kind === 'points'"
						:class="{ minus: row.balance < 0 }"
						>{{
							row.balance == null ? '—' : formatPointValue(row.balance)
						}}</strong
					>
				</span>
				<span
					v-if="row.kind !== 'points' && row.summary"
					class="summary"
					:class="row.summary.tone"
				>
					{{ row.summary.text
					}}<span v-if="row.summary.more" class="more"
						>ещё {{ row.summary.more }}</span
					>
				</span>
				<template v-if="row.kind === 'item'">
					<span
						v-for="(copy, j) in row.meters"
						class="meter"
						:key="copy.id"
						:style="{ '--use-limit': copy.usesMax }"
					>
						<UiCounter
							show-meter
							:title="undefined"
							:max="copy.usesMax"
							:value="copy.usesLeft"
							:label="
								row.count > 1
									? 'Экземпляр ' + (j + 1) + '. Осталось применений'
									: 'Осталось применений'
							"
						/>
					</span>
				</template>
				<span
					v-if="row.kind === 'perk' && row.perk.kind === 'active'"
					class="meter"
					:style="{ '--use-limit': row.perk.usesMax }"
				>
					<UiCounter
						v-if="row.perk.usesMax"
						show-meter
						:title="undefined"
						:max="row.perk.usesMax"
						:value="row.perk.usesLeft ?? 0"
						label="Осталось применений"
					/>
					<span v-else>Без лимита</span>
				</span>
				<span
					v-if="row.kind === 'effect' && row.time"
					class="clock"
					:aria-label="'Осталось времени: ' + row.time"
				>
					<UiIcon name="clock" :size="15" />{{ row.time }}
				</span>
				<span
					v-if="row.kind === 'effect' && row.endCondition"
					class="clock condition"
					:aria-label="'Условие завершения: ' + row.endCondition"
				>
					<UiIcon name="flag" :size="15" /><span>{{ row.endCondition }}</span>
				</span>
			</button>
			<div v-if="!rows.length" class="empty" role="status">
				{{ emptyLabel }}
				<UiButton v-if="loadFailed" size="sm" variant="outline" @click="retry++"
					>Повторить</UiButton
				>
			</div>
		</UiScrollArea>
		<CatalogHoverCard v-if="card" v-bind="card" side="left" />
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

.player-panel__header,
.rows {
	background: var(--surface-card);
	border-top: 1px solid var(--border-subtle);
}

.rows {
	flex: 1;
	scrollbar-gutter: stable;
	padding: 0 0 16px 10px;
}
.entry {
	position: relative;
	display: flex;
	width: 100%;
	text-align: left;
	flex-direction: column;
	gap: 5px;
	padding: 13px 10px;
	color: var(--text-strong);
	font: var(--type-body-sm);
	cursor: default;
	overflow-wrap: anywhere;
	border-radius: var(--radius-sm);
}
.entry--expandable {
	cursor: pointer;
}
.entry + .entry:before {
	content: '';
	position: absolute;
	inset: 0 10px auto;
	height: 1px;
	background: var(--border-subtle);
}
.entry[data-card-open],
.entry:hover {
	background: var(--surface-page);
}
.entry[data-card-open]:after {
	content: '';
	position: absolute;
	left: 0;
	top: 10px;
	bottom: 10px;
	width: 3px;
	border-radius: 4px;
	background: var(--accent);
}
.entry:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
	box-shadow: none;
}
.headline,
.meter,
.summary,
.clock {
	display: flex;
	align-items: center;
	gap: 8px;
	justify-content: space-between;
}
.headline {
	font: var(--form-control-font);
}
.headline b {
	font-weight: var(--fw-semibold);
}
.headline strong {
	font: var(--type-mono);
	white-space: nowrap;
	flex: none;
}
.item-count {
	display: inline-grid;
	grid-template-columns: max-content var(--space-4);
	align-items: center;
	gap: var(--space-1);
	flex: none;
}
.item-count .ui-icon {
	color: var(--text-muted);
}
.headline .quantity {
	background: var(--surface-sunken);
	font-weight: var(--fw-bold);
	padding: 2px 7px;
	border-radius: var(--radius-sm);
}
.summary {
	font: var(--type-body-sm);
	color: var(--text-body);
}
.more {
	font: var(--type-caption);
	white-space: nowrap;
	color: var(--text-muted);
}
.plus {
	color: var(--success-text);
}
.minus {
	color: var(--danger-text);
}
.perk-type,
.meter,
.clock {
	color: var(--text-muted);
	font: 500 13px/1.45 var(--font-body);
}
.perk-type {
	flex: none;
	align-self: baseline;
}
.meter {
	--counter-width: min(152px, calc(var(--use-limit) * 39px - 3px));
	justify-content: flex-end;
}
.clock {
	justify-content: flex-start;
	gap: 6px;
}
.condition {
	align-items: flex-start;
	text-wrap: balance;
}
.condition .ui-icon {
	margin-top: 2px;
}
.empty {
	display: grid;
	justify-items: center;
	gap: 12px;
	padding: 24px 12px;
	color: var(--text-muted);
}
</style>
