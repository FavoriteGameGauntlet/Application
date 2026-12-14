<script setup lang="ts">
import {
	resourceInterface,
	resourcePanelInterface,
} from '../interface/application'
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { JournalEntry } from '../api-facade/contracts'
import { RouteName } from '../router/routeNames'
import { useJournalStore } from '../stores/journalStore'
import { useMembersStore } from '../stores/membersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useToastStore } from '../stores/toastStore'
import { formatMoment } from '../utils/format'
import { groupItems } from '../utils/userItems'
import HistoryEventSummary from './HistoryEventSummary.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import UiPicker from './ui/UiPicker.vue'
import UiScrollArea from './ui/UiScrollArea.vue'

// Only the manual form controls visibility. Exchanges omits open to use the compact layout.
const { open = undefined } = defineProps<{ open?: boolean }>()
const closable = computed(() => open !== undefined)
defineEmits<{ close: [] }>()

const closeButton = useTemplateRef('closeButton')
defineExpose({
	focusClose: () => closeButton.value?.$el.focus(),
})

const journalStore = useJournalStore()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()

const user = defineModel<string>('user', { required: true })

const kinds = ['items', 'points', 'perks', 'effects'] as const
type Category = (typeof kinds)[number]
const categories = kinds.map((value) => ({
	value,
	label: resourceInterface[value].label,
	icon: resourceInterface[value].icon,
}))

const category = ref<Category>('items')
const emptyLabels = {
	items: 'Нет предметов',
	points: 'Нет очков',
	perks: 'Нет перков',
	effects: 'Нет эффектов',
}
const query = ref('')
const results = useTemplateRef('results')
const expanded = ref<number>()
const history = ref<JournalEntry[]>([])
const historyState = ref<'loading' | 'ready' | 'failed'>('ready')

const loadFailed = ref(false)
const selected = computed(() => resourcesStore.byUser[user.value])

const userOptions = computed(() =>
	membersStore.users.map((p) => ({
		value: p.login,
		label: membersStore.nameOf(p.login),
	})),
)

const emptyLabel = computed(() => {
	if (!closable.value) return 'Ничего не нашлось.'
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
				value: `×${item.count}`,
				copies: item.copies,
			})),
		points: () =>
			resourcesStore.personalTypes.map((type) => ({
				id: type.id,
				name: type.name,
				note: '',
				value: String(resources.points[type.id] ?? 0),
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
	expanded.value = undefined
	query.value = ''
})

watch([user, category, query], () => results.value?.el?.scrollTo(0, 0))

watch(
	[expanded, user, () => journalStore.revision],
	async ([id, login], _, onCleanup) => {
		let active = true
		onCleanup(() => {
			active = false
		})
		history.value = []
		if (id === undefined) return
		historyState.value = 'loading'
		try {
			const rows = await resourcesStore.fetchHistory(login, 'items', id)
			if (active) {
				history.value = rows
				historyState.value = 'ready'
			}
		} catch (e) {
			if (active) {
				historyState.value = 'failed'
				useToastStore().error(e)
			}
		}
	},
)

function toggleHistory(id: number) {
	expanded.value = expanded.value === id ? undefined : id
}
</script>

<template>
	<div
		v-show="open !== false"
		:role="closable ? 'complementary' : undefined"
		:aria-label="closable ? resourcePanelInterface.label : undefined"
		class="panel"
		:class="{ 'panel--closable': closable }"
	>
		<header v-if="closable" class="panel__header">
			<h2>{{ resourcePanelInterface.label }}</h2>
			<UiIconButton
				ref="closeButton"
				icon="x"
				size="sm"
				label="Закрыть ресурсы игрока"
				@click="$emit('close')"
			/>
		</header>
		<span v-else class="label">{{ resourcePanelInterface.label }}</span>
		<UiScrollArea class="panel__body">
			<div class="panel__selects">
				<!-- Unmount the teleported options when resizing hides the panel. -->
				<UiPicker
					v-if="open !== false"
					v-model="user"
					:options="userOptions"
					:aria-label="
						closable ? 'Игрок. ' + membersStore.nameOf(user) : 'Игрок'
					"
				/>
				<div
					v-if="closable"
					class="categories"
					role="group"
					aria-label="Тип ресурса"
				>
					<button
						v-for="item in categories"
						:key="item.value"
						type="button"
						class="categories__option"
						:aria-pressed="item.value === category"
						@click="category = item.value"
					>
						<UiIcon :name="item.icon" :size="16" />
						{{ item.label }}
					</button>
				</div>
				<UiPicker
					v-else
					v-model="category"
					:options="categories"
					aria-label="Тип ресурса"
				/>
			</div>
			<UiInput
				v-if="closable"
				v-model="query"
				list-search
				type="search"
				placeholder="Поиск"
				aria-label="Поиск ресурсов"
				icon="search"
			/>
			<UiInput v-else v-model="query" label="Поиск" icon="search" />

			<UiScrollArea ref="results" class="rows">
				<div
					v-for="row in rows"
					:key="row.id"
					class="row"
					:class="{ 'row--open': expanded === row.id && !closable }"
				>
					<div
						class="row__main"
						:class="{ 'row__main--expandable': row.copies && !closable }"
						@click="row.copies && !closable && toggleHistory(row.id)"
					>
						<span
							class="row__name"
							:class="{
								'row__name--open':
									expanded === row.id || (closable && row.copies),
							}"
							:title="row.name"
						>
							{{ row.name }}
						</span>
						<span v-if="row.note || !closable" class="row__note">{{
							row.note
						}}</span>
						<span
							v-if="row.value || !closable"
							class="row__value"
							:class="{ 'row__value--count': closable && row.copies }"
							>{{ row.value }}</span
						>
					</div>

					<template v-if="closable && row.copies">
						<span class="row__caption">Осталось применений</span>
						<div
							v-for="(copy, index) in row.copies"
							:key="copy.id"
							class="copy"
						>
							<span>Копия {{ index + 1 }}</span>
							<span
								v-if="copy.usesMax <= 5"
								class="copy__meter"
								aria-hidden="true"
							>
								<span
									v-for="n in copy.usesMax"
									:key="n"
									class="copy__step"
									:class="{ 'copy__step--left': n <= copy.usesLeft }"
								></span>
							</span>
							<span class="row__value"
								>{{ copy.usesLeft }} из {{ copy.usesMax }}</span
							>
						</div>
						<button
							type="button"
							class="row__toggle"
							:aria-label="`История. ${row.name}`"
							:aria-expanded="expanded === row.id"
							:aria-controls="
								expanded === row.id ? 'resource-history-' + row.id : undefined
							"
							@click="toggleHistory(row.id)"
						>
							История
							<UiIcon
								:name="expanded === row.id ? 'chevron-up' : 'chevron-down'"
								:size="16"
							/>
						</button>
					</template>

					<div
						v-if="expanded === row.id"
						:id="closable ? 'resource-history-' + row.id : undefined"
						role="status"
						class="row__history"
					>
						<div v-for="h in history" :key="h.id" class="history">
							<HistoryEventSummary :entry="h" />
							<span class="history__when">
								<span>{{ formatMoment(h.createdDate) }}</span>
							</span>
						</div>
						<span v-if="!history.length" class="history__empty">{{
							historyState === 'failed'
								? 'Не удалось загрузить изменения'
								: historyState === 'loading'
									? 'Загрузка изменений…'
									: 'Изменений нет'
						}}</span>
						<RouterLink
							class="row__link"
							:to="{
								name: RouteName.History,
								query: { user },
							}"
						>
							Все изменения
						</RouterLink>
					</div>
				</div>

				<span v-if="!rows.length" class="rows__empty" role="status">{{
					emptyLabel
				}}</span>
			</UiScrollArea>
		</UiScrollArea>
	</div>
</template>

<style scoped>
.panel {
	display: flex;
	flex-direction: column;
	gap: 12px;
	min-width: 0;
	padding: 16px;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.panel__selects {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.rows {
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.row {
	display: flex;
	flex-direction: column;
	border-radius: var(--radius-sm);
}

.row--open {
	background: var(--surface-sunken);
}

.row__main {
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 36px;
	padding: 0 10px;
	font: var(--type-body-sm);
	color: var(--text-strong);
	border-radius: var(--radius-sm);
}

.row__main:hover {
	background: var(--surface-sunken);
}

.row__main--expandable {
	cursor: pointer;
}

.row__name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.row__name--open {
	font-weight: 600;
}

.row__note {
	flex-shrink: 0;
	font: var(--type-caption);
	color: var(--text-subtle);
}

.row__value {
	flex-shrink: 0;
	font: 600 13px / 1 var(--font-mono);
	color: var(--text-strong);
}

.row__history {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 4px 10px 10px;
}

.history {
	display: flex;
	justify-content: space-between;
	gap: 8px;
	font: var(--type-caption);
	color: var(--text-muted);
}

.history__when {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: flex-end;
	gap: 2px;
}

.history__empty {
	font: var(--type-caption);
	color: var(--text-subtle);
}

.row__link {
	align-self: flex-start;
	margin-top: 2px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
}

.rows__empty {
	padding: 8px 10px;
	font: var(--type-body-sm);
	color: var(--text-subtle);
}

.panel__body {
	display: contents;
}

.panel:not(.panel--closable) .rows {
	overflow: visible;
}

.panel--closable {
	container-type: inline-size;
	padding: 0;
	gap: 0;
	font: var(--type-body-sm);
	color: var(--text-strong);
}

.panel__header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
	border-bottom: 1px solid var(--border-subtle);
}

.panel__header h2 {
	font: var(--fw-bold) var(--fs-14) / var(--lh-snug) var(--font-display);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
}

.panel--closable .panel__body {
	display: flex;
	flex-direction: column;
	padding: var(--space-3) 0 var(--space-2) var(--space-4);
	gap: var(--space-3);
}

.panel--closable .panel__body > :not(.rows),
.panel--closable .row,
.panel--closable .rows__empty {
	flex: none;
	/* Both scroll areas share the panel's end inset. */
	inline-size: min(100%, 100cqi - 2 * var(--space-4));
}

.panel--closable .rows {
	gap: 0;
	min-height: var(--space-12);
	margin-inline-start: calc(-1 * var(--space-3));
	padding: 0 0 var(--space-2) var(--space-3);
}

/* In a short window the controls would leave room for only one line. */
@media (max-height: 700px) {
	.panel--closable .rows {
		flex: none;
		overflow: visible;
	}
}

.panel--closable .panel__selects {
	gap: var(--space-3);
}

.panel--closable :deep(.ui-picker) {
	height: auto;
	min-height: var(--form-control-height);
	padding-block: 6px;
}

.panel--closable :deep(.ui-picker__label) {
	white-space: normal;
	overflow-wrap: anywhere;
}

.categories {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-1);
}

.categories__option,
.row__toggle {
	display: flex;
	align-items: center;
	gap: 7px;
	padding: 0 10px;
	min-height: 36px;
	cursor: pointer;
	border-radius: var(--radius-sm);
	font: var(--type-body-sm);
	font-weight: var(--fw-medium);
	color: var(--text-muted);
}

.categories__option:hover,
.categories__option[aria-pressed='true'],
.row__toggle:hover {
	color: var(--text-strong);
	background: var(--surface-sunken);
}

.categories__option[aria-pressed='true'] {
	position: relative;
	font-weight: var(--fw-semibold);
}

.categories__option[aria-pressed='true']::before {
	content: '';
	position: absolute;
	left: 0;
	width: 3px;
	height: var(--space-5);
	border-radius: var(--radius-xs);
	background: var(--accent);
}

.panel--closable .row {
	border-top: 1px solid var(--border-subtle);
	border-radius: 0;
	padding: 10px 0;
}

.panel--closable .row:has(.copy) {
	padding: var(--space-3) 0;
}

.panel--closable .row:has(.copy):last-child {
	padding-bottom: 0;
}

.panel--closable .row__main {
	padding: 0;
	min-height: 0;
	background: transparent;
}

.panel--closable .row__name {
	white-space: normal;
	overflow-wrap: anywhere;
}

.panel--closable .row__name--open {
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
}

.row__caption {
	font: var(--type-caption);
	color: var(--text-muted);
	margin-top: 10px;
}

.panel--closable .row__note {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.panel--closable .row__value {
	font: var(--type-mono);
	font-weight: var(--fw-semibold);
}

.row__value--count {
	padding: 2px 7px;
	border-radius: var(--radius-sm);
	background: var(--surface-sunken);
}

.copy {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-top: var(--space-1);
	color: var(--text-muted);
}

.copy > :first-child {
	margin-right: auto;
}

.copy + .copy {
	margin-top: 6px;
}

.panel--closable .copy .row__value {
	font-weight: var(--fw-medium);
}

.copy__meter {
	display: flex;
	gap: 3px;
}

.copy__step {
	width: 14px;
	height: 6px;
	border-radius: 2px;
	background: var(--border-default);
}

.copy__step--left {
	background: var(--accent);
}

.row__toggle {
	align-self: flex-start;
	padding: 0 6px;
	margin: var(--space-1) 0 -6px -6px;
	min-height: var(--space-8);
	color: var(--text-body);
}

.panel--closable .row__history {
	margin-top: 10px;
	padding: var(--space-2) 10px;
	border-radius: var(--radius-sm);
	background: var(--surface-sunken);
}

.panel--closable .history {
	flex-wrap: wrap;
}

.panel--closable .rows__empty {
	padding: var(--space-4) 0 6px;
	border-top: 1px solid var(--border-subtle);
	text-align: center;
	color: var(--text-muted);
}
</style>
