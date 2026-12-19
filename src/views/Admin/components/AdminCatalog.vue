<script setup lang="ts">
import { useEditorTarget } from '../../../composables/useEditorDraft'
import { usePageState } from '../../../composables/usePageState'
import { type Change, changeText } from '../../../utils/formatResource'
import { useAdminRows } from './useAdminRows'
import { choices } from '../../../components/filterOptions'
import { column } from './sort'
import UiPicker from '../../../components/ui/UiPicker.vue'
import AdminList from './AdminList.vue'
import { useSessionStore } from '../../../stores/sessionStore'
import { computed, ref, watch } from 'vue'
import type {
	CatalogEntry,
	CatalogEntryInput,
} from '../../../api-facade/contracts'
import {
	type CatalogView,
	actionTags,
	catalogKindOf,
	pointVisibility as access,
	modifierTags,
	filterCatalogEntries,
} from '../../../components/catalogTable'
import { formatPointBound, formatSpan } from '../../../utils/format'
import { useEntryStatus, entryMenu } from './useEntryStatus'
import { useAdminCatalogStore } from '../../../stores/adminCatalogStore'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { useToastStore } from '../../../stores/toastStore'
import CatalogEntryDialog from './CatalogEntryDialog.vue'
import CatalogEntryCard from '../../../components/CatalogEntryCard.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import {
	interfacePages,
	catalogPageNames,
} from '../../../interface/application'

type Props = {
	/** the page of the catalogue: its own route picks it */
	view: CatalogView
}

const sessionStore = useSessionStore()

const { view } = defineProps<Props>()

const firstChange = (changes: Change[]) =>
	changes.length ? changeText(changes[0]) : undefined

const store = useAdminCatalogStore()
const conditions = useConditionsStore()
const resources = useResourcesStore()
const grants = useConditionalGrantsStore()
const toast = useToastStore()

const query = usePageState('query', '')
/** the entry that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = useEditorTarget<{ entry?: CatalogEntry }>()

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
function summary(e: CatalogEntry) {
	if (e.deleted) return 'Удалено'
	if (isPoints.value) return access[e.visibility ?? 'all']
	if (view === 'perks') return e.ability ? 'Активный' : 'Пассивный'
	if (view === 'items') return modes[e.applyMode ?? 'all']
	return e.duration
		? formatSpan(e.duration)
		: e.endCondition
			? 'По событиям'
			: 'Пока не снимут'
}
async function setDeleted(entry: CatalogEntry, deleted: boolean) {
	await store.setDeleted(kind.value, entry, deleted)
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
void loadRows()
const savedId = usePageState<number | string>('saved')
const saving = usePageState('saving', false)
async function save(input: CatalogEntryInput) {
	if (saving.value || sessionStore.isReadOnly || !editing.value) return
	saving.value = true
	try {
		const saved = await store.saveEntry(
			kind.value,
			editing.value.entry?.id,
			input,
		)
		if (saved) {
			savedId.value = saved.id
			editing.value = undefined
		}
	} finally {
		saving.value = false
	}
}
</script>

<template>
	<AdminList
		:identify="(e) => e.id"
		:name="(e) => e.name"
		:resource="(entry) => ({ kind: 'catalog', view, entry })"
		:menu="menuOf"
		:summary="summary"
		:disabled-reason="sessionStore.readOnlyReason"
		v-model:status="status"
		:statuses
		@clear="selection = ''"
		:has-entries="!!entries?.length"
		motif="catalog"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location
		@add="openEditor()"
		:filters="[selection]"
		:columns="heads"
		:title="location.title"
		:class="view"
		empty="Записей пока нет."
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить каталог.' : undefined"
		@retry="loadRows"
	>
		<template #fields>
			<UiPicker
				v-model="selection"
				:active="!!selection"
				:label="picker.label"
				:options="picker.options"
			/>
		</template>
		<template #card="{ row: entry }">
			<CatalogEntryCard
				class="card"
				admin
				:total="
					isPoints || view === 'items'
						? formatPointBound(total(entry))
						: undefined
				"
				:key="entry.id"
				:view
				:entry
			>
				<div v-if="!sessionStore.isReadOnly" class="tools">
					<UiButton
						size="sm"
						variant="outline"
						v-if="entry.deleted"
						icon="rotate-ccw"
						@click="setDeleted(entry, false)"
						>Вернуть</UiButton
					>
					<template v-else>
						<UiButton
							size="sm"
							variant="outline"
							icon="pencil"
							:disabled="openingEditor"
							@click="openEditor(entry)"
							>Изменить</UiButton
						>
						<UiIconButton
							size="sm"
							icon="trash-2"
							label="Удалить"
							@click="setDeleted(entry, true)"
						/>
					</template>
				</div>
			</CatalogEntryCard>
		</template>
		<template #editor v-if="editing">
			<CatalogEntryDialog
				:open="!!editing"
				:kind="kind"
				:entry="editing?.entry"
				:shared="view === 'shared'"
				:busy="saving"
				@save="save"
				@close="editing = undefined"
			/>
		</template>
	</AdminList>
</template>

<style scoped>
.tools {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-left: auto;
}
.card :deep(.intro) {
	flex-basis: 160px;
}
</style>
