<script setup lang="ts">
import { interfacePages as pages } from '../../interface/application'
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { Login, ManualChange } from '../../api-facade/contracts'
import JournalSourceLabel from '../../components/JournalSourceLabel.vue'
import UserResourcesPanel from '../../components/UserResourcesPanel.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiInput from '../../components/ui/UiInput.vue'
import UiPageTitle from '../../components/ui/UiPageTitle.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
import { RouteName } from '../../router/routeNames'
import { useManualStore, type ManualRow as Row } from '../../stores/manualStore'
import { useMembersStore } from '../../stores/membersStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import { formatMoment } from '../../utils/format'
import { formatUsesLeft } from '../../utils/formatResource'
import { countItems } from '../../utils/userItems'

type RowType = Row['type']

const router = useRouter()
const manualStore = useManualStore()
const membersStore = useMembersStore()
const resourcesStore = useResourcesStore()
const sessionStore = useSessionStore()

const draft = computed(() => manualStore.draft)

const parentLabel = computed(() => {
	switch (draft.value?.kind) {
		case 'fix':
		case 'effect-end':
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

	return current?.kind === 'wheel' ||
		current?.kind === 'use' ||
		current?.kind === 'effect-end'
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

const typeOptions = [
	{ value: 'points', label: 'Очки' },
	{ value: 'shared-points', label: 'Общие очки' },
	{ value: 'item', label: 'Предмет' },
	{ value: 'perk', label: 'Перк' },
	{ value: 'effect', label: 'Эффект' },
]

const isNumeric = (type: RowType) =>
	type === 'points' || type === 'shared-points' || type === 'item'

const isItemRemoval = (row: Row) => row.type === 'item' && row.act === 'minus'

const userItems = (row: Row) => resourcesStore.byUser[row.who]?.items ?? []

/** the shared points belong to the party, so there is nobody to pick */
const SHARED_WHO = [{ value: '', label: 'Вся пати' }]

const userOptions = computed(() =>
	membersStore.users.map((p) => ({
		value: p.login,
		label:
			p.login === sessionStore.login
				? `${membersStore.nameOf(p.login)} (ты)`
				: membersStore.nameOf(p.login),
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

const actionOptions = (type: RowType) =>
	isNumeric(type)
		? [
				{ value: 'plus', label: 'Добавить' },
				{ value: 'minus', label: type === 'item' ? 'Забрать' : 'Снять' },
			]
		: [
				{ value: 'grant', label: 'Выдать' },
				{ value: 'revoke', label: 'Забрать' },
			]

const itemsForRemoval = (row: Row) =>
	userItems(row).map((item) => ({
		value: String(item.id),
		label: `${item.name} №${item.id}`,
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
			return resources.effects.some((e) => e.id === id) ? 1 : 0
	}
}

/** the new value is outside of the bounds of the point type */
const outOfBounds = (row: Row, value: number) => {
	if (row.type !== 'points' && row.type !== 'shared-points') return false

	const type = resourcesStore.pointTypes.find((t) => t.id === Number(row.resId))

	return (
		!!type &&
		((type.minimum !== null && value < type.minimum) ||
			(type.maximum !== null && value > type.maximum))
	)
}

const calcItemRemoval = (row: Row) => {
	const items = userItems(row)
	const copy = items.find((item) => String(item.id) === row.resId)
	const duplicate =
		!!copy &&
		rows.value.some(
			(other) =>
				other !== row && isItemRemoval(other) && other.resId === row.resId,
		)
	let error = ''
	if (!resourcesStore.canActFor(row.who)) {
		error = 'Только администратор может забрать чужой предмет в строке %'
	} else if (duplicate) {
		error = 'Копия в строке % уже выбрана в другом изменении'
	} else if (row.resId && !copy) {
		error = 'У участника больше нет копии из строки %'
	}

	return {
		delta: -1,
		was: copy ? formatUsesLeft(copy) : '—',
		now: copy ? 'нет' : '—',
		changed: !!copy,
		empty: copy ? '' : 'копию предмета в строке %',
		error,
	}
}

/**
 * what the row does to the resources of the user; `empty` names the field to
 * fill and `error` says what is wrong (`%` stands for the number of the row)
 */
const calc = (row: Row) => {
	if (isItemRemoval(row)) return calcItemRemoval(row)

	const was = held(row)
	const name =
		resourceOptions(row.type).find((o) => o.value === row.resId)?.label ?? ''

	if (isNumeric(row.type)) {
		const amount = Math.abs(parseInt(row.n, 10) || 0)
		const delta = row.act === 'plus' ? amount : -amount
		const now = was + delta

		return {
			delta,
			was: String(was),
			now: String(now),
			changed: was !== now,
			empty: !row.resId
				? 'ресурс в строке %'
				: amount
					? ''
					: 'количество в строке %',
			error:
				amount && outOfBounds(row, now)
					? `Значение в строке % должно быть в границах «${name}»`
					: '',
		}
	}

	const grant = row.act === 'grant'

	return {
		delta: 0,
		was: was ? 'есть' : 'нет',
		now: grant ? 'есть' : 'нет',
		changed: !!was !== grant,
		empty: row.resId ? '' : 'ресурс в строке %',
		error:
			row.resId && !grant && !was
				? `Ресурс в строке % должен быть у ${row.who}, чтобы его забрать`
				: '',
	}
}

/** only the row whose error the footer names turns red */
const firstWrong = computed(() => rows.value.find((row) => calc(row).error))

const views = computed(() =>
	rows.value.map((row) => {
		const result = calc(row)
		const failed = !!result.error && row === firstWrong.value
		const removesItem = isItemRemoval(row)

		return {
			row,
			result,
			isShared: row.type === 'shared-points',
			removesItem,
			hasAmount: !removesItem && isNumeric(row.type),
			resources: removesItem ? itemsForRemoval(row) : resourceOptions(row.type),
			actions: actionOptions(row.type),
			tone: failed ? 'failed' : result.changed ? 'changed' : 'same',
			// a take of what the user lacks is wrong in its action, the rest in the amount
			wrongAct: failed && !isNumeric(row.type),
			wrongAmount: failed && !removesItem && isNumeric(row.type),
		}
	}),
)

const onType = (row: Row, type: string) => {
	row.type = type as RowType
	row.resId = resourceOptions(row.type)[0]?.value ?? ''
	row.act = actionOptions(row.type)[0].value
	row.n = ''
}

const onWho = (row: Row, who: string) => {
	row.who = who
	if (isItemRemoval(row)) row.resId = ''
	panelUser.value = who
}

const onAction = (row: Row, action: string) => {
	row.act = action
	if (row.type === 'item') {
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

/** the first thing that keeps the form from being applied: a wrong value before an empty field */
const why = computed(() => {
	const at = (key: 'error' | 'empty') => {
		const i = views.value.findIndex((v) => v.result[key])

		return i < 0 ? '' : views.value[i].result[key].replace('%', String(i + 1))
	}
	const error = at('error')

	if (error) return { text: error, isError: true }
	if (!rows.value.length)
		return { text: 'Добавьте хотя бы одно изменение', isError: false }

	const empty = at('empty')

	return empty ? { text: `Заполните ${empty}`, isError: false } : undefined
})

const onApply = () => {
	if (!why.value) void manualStore.apply(rows.value.map(toChange))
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
			<span class="crumbs__current">{{ currentLabel }}</span>
		</div>

		<UiPageTitle :location="pages.manual">
			{{ draft.kind === 'fix' ? 'Исправить запись' : pages.manual.label }}
		</UiPageTitle>

		<div class="layout">
			<div class="main">
				<div
					v-if="draft.kind === 'fix' || draft.kind === 'effect-end'"
					class="card card--quiet"
				>
					<div class="card__label">
						{{
							draft.kind === 'fix'
								? 'Исходная запись'
								: `Завершён эффект: ${draft.name}`
						}}
					</div>
					<div class="entry entry--head">
						<span>Когда</span>
						<span>Кто и через что</span>
						<span>Изменения</span>
					</div>
					<div class="entry">
						<span class="entry__time">{{ formatMoment(draft.entry.at) }}</span>
						<span class="entry__who">
							<span class="entry__actor-row">
								<span class="entry__actor">{{
									membersStore.nameOf(draft.entry.actor)
								}}</span>
							</span>
							<JournalSourceLabel
								:source="draft.entry.source"
								:corrects-entry-id="draft.entry.correctsEntryId"
							/>
						</span>
						<span class="entry__changes">
							<UiBadge
								v-for="(change, i) in draft.entry.changes"
								:key="i"
								:tone="
									change.login === sessionStore.login ? 'accent' : 'neutral'
								"
							>
								{{ change.login ? `${membersStore.nameOf(change.login)}: ` : ''
								}}{{ change.text
								}}{{
									change.receiver
										? ` → ${membersStore.nameOf(change.receiver)}`
										: ''
								}}
							</UiBadge>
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

					<div v-for="(view, i) in views" :key="i" class="row">
						<UiSelect
							v-if="view.isShared"
							compact
							label="Кому"
							:options="SHARED_WHO"
							model-value=""
							disabled
						/>
						<UiSelect
							v-else
							compact
							label="Кому"
							:options="userOptions"
							:model-value="view.row.who"
							@update:model-value="onWho(view.row, $event)"
						/>
						<UiSelect
							compact
							label="Тип"
							:options="typeOptions"
							:model-value="view.row.type"
							@update:model-value="onType(view.row, $event)"
						/>
						<UiSelect
							:key="view.removesItem ? 'copy' : 'resource'"
							v-model="view.row.resId"
							compact
							:label="view.removesItem ? 'Копия' : 'Ресурс'"
							:placeholder="view.resources.length ? 'Выбрать' : 'Нет вариантов'"
							:options="view.resources"
							:invalid="view.removesItem && view.tone === 'failed'"
						/>
						<UiSelect
							:model-value="view.row.act"
							compact
							label="Действие"
							:options="view.actions"
							:invalid="view.wrongAct"
							@update:model-value="onAction(view.row, $event)"
						/>
						<UiInput
							v-if="view.hasAmount"
							v-model="view.row.n"
							compact
							label="Сколько"
							placeholder="0"
							:invalid="view.wrongAmount"
						/>
						<div class="row__result">
							<div class="row__preview">
								<span class="row__label">Сейчас → станет</span>
								<span class="row__values">
									<span class="row__was">{{ view.result.was }}</span>
									<span class="row__arrow">→</span>
									<span class="row__now" :class="`row__now--${view.tone}`">
										{{ view.result.now }}
									</span>
								</span>
							</div>
							<span class="row__remove">
								<UiIconButton
									icon="x"
									size="sm"
									label="Убрать изменение"
									@click="rows.splice(i, 1)"
								/>
							</span>
						</div>
					</div>

					<div v-if="!rows.length" class="card__empty">
						Изменений пока нет. Нажми «Добавить изменение».
					</div>

					<div class="card__actions">
						<UiButton variant="ghost" size="sm" icon="plus" @click="addRow">
							Добавить изменение
						</UiButton>
						<span
							class="card__why"
							:class="{ 'card__why--error': why?.isError }"
							>{{ why?.text }}</span
						>
						<UiButton variant="outline" @click="manualStore.close()"
							>Отмена</UiButton
						>
						<UiButton
							icon="check"
							:disabled="!!why || manualStore.applying"
							@click="onApply"
							>{{
								draft.kind === 'fix' ? 'Добавить исправление' : 'Применить'
							}}</UiButton
						>
					</div>
				</div>
			</div>

			<UserResourcesPanel v-model:user="panelUser" class="side" />
		</div>
	</div>
</template>

<style scoped>
.manual {
	display: flex;
	flex-direction: column;
	gap: 16px;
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
	color: var(--text-strong);
}

.layout {
	display: flex;
	flex-wrap: wrap;
	gap: 20px;
	align-items: flex-start;
}

.main {
	display: flex;
	flex: 999 1 460px;
	flex-direction: column;
	gap: 16px;
	min-width: 0;
}

.side {
	flex: 1 1 280px;
	box-sizing: border-box;
}

.card {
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

.card__why {
	flex: 1;
	min-width: 0;
	font: var(--type-body-sm);
	color: var(--text-muted);
	text-align: right;
}

.card__why--error {
	color: var(--danger-text);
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
	grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
	gap: 12px;
	align-items: end;
	padding: 12px 16px;
	border-top: 1px solid var(--border-subtle);
}

.row__result {
	display: flex;
	align-items: flex-end;
	gap: 8px;
}

.row__preview {
	display: flex;
	flex: 1;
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
	align-items: center;
	gap: 6px;
	height: 40px;
	font: var(--type-mono);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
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
	display: flex;
	align-items: center;
	height: 40px;
}
</style>
