<script setup lang="ts">
import { useEditorTarget } from '../../../composables/useEditorDraft'
import { usePageState } from '../../../composables/usePageState'
import { type Change, changeText } from '../../../utils/formatResource'
import { useAdminRows } from './useAdminRows'
import { column, useColumns } from './sort'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiPageHeader from '../../../components/ui/UiPageHeader.vue'
import { motifs } from './headers'
import CatalogBrowser from '../../Catalog/CatalogBrowser.vue'
import { useCatalogData } from '../../Catalog/useCatalogData'
import { choices } from '../../../components/filterOptions'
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
} from '../../../components/catalogTable'
import { formatPointBound } from '../../../utils/format'
import { useEntryStatus, entryMenu } from './useEntryStatus'
import { useAdminCatalogStore } from '../../../stores/adminCatalogStore'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { useToastStore } from '../../../stores/toastStore'
import CatalogEntryDialog from './CatalogEntryDialog.vue'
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

/** the entry that the dialog edits; `{}` is a new one, undefined means the dialog is closed */
const editing = useEditorTarget<{ entry?: CatalogEntry }>()

const kind = computed(() => catalogKindOf(view))

const location = computed(() => interfacePages[catalogPageNames[view]])

const isPoints = computed(() => kind.value === 'point-types')
const entries = computed(() => {
	const list = store.lists[kind.value] ?? []
	return isPoints.value
		? list.filter((e) => e.isShared === (view === 'shared'))
		: list
})
const { index, linksLoading, incomplete, retry } = useCatalogData(
	computed(() => view),
	entries,
)
const applicationModes = {
	all: 'Все сразу',
	any: 'Несколько на выбор',
	one: 'Одно на выбор',
}

const selection = usePageState('selection', '')
const selector = isPoints.value
	? {
			label: 'Кто видит',
			options: choices(...Object.entries(access)),
			get: (e: CatalogEntry) => e.visibility ?? 'all',
		}
	: view === 'items'
		? {
				label: 'Режим действий',
				options: choices(...Object.entries(applicationModes)),
				get: (e: CatalogEntry) => e.applyMode ?? 'all',
			}
		: undefined
const matching = computed(() =>
	selector && selection.value
		? entries.value.filter((e) => selector.get(e) === selection.value)
		: entries.value,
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
			col('Применение', (e) => applicationModes[e.applyMode ?? 'all']),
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
const { sorted, sort, reset } = useColumns(rows, heads)
function clearFilters() {
	status.value = 'active'
	selection.value = ''
	reset()
}
const showTotal = (entry: CatalogEntry) => formatPointBound(total(entry))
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
const savedId = usePageState<number>('saved')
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
	<section class="choice-list">
		<UiPageHeader :location :motif="motifs.resources" />
		<CatalogBrowser
			admin
			:view
			:entries="sorted"
			:index
			:incomplete
			:links-loading
			:sort
			:state="failedRows ? 'error' : loadingRows ? 'loading' : undefined"
			:extra-filters="[status === 'active' ? '' : status, selection]"
			@reset="clearFilters"
			:menu="menuOf"
			:disabled-reason="sessionStore.readOnlyReason"
			:total="isPoints || view === 'items' ? showTotal : undefined"
			v-model:saved-id="savedId"
			@retry="failedRows ? loadRows() : retry()"
		>
			<template #extra>
				<UiPicker
					label="Статус"
					v-model="status"
					:active="status !== 'active'"
					:options="statuses"
				/>
				<UiPicker
					v-if="selector"
					:label="selector.label"
					v-model="selection"
					:options="selector.options"
					:active="!!selection"
				/>
			</template>
			<template #add>
				<UiButton
					icon="plus"
					size="sm"
					:disabled="sessionStore.isReadOnly || openingEditor"
					:title="sessionStore.readOnlyReason"
					@click="openEditor()"
					>Добавить</UiButton
				>
			</template>
			<template #actions="{ entry }">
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
		</CatalogBrowser>
	</section>
</template>

<style scoped src="../../../styles/choiceList.css"></style>
<style scoped>
.choice-list {
	--filter-field-width: clamp(156px, 21cqi, 224px);
}
.choice-list :deep(.list__header) {
	white-space: normal;
}
.tools {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-left: auto;
}
.choice-list :deep(.identity .intro) {
	flex-basis: 160px;
}
</style>
