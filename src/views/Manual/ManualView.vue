<script setup lang="ts">
import { interfacePages as pages } from '../../interface/application'
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	useTemplateRef,
	watch,
} from 'vue'
import { useRouter } from 'vue-router'
import type { Login, ManualChange } from '../../api-facade/contracts'
import HistoryEventSummary from '../../components/HistoryEventSummary.vue'
import UserResourcesPanel from '../../components/UserResourcesPanel.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiInput from '../../components/ui/UiInput.vue'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import { RouteName } from '../../router/routeNames'
import { useManualStore, type ManualRow as Row } from '../../stores/manualStore'
import { useMembersStore } from '../../stores/membersStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import { formatMoment } from '../../utils/format'
import { formatUsesLeft } from '../../utils/formatResource'
import { plural } from '../../utils/plural'
import { countItems } from '../../utils/userItems'
import manualHeaderUrl from './manual-header.svg?no-inline'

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
const sessionStore = useSessionStore()

const draft = computed(() => manualStore.draft)
const page = computed(() =>
	draft.value?.kind === 'fix'
		? { ...pages.manual, title: 'Исправить запись' }
		: pages.manual,
)

const parentLabel = computed(() => {
	switch (draft.value?.kind) {
		case 'fix':
			return 'История'
		case 'free':
			return 'Главная'
		case 'use':
			return { items: 'Предметы', perks: 'Перки', effects: 'Эффекты' }[
				draft.value.source
			]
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
const panelUser = computed({
	get: () => draft.value?.panelUser ?? sessionStore.login,
	set: (login: Login) => {
		if (draft.value) draft.value.panelUser = login
	},
})

// The app applies CSS zoom, so use the same layout units as the form.
const needsFloatingPanel = () => document.body.offsetWidth < 1100
const narrow = ref(needsFloatingPanel())
const panelOpen = ref(!narrow.value)
const panel = useTemplateRef('panel')
const panelButton = useTemplateRef('panelButton')

const panelResize = new ResizeObserver(() => {
	narrow.value = needsFloatingPanel()
})
watch(narrow, (floating) => {
	if (floating) panelOpen.value = false
})

async function setPanelOpen(open: boolean) {
	panelOpen.value = open
	await nextTick()
	if (open) panel.value?.focusClose()
	else panelButton.value?.$el.focus({ preventScroll: true })
}

function onPanelKeydown(event: KeyboardEvent) {
	if (
		!panelOpen.value ||
		event.key !== 'Escape' ||
		event.defaultPrevented ||
		event.isComposing
	)
		return
	if (document.querySelector('[aria-modal="true"]')) return
	event.preventDefault()
	void setPanelOpen(false)
}

onMounted(() => {
	panelResize.observe(document.body)
	window.addEventListener('keydown', onPanelKeydown)
})

onBeforeUnmount(() => {
	panelResize.disconnect()
	window.removeEventListener('keydown', onPanelKeydown)
})

const actionValue = (type: RowType, act: string) => `${type}:${act}`

const actionGroup = (
	type: RowType,
	title: string,
	actions: [string, string][],
) => ({
	title,
	options: actions.map(([act, label]) => ({
		value: actionValue(type, act),
		label,
		type,
		act,
	})),
})

const actionGroups = [
	actionGroup('points', 'Очки', [
		['plus', 'Добавить очки'],
		['minus', 'Снять очки'],
	]),
	actionGroup('shared-points', 'Общие очки', [
		['plus', 'Добавить общие очки'],
		['minus', 'Снять общие очки'],
	]),
	actionGroup('item', 'Предметы', [
		['plus', 'Добавить предмет'],
		['minus', 'Забрать предмет'],
	]),
	actionGroup('perk', 'Перки', [
		['grant', 'Выдать перк'],
		['revoke', 'Забрать перк'],
	]),
	actionGroup('effect', 'Эффекты', [
		['grant', 'Выдать эффект'],
		['revoke', 'Забрать эффект'],
	]),
]
const actions = actionGroups.flatMap((group) => group.options)

const isNumeric = (type: RowType) =>
	type === 'points' || type === 'shared-points' || type === 'item'

const isItemRemoval = (row: Row) => row.type === 'item' && row.act === 'minus'

const userItems = (row: Row) => resourcesStore.byUser[row.who]?.items ?? []

/** the shared points belong to the party, so there is nobody to pick */
const SHARED_WHO = [{ value: '', label: 'Вся пати' }]

const userOptions = computed(() =>
	membersStore.users.map((p) => ({
		value: p.login,
		label: membersStore.nameOf(p.login),
	})),
)

const resourceOptions = (type: RowType) => {
	if (type === 'points' || type === 'shared-points') {
		const types =
			type === 'points'
				? resourcesStore.personalTypes
				: resourcesStore.sharedTypes

		return types.map((t) => ({ value: String(t.id), label: t.name }))
	}

	const kinds = { item: 'items', perk: 'perks', effect: 'effects' } as const

	return (resourcesStore.catalogs[kinds[type]] ?? []).map((o) => ({
		value: String(o.id),
		label: o.name,
	}))
}

const itemsForRemoval = (row: Row) =>
	userItems(row).map((item) => ({
		value: String(item.id),
		label: item.name,
		hint: `${formatUsesLeft(item)} ${plural(item.usesMax, ['применения', 'применений', 'применений'])}`,
	}))

const held = (row: Row) => {
	const resources = resourcesStore.byUser[row.who]
	const id = Number(row.resId)

	if (row.type === 'shared-points') return resourcesStore.sharedPoints[id] ?? 0

	if (!resources) return 0

	switch (row.type) {
		case 'points':
			return resources.points[id] ?? 0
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

	const type = resourcesStore.pointTypes.find((t) => t.id === Number(row.resId))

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

	const preview =
		row.type === 'item' ? itemPreviews.value.get(row.id) : undefined
	const was = preview?.was ?? held(row)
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
		const copies = removesItem ? itemsForRemoval(row) : []

		return {
			row,
			result,
			isShared: row.type === 'shared-points',
			removesItem,
			hasAmount: !removesItem && isNumeric(row.type),
			resources: removesItem ? [] : resourceOptions(row.type),
			copyGroups: [
				{
					options: copies.length
						? [{ value: '', label: 'Выбрать' }, ...copies]
						: [],
				},
			],
			hasCopies: copies.length > 0,
			action: actionValue(row.type, row.act),
			errorId: result.error ? `manual-row-${row.id}-error` : undefined,
			tone: result.error
				? 'failed'
				: result.was === result.now
					? 'same'
					: 'changed',
		}
	}),
)

const errorAttrs = (
	view: (typeof views.value)[number],
	field: RowError['field'],
) =>
	view.result.error?.field === field
		? { invalid: true, 'aria-invalid': true, 'aria-describedby': view.errorId }
		: {}

const onWho = (row: Row, who: string) => {
	row.who = who
	if (isItemRemoval(row)) row.resId = ''
	panelUser.value = who
}

const onAction = (row: Row, value: string) => {
	const action = actions.find((option) => option.value === value)
	if (!action) return

	const typeChanged = row.type !== action.type
	const wasItemRemoval = isItemRemoval(row)
	row.type = action.type
	row.act = action.act

	if (typeChanged) row.n = ''
	if (typeChanged || wasItemRemoval !== isItemRemoval(row)) {
		row.resId = isItemRemoval(row)
			? ''
			: (resourceOptions(row.type)[0]?.value ?? '')
	}
}

const addRow = () => rows.value.push(manualStore.newRow(panelUser.value))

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

const canApply = computed(
	() =>
		views.value.length > 0 &&
		views.value.every(({ result }) => result.complete && !result.error),
)

const onApply = () => {
	if (canApply.value) void manualStore.apply(rows.value.map(toChange))
}

/** an inventory in the store may be old, so each one is read once per opening */
const refreshed = new Set<Login>()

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
	if (!current || !manualStore.canAccess) {
		router.replace({ name: RouteName.Home })
		return
	}

	await Promise.all([
		resourcesStore.loadSharedPoints(),
		resourcesStore.loadCatalog('items'),
		resourcesStore.loadCatalog('perks'),
		resourcesStore.loadCatalog('effects'),
	])
})

watch(
	() => manualStore.canAccess,
	(allowed) => {
		if (!allowed) manualStore.close()
	},
)
</script>

<template>
	<div v-if="draft && manualStore.canAccess" class="manual">
		<div class="crumbs">
			<a @click="manualStore.close(false)">{{ parentLabel }}</a>
			<span>/</span>
			<span class="crumbs__current" :title="currentLabel">{{
				currentLabel
			}}</span>
		</div>

		<UiPageHeader :location="page" :motif="`${manualHeaderUrl}#manual-header`">
			<template #actions>
				<UiButton
					v-if="!panelOpen"
					class="manual__open"
					ref="panelButton"
					size="sm"
					variant="outline"
					aria-controls="manual-resources"
					aria-expanded="false"
					@click="setPanelOpen(true)"
				>
					<UiIcon class="manual__panel-icon" name="panel-left" :size="16" />
					{{ pages.manual.children.resources.label }}
				</UiButton>
			</template>
		</UiPageHeader>

		<div class="layout">
			<UiScrollArea class="main">
				<div v-if="draft.kind === 'fix'" class="card card--quiet">
					<div class="card__label">Исходная запись</div>
					<div class="entry entry--head">
						<span>Когда</span>
						<span>Инициатор</span>
						<span>Событие</span>
					</div>
					<div class="entry">
						<span class="entry__time">{{
							formatMoment(draft.entry.createdDate)
						}}</span>
						<span class="entry__who">
							<span class="entry__actor-row">
								<span class="entry__actor">{{
									membersStore.nameOf(draft.entry.actorLogin)
								}}</span>
							</span>
						</span>
						<span class="entry__changes">
							<HistoryEventSummary :entry="draft.entry" />
						</span>
					</div>
				</div>

				<div v-else-if="draft.kind === 'wheel'" class="hero">
					<span class="hero__accent"></span>
					<span class="card__label">Выпало на колесе</span>
					<span class="hero__group">{{ draft.group }}</span>
					<span class="hero__name">{{ draft.name }}</span>
					<span class="hero__desc">{{ draft.description }}</span>
				</div>

				<div v-else-if="draft.kind === 'use'" class="hero">
					<span class="hero__accent"></span>
					<span class="card__label">{{
						draft.source === 'items'
							? 'Использован предмет'
							: 'Использован перк'
					}}</span>
					<span class="hero__name">{{ draft.name }}</span>
					<span v-if="draft.description" class="hero__desc">{{
						draft.description
					}}</span>
				</div>

				<div class="card">
					<div class="card__label">Изменения</div>

					<div
						v-for="(view, i) in views"
						:key="view.row.id"
						class="row"
						:class="{ 'row--without-amount': !view.hasAmount }"
						role="group"
						:aria-label="`Изменение ${i + 1}`"
					>
						<div class="row__who">
							<UiPicker
								label="Кому"
								:options="view.isShared ? SHARED_WHO : userOptions"
								:model-value="view.isShared ? '' : view.row.who"
								:disabled="view.isShared"
								v-bind="errorAttrs(view, 'who')"
								@update:model-value="onWho(view.row, $event)"
							/>
						</div>
						<div class="row__action">
							<UiPicker
								label="Действие"
								:groups="actionGroups"
								:model-value="view.action"
								v-bind="errorAttrs(view, 'action')"
								@update:model-value="onAction(view.row, $event)"
							/>
						</div>
						<div v-if="view.removesItem" class="row__resource">
							<UiPicker
								v-model="view.row.resId"
								label="Копия"
								:groups="view.copyGroups"
								:placeholder="view.hasCopies ? undefined : 'Нет копий'"
								:disabled="!view.hasCopies"
								show-selected-hint
								v-bind="errorAttrs(view, 'resource')"
							/>
						</div>
						<div v-else class="row__resource">
							<UiPicker
								v-model="view.row.resId"
								label="Ресурс"
								:placeholder="
									view.resources.length ? undefined : 'Нет вариантов'
								"
								:options="
									view.resources.length
										? [{ value: '', label: 'Выбрать' }, ...view.resources]
										: []
								"
							/>
						</div>
						<div v-if="view.hasAmount" class="row__amount">
							<UiInput
								v-model="view.row.n"
								label="Сколько"
								numeric
								v-bind="errorAttrs(view, 'amount')"
							/>
						</div>
						<div class="row__preview">
							<span class="row__label">Сейчас → станет</span>
							<span class="row__values">
								<template v-if="view.result.was">
									<span class="row__was">{{ view.result.was }}</span>
									<span class="row__arrow" aria-hidden="true">→</span>
									<span class="row__now" :class="`row__now--${view.tone}`">
										{{ view.result.now }}
									</span>
								</template>
								<span v-else class="row__was">—</span>
							</span>
						</div>
						<UiIconButton
							class="row__remove"
							icon="x"
							size="sm"
							:label="`Убрать изменение ${i + 1}`"
							@click="rows.splice(i, 1)"
						/>
						<p
							v-if="view.result.error"
							:id="view.errorId"
							class="row__error"
							aria-live="polite"
						>
							<UiIcon name="alert-triangle" :size="16" />
							{{ view.result.error.text }}
						</p>
					</div>

					<div v-if="!rows.length" class="card__empty">
						Изменений пока нет. Нажми «Добавить изменение».
					</div>

					<div class="card__actions">
						<UiButton variant="ghost" size="sm" icon="plus" @click="addRow">
							Добавить изменение
						</UiButton>
						<div class="card__buttons">
							<UiButton variant="outline" @click="manualStore.close()">
								Отмена
							</UiButton>
							<UiButton
								icon="check"
								:disabled="!canApply || manualStore.applying"
								@click="onApply"
							>
								{{
									draft.kind === 'fix' ? 'Добавить исправление' : 'Применить'
								}}
							</UiButton>
						</div>
					</div>
				</div>
			</UiScrollArea>

			<UserResourcesPanel
				:open="panelOpen"
				id="manual-resources"
				ref="panel"
				v-model:user="panelUser"
				class="side"
				:class="{ 'side--floating': narrow }"
				@close="setPanelOpen(false)"
			/>
		</div>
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

.manual__open {
	margin-inline-start: auto;
}

.manual__panel-icon {
	transform: scaleX(-1);
}

.layout {
	display: flex;
	flex: 1;
	min-height: 0;
	gap: var(--space-4);
}

.main {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--space-4);
	min-width: 0;
	padding-bottom: var(--space-1);
}

.main > * {
	flex: none;
}

.side {
	align-self: flex-start;
	flex: 0 0 280px;
	min-height: 0;
	max-height: 100%;
}

.side--floating {
	position: fixed;
	z-index: 90;
	top: calc(var(--topbar-h) + var(--space-3));
	right: var(--space-3);
	width: min(298px, 100vw - var(--space-6));
	max-height: calc(100% - var(--topbar-h) - var(--space-6));
	box-shadow: var(--shadow-3);
}

.card {
	container-type: inline-size;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.card--quiet {
	background: var(--surface-sunken);
	box-shadow: none;
}

.card--quiet .entry--head {
	background: transparent;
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
	font: var(--type-body-sm);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}

.card__actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-top: 1px solid var(--border-subtle);
}

.card__buttons {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: 8px;
	margin-inline-start: auto;
}

.card__actions button {
	min-height: 44px;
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
	display: grid;
	grid-template-columns: repeat(6, minmax(0, 1fr)) 44px;
	gap: 12px 8px;
	align-items: end;
	padding: 12px 16px;
	border-top: 1px solid var(--border-subtle);
}

.row__who,
.row__preview {
	grid-column: span 2;
}

.row__action {
	grid-column: span 5;
}

.row__resource {
	grid-column: span 3;
}

.row--without-amount .row__resource {
	grid-column: span 4;
}

.row__who,
.row__action,
.row__resource,
.row__amount {
	min-width: 0;
}

.row__preview {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
}

.row__label {
	font: 700 12px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.row__values {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	align-content: center;
	gap: 0 6px;
	min-height: 44px;
	font: var(--type-mono);
	font-variant-numeric: tabular-nums;
	overflow-wrap: anywhere;
}

.row__was {
	color: var(--text-muted);
}

.row__arrow {
	color: var(--text-subtle);
}

.row__now {
	font-weight: 700;
}

.row__now--same {
	color: var(--text-muted);
}

.row__now--changed {
	color: var(--text-strong);
}

.row__now--failed {
	color: var(--danger-text);
}

.row__remove {
	min-width: 44px;
	min-height: 44px;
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

@container (width < 28rem) {
	.row {
		grid-template-columns: repeat(4, minmax(0, 1fr)) 44px;
	}

	.row__action {
		grid-column: span 3;
	}

	.row__resource,
	.row--without-amount .row__resource {
		grid-column: 1 / -1;
	}

	.row__preview {
		grid-column: span 3;
	}

	.row--without-amount .row__preview {
		grid-column: span 4;
	}
}
</style>
