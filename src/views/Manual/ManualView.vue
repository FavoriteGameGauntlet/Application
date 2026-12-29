<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import { interfacePages as pages } from '../../interface/application'
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import type {
	Login,
	ManualChange,
	JournalEntry,
} from '../../api-facade/contracts'
import ChangeList from '../../components/ChangeList.vue'
import { actionTags } from '../../components/catalogTable'
import HistoryFeed from '../../components/HistoryFeed.vue'
import { useHistoryChain } from '../../composables/useHistoryChain'
import { correctionEvents } from '../../utils/correctionEvents'
import UiTextarea from '../../components/ui/UiTextarea.vue'
import { commentMaxLength } from '../../utils/textInput'
import UiButton from '../../components/ui/UiButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import ResourceChangeRow, {
	type ResourceAction,
	type ResourceType,
} from '../../components/ResourceChangeRow.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import { RouteName } from '../../router/routeNames'
import { useManualStore, type ManualRow as Row } from '../../stores/manualStore'
import { useMembersStore } from '../../stores/membersStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { usesCounter } from '../../utils/formatResource'
import { countItems } from '../../utils/userItems'
import manualHeaderUrl from './manual-header.svg?no-inline'

const { trigger } = useResourceCard()

type RowType = Row['type']
type RowError = {
	field: 'who' | 'action' | 'resource' | 'amount'
	text: string
}
type RowResult = {
	delta: number
	was: string
	now: string
	complete: boolean
	error?: RowError
}

const router = useRouter()
const manualStore = useManualStore()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()

const draft = computed(() => manualStore.draft)
const page = computed(() =>
	draft.value?.kind === 'fix'
		? { ...pages.manual, title: 'Исправить запись' }
		: pages.manual,
)

const useLabels = {
	items: 'Использован предмет',
	perks: 'Использован перк',
	effects: 'Завершён эффект',
	exchanges: 'Выполнен обмен',
}

const parentLabel = computed(() => {
	switch (draft.value?.kind) {
		case 'fix':
			return 'История'
		case 'free':
			return 'Главная'
		case 'use':
			return {
				items: 'Предметы',
				perks: 'Перки',
				effects: 'Эффекты',
				exchanges: 'Обмены',
			}[draft.value.source]
		default:
			return 'Колесо'
	}
})

const currentLabel = computed(() => {
	const current = draft.value

	if (current?.kind === 'fix') return 'Исправление'

	return current?.kind === 'wheel' || current?.kind === 'use'
		? current.name
		: 'Ручное изменение'
})

const rows = computed(() => draft.value?.rows ?? [])

const loses = (row: Row) => row.act === 'minus' || row.act === 'revoke'

const isNumeric = (type: RowType) =>
	type === 'points' || type === 'shared-points' || type === 'item'

const isItemRemoval = (row: Row) => row.type === 'item' && row.act === 'minus'

const userItems = (row: Row) => resourcesStore.byUser[row.who]?.items ?? []

/** the shared points belong to the party, so there is nobody to pick */
const SHARED_WHO = [{ value: '', label: 'Вся партия' }]

const resourceOptions = (type: RowType) => {
	if (type === 'points' || type === 'shared-points') {
		const types =
			type === 'points'
				? resourcesStore.personalTypes
				: resourcesStore.sharedTypes

		return types.map((t) => ({
			value: String(t.id),
			label: t.name,
			resource: { kind: 'points' as const, id: t.id },
		}))
	}

	const kinds = { item: 'items', perk: 'perks', effect: 'effects' } as const

	return (resourcesStore.catalogs[kinds[type]] ?? []).map((o) => ({
		value: String(o.id),
		label: o.name,
		resource: { kind: type, id: o.id },
	}))
}

const itemsForRemoval = (row: Row) =>
	userItems(row).map((item) => ({
		value: String(item.id),
		label: item.name,
		resource: { kind: 'item' as const, id: item.itemId },
		counter: usesCounter(item),
	}))

const held = (row: Row) => {
	const resources = resourcesStore.byUser[row.who]
	const id = Number(row.resId)

	if (row.type === 'shared-points') return resourcesStore.sharedPoints[id]

	if (!resources) return row.type === 'points' ? undefined : 0

	switch (row.type) {
		case 'points':
			return resources.points[id]
		case 'item':
			return countItems(resources.items, id)
		case 'perk':
			return resources.perks.some((p) => p.id === id) ? 1 : 0
		case 'effect':
			return resources.effects.some((e) => e.effectId === id) ? 1 : 0
	}
}

const pointLimitError = (row: Row, value: number): RowError | undefined => {
	if (row.type !== 'points' && row.type !== 'shared-points') return

	const type = resourcesStore.visiblePointTypes.find(
		(t) => t.id === Number(row.resId),
	)

	if (type?.minimum != null && value < type.minimum)
		return {
			field: 'amount',
			text: `После изменения должно остаться не меньше ${type.minimum}.`,
		}

	if (type?.maximum != null && value > type.maximum)
		return {
			field: 'amount',
			text: `После изменения должно остаться не больше ${type.maximum}.`,
		}
}

const calcItemRemoval = (row: Row): RowResult => {
	const items = userItems(row)
	const copy = items.find((item) => String(item.id) === row.resId)
	const duplicate =
		!!copy &&
		rows.value.some(
			(other) =>
				other !== row && isItemRemoval(other) && other.resId === row.resId,
		)
	let error: RowError | undefined
	if (!resourcesStore.canActFor(row.who)) {
		error = {
			field: 'who',
			text: 'Только администратор может забрать чужой предмет.',
		}
	} else if (duplicate) {
		error = {
			field: 'resource',
			text: 'Эта копия уже выбрана в другом изменении.',
		}
	} else if (row.resId && !copy) {
		error = { field: 'resource', text: 'У участника больше нет этой копии.' }
	}

	return {
		delta: -1,
		was: copy ? 'есть' : '',
		now: 'нет',
		complete: !!copy,
		error,
	}
}

const itemPreviews = computed(() => {
	const totals = new Map<Login, number>()
	const byType = new Map<Login, Map<number, number>>()
	const previews = new Map<Row['id'], { was: number; now: number }>()
	for (const row of rows.value) {
		if (row.type !== 'item' || !row.resId) continue
		const items = userItems(row)
		const total = totals.get(row.who) ?? items.length
		const counts = byType.get(row.who) ?? new Map<number, number>()
		byType.set(row.who, counts)
		const removing = isItemRemoval(row)
		const id = removing
			? items.find((item) => item.id === Number(row.resId))?.itemId
			: Number(row.resId)
		if (id === undefined || (removing && calcItemRemoval(row).error)) continue
		const was = counts.get(id) ?? countItems(items, id)
		const amount = Math.abs(parseInt(row.n, 10) || 0)
		const room = resourcesStore.itemSlotsLeft(row.who, total)
		const delta = removing ? -1 : Math.min(amount, room ?? amount)
		totals.set(row.who, total + delta)
		counts.set(id, was + delta)
		previews.set(row.id, { was, now: was + delta })
	}
	return previews
})

const calc = (row: Row): RowResult => {
	if (isItemRemoval(row)) return calcItemRemoval(row)
	if (
		(row.type === 'points' || row.type === 'shared-points') &&
		row.resId &&
		!resourcesStore.visiblePointIds.has(Number(row.resId))
	) {
		return {
			delta: 0,
			was: '',
			now: '',
			complete: false,
			error: { field: 'resource', text: 'Этот тип очков недоступен.' },
		}
	}

	const preview =
		row.type === 'item' ? itemPreviews.value.get(row.id) : undefined
	const was = preview?.was ?? held(row)
	if (was === undefined) return { delta: 0, was: '', now: '', complete: false }
	if (isNumeric(row.type)) {
		const amount = Math.abs(parseInt(row.n, 10) || 0)
		const delta = row.act === 'plus' ? amount : -amount
		const now = preview?.now ?? was + delta

		return {
			delta,
			was: row.resId ? String(was) : '',
			now: String(now),
			complete: !!row.resId && amount > 0,
			error: row.resId && amount ? pointLimitError(row, now) : undefined,
		}
	}

	const grant = row.act === 'grant'

	return {
		delta: 0,
		was: row.resId ? (was ? 'есть' : 'нет') : '',
		now: grant ? 'есть' : 'нет',
		complete: !!row.resId,
		error:
			row.resId && !grant && !was
				? { field: 'action', text: 'У участника нет этого ресурса.' }
				: undefined,
	}
}

const views = computed(() =>
	rows.value.map((row) => {
		const result = calc(row)
		const removesItem = isItemRemoval(row)
		return {
			row,
			result,
			isShared: row.type === 'shared-points',
			removesItem,
			hasAmount: !removesItem && isNumeric(row.type),
			resources: removesItem ? itemsForRemoval(row) : resourceOptions(row.type),
			action: loses(row) ? ('remove' as const) : ('add' as const),
			errorId: result.error ? `manual-row-${row.id}-error` : undefined,
		}
	}),
)

const onWho = (row: Row, who: string) => {
	row.who = who
	if (isItemRemoval(row)) row.resId = ''
}

function setDirection(row: Row, lose: boolean) {
	row.act = isNumeric(row.type)
		? lose
			? 'minus'
			: 'plus'
		: lose
			? 'revoke'
			: 'grant'
	if (!isNumeric(row.type) || isItemRemoval(row)) row.n = '1'
}

function onType(row: Row, type: ResourceType) {
	if (type === '' || row.type === type) return
	const lose = loses(row)
	row.type = type
	row.resId = ''
	setDirection(row, lose)
}

function onAction(row: Row, action: ResourceAction) {
	const lose = action === 'remove'
	if (row.type === 'item' && loses(row) !== lose) {
		// Taking an item needs a copy ID, while granting one needs a catalogue ID.
		const items = userItems(row)
		if (lose) {
			const copies = items.filter((item) => String(item.itemId) === row.resId)
			row.resId = copies.length === 1 ? String(copies[0].id) : ''
		} else {
			const copy = items.find((item) => String(item.id) === row.resId)
			row.resId = String(copy?.itemId ?? '')
		}
	}
	setDirection(row, lose)
}

const editor = useTemplateRef('editor')

async function addRow() {
	if (!draft.value) return
	draft.value.rows.push(manualStore.newRow(draft.value))
	await nextTick()
	const elements = editor.value?.el?.querySelectorAll(':scope > .row')
	elements?.[elements.length - 1]?.scrollIntoView({ block: 'nearest' })
}

const toChange = (row: Row): ManualChange => {
	const id = Number(row.resId)
	if (isItemRemoval(row))
		return { user: row.who, kind: 'item-removal', userItemId: id }

	const result = calc(row)

	switch (row.type) {
		case 'points':
			return { user: row.who, kind: 'points', id, delta: result.delta }
		case 'shared-points':
			return { kind: 'shared-points', id, delta: result.delta }
		case 'item':
			return { user: row.who, kind: 'item', id, delta: result.delta }
		case 'perk':
			return {
				user: row.who,
				kind: 'perk',
				id,
				op: row.act as 'grant' | 'revoke',
			}
		case 'effect':
			return {
				user: row.who,
				kind: 'effect',
				id,
				op: row.act as 'grant' | 'revoke',
			}
	}
}

const hiddenSource = computed(() => {
	const current = draft.value
	return (
		current?.kind === 'fix' &&
		current.entry.eventKind === 'point_changed' &&
		current.entry.subjectId !== undefined &&
		!resourcesStore.visiblePointIds.has(current.entry.subjectId)
	)
})
const sourceId = computed(() =>
	draft.value?.kind === 'fix' && !hiddenSource.value && manualStore.canCorrect
		? draft.value.entry.id
		: undefined,
)
const { chain, pending, failed, retry } = useHistoryChain(() => sourceId.value)
const sources = computed(() => {
	const id = sourceId.value
	return id === undefined ? [] : correctionEvents(chain.value, id)
})
function openSource(entry: JournalEntry) {
	void router.push({ name: RouteName.History, query: { event: entry.id } })
}
const canApply = computed(
	() =>
		(draft.value?.kind !== 'fix' || sources.value.length > 0) &&
		views.value.length > 0 &&
		views.value.every(({ result }) => result.complete && !result.error),
)

const onApply = () => {
	if (canApply.value) void manualStore.apply(rows.value.map(toChange))
}

/** an inventory in the store may be old, so each one is read once per opening */
const refreshed = new Set<Login>()

watch(draft, () => refreshed.clear())

watch(
	() => rows.value.map((r) => r.who),
	(logins) => {
		for (const login of logins) {
			if (refreshed.has(login)) continue

			refreshed.add(login)
			resourcesStore.loadUser(login)
		}
	},
	{ immediate: true },
)

onMounted(async () => {
	const current = draft.value

	// the form was restored after a restart, there is nothing to change
	if (!current || !manualStore.canEdit) {
		router.replace({ name: RouteName.Home })
		return
	}

	await Promise.all([
		resourcesStore.loadPointTypes(),
		resourcesStore.loadSharedPoints(),
		resourcesStore.loadCatalog('items'),
		resourcesStore.loadCatalog('perks'),
		resourcesStore.loadCatalog('effects'),
	])
})

watch(
	() => manualStore.canEdit,
	(allowed) => {
		if (!allowed) manualStore.close()
	},
)
</script>

<template>
	<div
		v-if="draft && manualStore.canEdit"
		class="manual"
		:class="{ 'manual--wheel': draft.kind === 'wheel' }"
	>
		<div class="manual__intro">
			<div class="crumbs">
				<a @click="manualStore.close(false)">{{ parentLabel }}</a>
				<span>/</span>
				<span class="crumbs__current" :title="currentLabel">{{
					currentLabel
				}}</span>
			</div>

			<UiPageHeader
				:location="page"
				:motif="`${manualHeaderUrl}#manual-header`"
			/>

			<UiScrollArea v-if="draft.kind === 'wheel'" class="hero hero--wheel">
				<span class="hero__accent"></span>
				<div class="hero__source">
					<span class="card__label">Выпало на колесе</span>
					<span
						class="hero__group"
						v-bind="
							trigger({
								kind: 'wheel-ref',
								category: 'changes',
								groupId: draft.groupId,
							})
						"
						>{{ draft.group }}</span
					>
				</div>
				<div class="hero__result">
					<span class="hero__name" v-bind="trigger(draft.resource)">{{
						draft.name
					}}</span>
					<span v-if="draft.description" class="hero__desc">{{
						draft.description
					}}</span>
				</div>
			</UiScrollArea>
		</div>

		<section
			v-if="draft.kind === 'fix'"
			class="card source"
			:aria-label="pages.manual.children.sources.label"
		>
			<div v-if="pending" class="card__empty" role="status">
				Загрузка исходных событий…
			</div>
			<div v-else-if="failed" class="card__empty" role="status">
				Не удалось загрузить исходные события
				<UiButton variant="outline" size="sm" @click="retry"
					>Повторить</UiButton
				>
			</div>
			<div v-else-if="!sources.length" class="card__empty" role="status">
				Исходная запись недоступна
			</div>
			<template v-else>
				<UiTableHeader
					class="source__head"
					as="button"
					:title="pages.manual.children.sources.label"
					:count="sources.length"
					count-label="Количество событий"
					:aria-expanded="draft.expanded"
					aria-controls="source-events"
					@click="draft.expanded = !draft.expanded"
				>
					<template #actions
						><UiIcon class="source__arrow" name="chevron-down" :size="18"
					/></template>
				</UiTableHeader>
				<div v-show="draft.expanded" id="source-events" class="source__panel">
					<HistoryFeed
						:entries="sources"
						:selected="draft.entry"
						@select="openSource"
					/>
				</div>
			</template>
		</section>

		<section class="card card--changes" aria-labelledby="changes-title">
			<UiTableHeader
				:title="pages.manual.children.changes.label"
				title-id="changes-title"
				:count="rows.length"
				count-label="Количество изменений"
				live-count
				add-label="Добавить"
				:add-disabled-reason="
					manualStore.applying ? 'Изменения отправляются' : undefined
				"
				@add="addRow"
			/>

			<UiScrollArea ref="editor" remember="rows" class="card__rows">
				<div v-if="draft.kind === 'use'" class="hero">
					<span class="hero__accent"></span>
					<span class="card__label">{{ useLabels[draft.source] }}</span>
					<span class="hero__name" v-bind="trigger(draft.resource)">{{
						draft.name
					}}</span>
					<ChangeList
						v-if="draft.entries?.length"
						:changes="actionTags(draft.entries)"
					/>
					<span v-else-if="draft.description" class="hero__desc">{{
						draft.description
					}}</span>
				</div>

				<ResourceChangeRow
					v-for="(view, i) in views"
					:key="view.row.id"
					class="row"
					role="group"
					:inert="manualStore.applying"
					:aria-label="`Изменение ${i + 1}`"
					v-model:rows="draft.rows"
					:index="i"
					variant="manual"
					:type="view.row.type"
					:resources="view.resources"
					:resource="view.row.resId"
					:copy="view.removesItem"
					:action="view.action"
					:amount="view.hasAmount ? view.row.n : '1'"
					:fixed="!view.hasAmount"
					:invalid-resource="view.result.error?.field === 'resource'"
					:invalid-amount="view.result.error?.field === 'amount'"
					:invalid-action="view.result.error?.field === 'action'"
					:error-id="view.errorId"
					@kind="onType(view.row, $event)"
					@target="view.row.resId = $event"
					@act="onAction(view.row, $event)"
					@quantity="view.row.n = $event"
				>
					<template #who>
						<div class="row__who">
							<UiPicker
								:label="view.action === 'remove' ? 'У кого' : 'Кому'"
								:options="view.isShared ? SHARED_WHO : membersStore.userOptions"
								:model-value="view.isShared ? '' : view.row.who"
								:disabled="view.isShared"
								:invalid="view.result.error?.field === 'who'"
								:aria-describedby="
									view.result.error?.field === 'who' ? view.errorId : undefined
								"
								@update:model-value="onWho(view.row, $event)"
							/>
						</div>
					</template>
					<template #preview>
						<output class="row__preview" aria-label="Результат изменения">
							<span class="row__label">Сейчас</span>
							<span class="row__label">Станет</span>
							<span>{{ view.result.was || '—' }}</span>
							<UiIcon
								class="row__arrow"
								aria-hidden="true"
								name="arrow-right"
								:size="16"
							/>
							<span
								class="row__now"
								:class="{
									'row__now--failed': view.result.error,
									'row__now--same': view.result.was === view.result.now,
								}"
								>{{ view.result.complete ? view.result.now : '—' }}</span
							>
						</output>
					</template>
					<template #error>
						<p
							v-if="view.result.error"
							:id="view.errorId"
							class="row__error"
							aria-live="polite"
						>
							<UiIcon name="alert-triangle" :size="16" />
							{{ view.result.error.text }}
						</p>
					</template>
				</ResourceChangeRow>

				<div v-if="!rows.length" class="card__empty">Изменений пока нет</div>
				<div class="card__comment">
					<UiTextarea
						v-model="draft.comment"
						:max-length="commentMaxLength"
						label="Комментарий"
						placeholder="Необязательно"
						:disabled="manualStore.applying"
					/>
				</div>
			</UiScrollArea>
			<div class="card__actions">
				<UiButton
					page-action
					variant="outline"
					icon="rotate-ccw"
					:disabled="!manualStore.canClear"
					@click="manualStore.clear()"
				>
					Очистить
				</UiButton>
				<UiButton
					page-action
					icon="check"
					:disabled="!canApply || manualStore.applying"
					@click="onApply"
				>
					{{ draft.kind === 'fix' ? 'Добавить исправление' : 'Применить' }}
				</UiButton>
			</div>
		</section>
	</div>
</template>

<style scoped>
.manual {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	gap: var(--space-4);
}

.crumbs {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.crumbs__current {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--text-strong);
}

.manual :deep(.page-header h1) {
	display: flex;
}

.card {
	container-type: inline-size;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.card--changes {
	display: flex;
	min-width: 0;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
}

.card__rows {
	display: flex;
	flex-direction: column;
	flex: 1;
	scrollbar-gutter: stable;
	/* The scrollbar takes space out of the end inset, not the field grid. */
	--end-inset: max(0px, var(--space-4) - (100cqi - 100%));
}

.card__rows > * {
	flex-shrink: 0;
}

.card__rows .hero {
	margin: var(--space-4);
	margin-inline-end: var(--end-inset);
}

.source__head {
	width: 100%;
	text-align: start;
	color: var(--text-muted);
	background: var(--surface-card);
	cursor: pointer;
}

.source__head :deep(.table-header__line) {
	font: var(--type-h4);
	letter-spacing: normal;
	text-transform: none;
	color: var(--text-strong);
}
.source__head:hover {
	background: var(--surface-sunken);
}
.source__head:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
}

.source__head[aria-expanded='true'] .source__arrow {
	transform: rotate(180deg);
}

.source__panel {
	display: flex;
	flex-direction: column;
	min-height: 0;
}

.source {
	display: flex;
	flex-direction: column;
	overflow: hidden;
	min-height: 66px;
	max-height: clamp(196px, calc(100dvh - 525px), 360px);
}

.source + .card--changes {
	flex: 1 0 220px;
}
@media (max-height: 720px) {
	.manual:has(.source) {
		gap: 8px;
		min-height: 540px;
	}
	.source + .card--changes {
		flex-basis: 200px;
	}
}
.card__label {
	padding: 12px 16px 8px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.card__empty {
	padding: 20px 16px;
	padding-inline-end: var(--end-inset);
	font: var(--type-body-sm);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}

.card__comment {
	margin-top: auto;
	padding: var(--space-3) var(--space-4);
	padding-inline-end: var(--end-inset);
	border-top: 1px solid var(--border-subtle);
}
.card__comment :deep(textarea) {
	height: clamp(42px, 8dvh, 76px);
	resize: none;
}

.card__actions {
	display: flex;
	flex: none;
	justify-content: flex-end;
	align-items: center;
	gap: var(--space-2);
	padding: var(--space-3) var(--list-panel-inset);
	border-top: 1px solid var(--border-subtle);
}

.hero {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 16px 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.hero .card__label {
	padding: 0;
}

.manual__intro {
	display: contents;
}

.manual--wheel {
	container: wheel / size;
}

.manual--wheel .card--changes {
	flex: 1 0 200px;
}

.hero--wheel {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 3fr);
	column-gap: var(--space-5);
	align-items: start;
	min-height: 76px;
	max-height: 180px;
	padding-block: var(--space-2);
	overflow-wrap: anywhere;
}

.hero__source,
.hero__result {
	display: flex;
	flex-direction: column;
	gap: var(--space-1);
}

.hero__source {
	padding-top: var(--space-2);
}

@container wheel (height < 486px) {
	.manual__intro {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.hero--wheel {
		height: 76px;
		row-gap: var(--space-1);
		padding-block: var(--space-1);
	}
	.hero__source {
		flex-flow: row wrap;
		align-items: center;
		column-gap: var(--space-2);
		padding-top: 0;
	}
	.hero--wheel .hero__name {
		font: var(--type-h4);
	}
	.manual--wheel .card--changes {
		flex: 1;
	}
}

/* Keep the result beside the full title and artwork only when both fit. */
@container wheel (height < 486px) and (width >= 860px) {
	.manual__intro {
		grid-template-columns: minmax(min-content, 1.2fr) minmax(0, 1fr);
		gap: var(--space-3);
	}
	.manual--wheel :deep(.page-header h1) {
		white-space: nowrap;
	}
	.hero--wheel {
		grid-column: 2;
		grid-row: 1 / 3;
		grid-template-columns: minmax(0, 1fr);
	}
}

.hero__accent {
	position: absolute;
	top: 0;
	left: 20px;
	width: 48px;
	height: 4px;
	background: var(--accent);
	border-radius: 0 0 2px 2px;
}

.hero__group {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.hero__name {
	font: var(--type-h3);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.hero__desc {
	font: var(--type-body);
	color: var(--text-body);
	text-wrap: pretty;
}

.entry {
	display: grid;
	grid-template-columns: 120px minmax(0, 1fr) minmax(0, 1.5fr);
	gap: 16px;
	align-items: center;
	padding: 10px 16px;
	font: var(--type-body-sm);
}

.entry--head {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
}

.entry__time {
	font: var(--type-caption);
	color: var(--text-muted);
}

.entry__who {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
}

.entry__actor-row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.entry__actor {
	font-weight: 600;
	color: var(--text-strong);
}

.entry__changes {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.row {
	padding: var(--space-3) var(--space-4);
	padding-inline-end: var(--end-inset);
	border-top: 1px solid var(--border-subtle);
}

.row__who {
	min-width: 0;
}

.row__preview {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 18px minmax(0, 1fr);
	place-items: center;
	min-width: 0;
	min-height: calc(var(--form-control-height) + 18px);
	padding: 7px var(--space-2);
	row-gap: 2px;
	font: var(--fw-medium) var(--fs-14) / 1.3 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-body);
	background: var(--surface-page);
	border-radius: var(--radius-sm);
	overflow-wrap: anywhere;
	text-align: center;
}

.row__label {
	font: var(--type-caption);
	color: var(--text-muted);
}

.row__arrow {
	grid-column: 2;
	grid-row: 1 / 3;
	color: var(--text-subtle);
}

.row__now {
	color: var(--text-strong);
}

.row__now--same {
	color: var(--text-muted);
}

.row__now--failed {
	color: var(--danger-text);
}

.row__error {
	display: flex;
	grid-column: 1 / -1;
	align-items: flex-start;
	gap: 6px;
	margin: 0;
	font: var(--type-body-sm);
	color: var(--danger-text);
}
</style>
