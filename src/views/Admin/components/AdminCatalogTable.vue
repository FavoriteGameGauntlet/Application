<script setup lang="ts">
import { usePageState } from '../../../composables/usePageState'
import { type Change, changeText } from '../../../utils/formatResource'
import { useResourceCard } from '../../../composables/useResourceCard'
import { useAdminRows } from './useAdminRows'
import { choices } from '../../../components/filterOptions'
import { column } from './sort'
import UiPicker from '../../../components/ui/UiPicker.vue'
import AdminList from './AdminList.vue'
import { useSessionStore } from '../../../stores/sessionStore'
import { computed, ref, watch } from 'vue'
import type { CatalogEntry } from '../../../api-facade/contracts'
import {
	type CatalogView,
	actionTags,
	catalogKindOf,
	pointVisibility as access,
	modifierTags,
	catalogTags,
	filterCatalogEntries,
} from '../../../components/catalogTable'
import UiRowMenu from '../../../components/ui/UiRowMenu.vue'
import UiChange from '../../../components/ui/UiChange.vue'
import { formatPointBound, formatSpan } from '../../../utils/format'
import { itemConditionLabels } from '../../../utils/itemCondition'
import UiBadge from '../../../components/ui/UiBadge.vue'
import { useEntryStatus, entryMenu } from './useEntryStatus'
import { useAdminCatalogStore } from '../../../stores/adminCatalogStore'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { useToastStore } from '../../../stores/toastStore'
import CatalogEntryDialog from './CatalogEntryDialog.vue'
import CatalogEntryDrawer from './CatalogEntryDrawer.vue'
import {
	interfacePages,
	catalogPageNames,
} from '../../../interface/application'

const { preview, trigger, close } = useResourceCard()

type Props = {
	/** the page of the catalogue: its own route picks it */
	view: CatalogView
}

const sessionStore = useSessionStore()

const { view } = defineProps<Props>()

const firstChange = (changes: Change[]) =>
	changes.length ? changeText(changes[0]) : undefined
const bounds = ['minimum', 'maximum', 'startValue'] as const

const store = useAdminCatalogStore()
const conditions = useConditionsStore()
const resources = useResourcesStore()
const grants = useConditionalGrantsStore()
const toast = useToastStore()

const query = usePageState('query', '')
/** the entry in the drawer */
const openId = usePageState<number>('openId')
function openRow(id: number) {
	close()
	openId.value = id
}
/** the entry that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = ref<{ entry?: CatalogEntry }>()

const kind = computed(() => catalogKindOf(view))

const location = computed(() => interfacePages[catalogPageNames[view]])

/** Undefined while the list of the page is not loaded yet; the point types are split into own and shared ones. */
const entries = computed((): CatalogEntry[] | undefined => {
	const list = store.lists[kind.value]

	if (kind.value !== 'point-types') return list

	return list?.filter((e) => e.isShared === (view === 'shared'))
})

const selection = usePageState('selection', '')
const isPoints = computed(() => kind.value === 'point-types')
const modes = {
	all: 'Все сразу',
	any: 'Несколько на выбор',
	one: 'Одно на выбор',
}
const picker = computed(() => {
	if (isPoints.value)
		return {
			label: 'Кто видит',
			options: choices(...Object.entries(access)),
			get: (e: CatalogEntry) => e.visibility,
		}
	if (view === 'items')
		return {
			label: 'Применение',
			options: choices(...Object.entries(modes)),
			get: (e: CatalogEntry) => e.applyMode ?? 'all',
		}
	if (view === 'perks')
		return {
			label: 'Тип перка',
			options: choices(['active', 'Активный'], ['passive', 'Пассивный']),
			get: (e: CatalogEntry) => (e.ability ? 'active' : 'passive'),
		}
	return {
		label: 'Завершение',
		options: choices(
			['time', 'По времени'],
			['event', 'По событиям'],
			['none', 'Пока не снимут'],
		),
		get: (e: CatalogEntry) =>
			e.duration ? 'time' : e.endCondition ? 'event' : 'none',
	}
})
const matching = computed(() =>
	filterCatalogEntries(entries.value ?? [], query.value).filter(
		(e) =>
			!selection.value ||
			picker.value.get(e) === selection.value ||
			(view === 'effects' && selection.value === 'event' && e.endCondition),
	),
)
const { rows, status, statuses } = useEntryStatus(matching)
const total = (e: CatalogEntry) =>
	e.visibility === 'none' ||
	(isPoints.value && !e.deleted && !resources.visiblePointIds.has(e.id))
		? null
		: (e.holdersTotal ?? 0)
const col = column<CatalogEntry>
const heads = (() => {
	const name = col('Название', (e) => e.name)
	const mods = col('Модификаторы', (e) => firstChange(modifierTags(e)))
	if (isPoints.value)
		return [
			name,
			col('Единицы', (e) => e.unitForms?.one),
			col('Кто видит', (e) => access[e.visibility ?? 'all']),
			col('Мин.', (e) => e.minimum, true),
			col('Макс.', (e) => e.maximum, true),
			col('Старт', (e) => e.startValue, true),
			col(view === 'shared' ? 'Баланс' : 'У игроков', total, true),
		]
	if (view === 'items')
		return [
			name,
			col('Изменения', (e) => firstChange(actionTags(e.entries))),
			col('Применение', (e) => modes[e.applyMode ?? 'all']),
			col('Лимит', (e) => e.usesMax ?? 1, true),
			col('У игроков', total, true),
		]
	if (view === 'perks')
		return [
			name,
			mods,
			col('Способность', (e) => firstChange(actionTags(e.ability?.entries))),
			col('Лимит', (e) => e.ability?.uses?.max, true),
		]
	return [
		name,
		mods,
		col('Событий', (e) => e.endCondition?.eventCount, true),
		col('Длительность', (e) => e.duration, true),
	]
})()
const current = computed(() =>
	rows.value.find((entry) => entry.id === openId.value),
)

async function setDeleted(entry: CatalogEntry, deleted: boolean) {
	await store.setDeleted(kind.value, entry, deleted)
	if (!current.value) openId.value = undefined
}

const openingEditor = ref(false)

const openEditor = async (entry?: CatalogEntry) => {
	if (openingEditor.value) return

	if (kind.value === 'perks' && entry) {
		openingEditor.value = true
		try {
			await Promise.all([
				grants.load(),
				conditions.load(),
				resources.loadPointTypes(),
			])
		} catch (e) {
			toast.error(e)
			return
		} finally {
			openingEditor.value = false
		}
	}

	editing.value = { entry }
}

const menuOf = (entry: CatalogEntry) =>
	entryMenu(
		entry.deleted ? 'Запись удалена' : undefined,
		() => openEditor(entry),
		(deleted) => setDeleted(entry, deleted),
	)

watch(
	() => resources.visiblePointIds,
	() => {
		if (kind.value === 'point-types')
			store.loadCatalog(kind.value).catch((e) => toast.error(e))
	},
)

const { loadingRows, failedRows, loadRows } = useAdminRows(() =>
	store.loadCatalog(kind.value),
)
watch([loadingRows, failedRows, entries], ([loading, failed, list]) => {
	if (
		!loading &&
		!failed &&
		list &&
		!list.some((entry) => entry.id === openId.value)
	)
		openId.value = undefined
})
void loadRows()
const catalogTitles = {
	points: 'Типы личных очков',
	shared: 'Типы общих очков',
	items: 'Каталог предметов',
	effects: 'Каталог эффектов',
	perks: 'Каталог перков',
}
</script>

<template>
	<AdminList
		v-model:status="status"
		:statuses
		@clear="selection = ''"
		:has-entries="!!entries?.length"
		motif="catalog"
		:rows="rows"
		class="entries"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location
		@add="openEditor()"
		:filters="[selection]"
		:columns="heads"
		:title="catalogTitles[view]"
		:class="view"
		empty="Записей пока нет."
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить каталог.' : undefined"
		@retry="loadRows"
	>
		<template #fields
			><UiPicker
				v-model="selection"
				:active="!!selection"
				:label="picker.label"
				:options="picker.options"
			/>
		</template>
		<template #default="{ sorted }">
			<UiRowMenu
				show-trigger
				:disabled-reason="sessionStore.readOnlyReason"
				v-for="entry in sorted"
				:key="entry.id"
				class="row"
				role="row"
				:class="{ chosen: entry.id === openId, 'row--dead': entry.deleted }"
				:label="'Действия с записью «' + entry.name + '»'"
				:items="menuOf(entry)"
				@open="close"
				@click="openRow(entry.id)"
			>
				<div
					class="cell name"
					role="cell"
					v-bind="preview({ kind: 'catalog', view, entry })"
				>
					<div class="name-line">
						<button class="primary" data-card-label type="button">
							{{ entry.name }}
						</button>
						<UiBadge v-if="view === 'perks' && entry.deleted" tone="danger"
							>Удалено</UiBadge
						>
					</div>
					<div v-if="view === 'perks'" class="perk-tags">
						<UiBadge :tone="entry.ability ? 'info' : 'neutral'">{{
							entry.ability ? 'Активный' : 'Пассивный'
						}}</UiBadge>
						<UiBadge v-if="entry.ability?.chargesMax">Заряды</UiBadge>
					</div>
					<UiBadge v-if="view !== 'perks' && entry.deleted" tone="danger"
						>Удалено</UiBadge
					>
				</div>
				<template v-if="isPoints">
					<div role="cell" class="units">
						<span v-for="(form, i) in catalogTags(view, entry)" :key="i">{{
							form.text
						}}</span>
					</div>
					<span role="cell"
						><UiBadge
							:tone="
								entry.visibility === 'all'
									? 'neutral'
									: entry.visibility === 'admins'
										? 'info'
										: 'danger'
							"
							>{{ access[entry.visibility ?? 'all'] }}</UiBadge
						></span
					>
					<span v-for="k in bounds" :key="k" role="cell" class="num">{{
						formatPointBound(entry[k])
					}}</span>
				</template>
				<template v-else>
					<div class="table-cell-list" role="cell">
						<UiChange
							v-for="(tag, i) in catalogTags(view, entry)"
							:key="i"
							v-bind="trigger(tag.resource)"
							:change="tag"
						/>
						<span
							v-if="!catalogTags(view, entry).length && !entry.isManualChange"
							>—</span
						>
						<UiBadge v-if="entry.isManualChange">Ручное изменение</UiBadge>
					</div>
					<template v-if="view === 'items'">
						<div class="table-cell-list" role="cell">
							<span>{{ modes[entry.applyMode ?? 'all'] }}</span>
							<span
								class="subtle"
								v-for="rule in entry.conditions"
								:key="rule"
								>{{ itemConditionLabels[rule].label }}</span
							>
						</div>
						<span role="cell" class="num">{{ entry.usesMax ?? 1 }}</span>
					</template>
					<template v-else-if="view === 'perks'">
						<div class="table-cell-list" role="cell">
							<UiChange
								v-for="(action, i) in actionTags(entry.ability?.entries)"
								:key="i"
								v-bind="trigger(action.resource)"
								:change="action"
							/>
							<UiBadge v-if="entry.ability?.isManualChange"
								>Ручное изменение</UiBadge
							>
							<span
								v-if="
									!entry.ability?.entries.length &&
									!entry.ability?.isManualChange
								"
								>—</span
							>
						</div>
						<span role="cell" class="num">{{
							entry.ability?.uses?.max ?? '—'
						}}</span>
					</template>
					<template v-else>
						<span role="cell" class="num">{{
							entry.endCondition?.eventCount ?? '—'
						}}</span>
						<span role="cell" class="num">{{
							entry.duration
								? formatSpan(entry.duration)
								: entry.endCondition
									? '—'
									: 'Пока не снимут'
						}}</span>
					</template>
				</template>
				<span v-if="isPoints || view === 'items'" role="cell" class="num">{{
					formatPointBound(total(entry))
				}}</span>
			</UiRowMenu>
		</template></AdminList
	>
	<CatalogEntryDrawer
		v-if="current && !loadingRows && !failedRows"
		:key="current.id"
		:view
		:entry="current"
		@close="openId = undefined"
		@edit="openEditor(current)"
		@remove="setDeleted(current, true)"
		@restore="setDeleted(current, false)"
	/>

	<CatalogEntryDialog
		:open="!!editing"
		:kind="kind"
		:entry="editing?.entry"
		:shared="view === 'shared'"
		@created="status === 'deleted' && (status = 'active')"
		@close="editing = undefined"
	/>
</template>

<style scoped>
.entries.points,
.entries.shared {
	--columns: minmax(132px, 1.3fr) minmax(94px, 1fr) 115px 53px 55px 62px 85px;
	--row-width: 735px;
}
.entries.items {
	--columns: minmax(155px, 1.45fr) minmax(119px, 1fr) minmax(120px, 1fr) 82px
		95px;
	--row-width: 735px;
}
.entries.perks {
	--columns: minmax(152px, 1.15fr) repeat(2, minmax(128px, 1fr)) 68px;
	--row-width: 580px;
}
.entries.effects {
	--columns: minmax(174px, 1.3fr) minmax(160px, 1fr) 100px 142px;
}
.row {
	cursor: pointer;
}
.row:hover {
	background: var(--surface-sunken);
}
.name,
.units {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}
.units {
	font: var(--type-caption);
	color: var(--text-body);
}
.name-line {
	display: contents;
}
.entries.perks .name-line,
.perk-tags {
	display: flex;
	align-items: center;
	gap: var(--space-1);
	min-width: 0;
}
.name-line .ui-badge,
.perk-tags .ui-badge {
	flex: none;
}
.entries.perks .name-line button {
	min-width: 0;
	align-self: center;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.name-line button {
	align-self: flex-start;
	border: 0;
	text-align: left;
	background: none;
	padding: 0;
	overflow-wrap: anywhere;
}
.row--dead > [role='cell'] {
	opacity: 0.8;
}
</style>
