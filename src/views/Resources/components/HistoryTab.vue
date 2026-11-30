<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import type {
	JournalEntry,
	JournalQuery,
	ResourceRef,
} from '../../../api-facade/contracts'
import UiButton from '../../../components/ui/UiButton.vue'
import ConfirmDialog from '../../../components/ConfirmDialog.vue'
import { usePartiesStore } from '../../../stores/partiesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useToastStore } from '../../../stores/toastStore'
import UiFilterSelect from '../../../components/ui/UiFilterSelect.vue'
import UiRowMenu from '../../../components/ui/UiRowMenu.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import { useJournalPages } from '../../../composables/useJournalPages'
import { useManualStore } from '../../../stores/manualStore'
import { useMembersStore } from '../../../stores/membersStore'
import {
	dayOf,
	formatDay,
	formatShortDay,
	timeOf,
	today,
} from '../../../utils/calendar'
import JournalSourceLabel from '../../../components/JournalSourceLabel.vue'
import UiCountBadge from '../../../components/ui/UiCountBadge.vue'
import { journalSourceGroups } from '../../../utils/journalSource'

type FilterKey = 'user' | 'resource' | 'source' | 'period'

type Props = {
	/** user to filter by initially */
	user?: string
}

const { user } = defineProps<Props>()

const membersStore = useMembersStore()
const manualStore = useManualStore()
const partiesStore = usePartiesStore()
const sessionStore = useSessionStore()
const confirmingReset = ref(false)

const onReset = async () => {
	if (partiesStore.busy) return
	try {
		if (await partiesStore.reset()) {
			confirmingReset.value = false
			useToastStore().show('Прогресс пати сброшен', sessionStore.season?.name)
		}
	} catch (e) {
		useToastStore().error(e)
	}
}

const ALL = ''

const resourceKinds: { value: ResourceRef['kind']; label: string }[] = [
	{ value: 'points', label: 'очки' },
	{ value: 'item', label: 'предметы' },
	{ value: 'perk', label: 'перки' },
	{ value: 'effect', label: 'эффекты' },
]

const periods: {
	value: string
	label: string
	duration?: Temporal.DurationLike
}[] = [
	{ value: 'day', label: 'за день', duration: { hours: 24 } },
	{ value: 'week', label: 'за неделю', duration: { hours: 168 } },
	{ value: 'month', label: 'за месяц', duration: { months: 1 } },
	{ value: ALL, label: 'за всё время' },
]

const filters = reactive<Record<FilterKey, string>>({
	user: user ?? ALL,
	resource: ALL,
	source: ALL,
	period: 'week',
})

const specs = computed(() => [
	{
		key: 'user' as const,
		title: 'Игрок',
		options: [
			{ value: ALL, label: 'все' },
			...membersStore.users.map((p) => ({
				value: p.login,
				label: membersStore.nameOf(p.login),
			})),
		],
	},
	{
		key: 'resource' as const,
		title: 'Ресурс',
		options: [{ value: ALL, label: 'все' }, ...resourceKinds],
	},
	{
		key: 'source' as const,
		title: 'Источник',
		options: [
			{ value: ALL, label: 'все' },
			...journalSourceGroups.map(({ value, label }) => ({ value, label })),
		],
	},
	{
		key: 'period' as const,
		title: 'Период',
		options: periods,
	},
])

/** the filter picks a kind of resource: a list of single entities would run to hundreds of options */
const toResource = (value: string): JournalQuery['resource'] => {
	const found = resourceKinds.find((k) => k.value === value)

	return found && { kind: found.value }
}

watch(
	() => user,
	() => {
		filters.user = user ?? ALL
	},
)

const { entries, cursor, pending, failed, ended, more, retry } =
	useJournalPages(() => ({
		user: filters.user || undefined,
		resource: toResource(filters.resource),
		sourceEventKinds: journalSourceGroups.find(
			(g) => g.value === filters.source,
		)?.kinds,
		period: periods.find((period) => period.value === filters.period)?.duration,
	}))

const moreTarget = useTemplateRef<HTMLElement>('moreTarget')
watch(
	[moreTarget, cursor],
	([target, nextCursor], _, onCleanup) => {
		if (!target) return

		// Observe again after each page so a short table can keep filling the viewport.
		const observer = new IntersectionObserver(([entry]) => {
			if (
				entry?.isIntersecting &&
				target === moreTarget.value &&
				nextCursor === cursor.value
			) {
				void more()
			}
		})
		observer.observe(target)
		onCleanup(() => observer.disconnect())
	},
	{ flush: 'post' },
)

const dayTitle = (day: string) => {
	const now = Temporal.PlainDate.from(today())

	if (day === now.toString()) return 'Сегодня'
	if (day === now.subtract({ days: 1 }).toString()) return 'Вчера'

	return formatDay(day)
}

/** «+3 билета» is green, «−100 золота» red, the rest stays neutral */
const toneOf = (text: string) =>
	text.startsWith('+') ? 'plus' : text.startsWith('−') ? 'minus' : undefined

/** the original entry may still be on an older page */
const fixOf = ({ correctsEntryId }: JournalEntry) => {
	if (correctsEntryId === undefined) return undefined

	const target = entries.value.find((e) => e.id === correctsEntryId)

	return target
		? {
				id: target.id,
				text: `Исправляет запись от ${formatShortDay(dayOf(target.at))}, ${timeOf(target.at)}`,
			}
		: { text: 'Исправляет более раннюю запись' }
}

const days = computed(() => {
	const result: {
		day: string
		title: string
		rows: ReturnType<typeof rowOf>[]
	}[] = []

	for (const entry of entries.value) {
		const day = dayOf(entry.at)
		let group = result.at(-1)

		if (group?.day !== day) {
			group = { day, title: dayTitle(day), rows: [] }
			result.push(group)
		}

		group.rows.push(rowOf(entry))
	}

	return result
})

function rowOf(entry: JournalEntry) {
	return {
		entry,
		time: timeOf(entry.at),
		fix: fixOf(entry),
		changes: entry.changes.map((c) => ({ ...c, tone: toneOf(c.text) })),
		menu: [
			...entry.changes.flatMap((change, i) =>
				manualStore.canAccess &&
				change.isManualChange &&
				change.login &&
				change.resource?.kind === 'effect'
					? [
							{
								label: change.resource.name,
								icon: 'pencil',
								select: () => manualStore.startEffectEnd(entry, i),
							},
						]
					: [],
			),
			{
				label: 'Исправить',
				icon: 'pencil',
				select: () => manualStore.startFix(entry),
			},
		],
	}
}

const table = useTemplateRef<HTMLElement>('table')
const highlighted = ref<number>()

let unhighlight: ReturnType<typeof setTimeout> | undefined

function showEntry(id: number) {
	table.value
		?.querySelector(`[data-entry="${id}"]`)
		?.scrollIntoView({ behavior: 'smooth', block: 'center' })

	highlighted.value = id
	clearTimeout(unhighlight)
	unhighlight = setTimeout(() => (highlighted.value = undefined), 2000)
}
</script>

<template>
	<div class="bar">
		<UiFilterSelect
			v-for="spec in specs"
			:key="spec.key"
			v-model="filters[spec.key]"
			:label="spec.title"
			:options="spec.options"
			:active="filters[spec.key] !== ALL"
		/>
		<UiCountBadge class="bar__count" :value="entries.length" />
		<UiButton
			v-if="sessionStore.isAdmin"
			variant="outline"
			size="sm"
			:disabled="partiesStore.busy"
			@click="confirmingReset = true"
			>Сбросить прогресс</UiButton
		>
	</div>
	<ConfirmDialog
		:open="confirmingReset"
		:title="`Сбросить прогресс «${sessionStore.season?.name ?? ''}»?`"
		text="У всех участников исчезнут ресурсы, игры, списки желаемого, таймеры, оценки, отзывы, статистика и история. Очки вернутся к стартовым значениям. Участники, настройки, каталоги и пункты колеса сохранятся. Отменить сброс нельзя."
		ok-label="Сбросить прогресс"
		:busy="partiesStore.busy"
		@close="confirmingReset = false"
		@confirm="onReset"
	/>

	<div
		ref="table"
		class="table"
		role="table"
		aria-label="Журнал"
		:aria-busy="!!pending"
	>
		<div class="row row--head" role="row">
			<span role="columnheader">Время</span>
			<span role="columnheader">Кто и через что</span>
			<span role="columnheader">Изменения</span>
		</div>

		<template v-for="group in days" :key="group.day">
			<div class="day" role="row">
				<span role="columnheader">{{ group.title }}</span>
				<UiCountBadge
					class="day__count"
					:value="group.rows.length"
					role="cell"
				/>
			</div>

			<UiRowMenu
				v-for="row in group.rows"
				:key="row.entry.id"
				class="row row--body"
				:class="{ 'row--on': highlighted === row.entry.id }"
				role="row"
				:data-entry="row.entry.id"
				label="Действия с записью"
				:items="row.menu"
			>
				<span class="time" role="cell">{{ row.time }}</span>

				<span class="col" role="cell">
					<span class="who">
						<UiUserAvatar
							:name="membersStore.nameOf(row.entry.actor)"
							:color="membersStore.colorOf(row.entry.actor)"
							:src="membersStore.avatarOf(row.entry.actor)"
							:size="24"
						/>
						<span class="who__name">{{
							membersStore.nameOf(row.entry.actor)
						}}</span>
					</span>
					<JournalSourceLabel
						:source="row.entry.source"
						:corrects-entry-id="row.entry.correctsEntryId"
					/>
					<button
						v-if="row.fix?.id !== undefined"
						class="fix fix--link"
						type="button"
						@click="showEntry(row.fix.id)"
					>
						{{ row.fix.text }}
					</button>
					<span v-else-if="row.fix" class="fix">{{ row.fix.text }}</span>
				</span>

				<span class="changes" role="cell">
					<span
						v-for="(change, i) in row.changes"
						:key="i"
						class="change"
						:class="change.tone && `change--${change.tone}`"
					>
						<span v-if="change.login" class="change__who">{{
							membersStore.nameOf(change.login)
						}}</span>
						{{ change.text
						}}{{
							change.receiver
								? ` → ${membersStore.nameOf(change.receiver)}`
								: ''
						}}
					</span>
				</span>
			</UiRowMenu>
		</template>

		<div v-if="ended && !entries.length" class="empty">
			Под эти фильтры ничего нет.
		</div>
		<div v-if="failed" class="empty" role="row">
			<div role="cell">
				<UiButton type="button" variant="outline" size="sm" @click="retry">
					Повторить загрузку
				</UiButton>
			</div>
		</div>
		<div
			v-else-if="cursor"
			ref="moreTarget"
			class="table__end"
			aria-hidden="true"
		></div>
	</div>
</template>

<style scoped>
.bar {
	display: flex;
	flex-wrap: wrap;
	gap: 12px;
	align-items: center;
}

.bar__count {
	margin-left: auto;
}

.table {
	position: relative;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.table__end {
	position: absolute;
	inset: auto 0 0;
	height: min(var(--space-20), 100%);
	pointer-events: none;
}

.row {
	display: grid;
	grid-template-columns: 56px minmax(0, 1.05fr) minmax(0, 1.7fr);
	gap: 16px;
	align-items: center;
	box-sizing: border-box;
	padding: 12px 60px 12px 20px;
}

.row--head {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
}

.row--body {
	min-height: 72px;
	border-top: 1px solid var(--border-subtle);
}

.row--body:hover,
.row--on {
	background: var(--surface-sunken);
}

.row--on::before {
	position: absolute;
	top: 16px;
	bottom: 16px;
	left: 0;
	width: 3px;
	content: '';
	background: var(--accent);
	border-radius: 2px;
}

.day {
	display: flex;
	gap: 12px;
	align-items: center;
	padding: 10px 20px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
	border-top: 1px solid var(--border-subtle);
}

.day .day__count {
	--ui-badge-bg: var(--surface-card);
}

.time {
	font: 500 14px / 1.2 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-muted);
}

.col {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
}

.who {
	display: flex;
	gap: 8px;
	align-items: center;
}

.who__name {
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
}

.fix {
	font: var(--type-caption);
	color: var(--text-muted);
}

.fix {
	padding: 0;
	text-align: left;
	color: var(--info-text);
	background: none;
	border: 0;
}

.fix--link {
	cursor: pointer;
}

.fix--link:hover {
	text-decoration: underline;
}

.changes {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.change {
	display: inline-flex;
	gap: 6px;
	align-items: center;
	height: 26px;
	padding: 0 10px;
	font: 500 12px / 1 var(--font-body);
	white-space: nowrap;
	color: var(--text-body);
	background: var(--surface-sunken);
	border-radius: var(--radius-pill);
}

.change--plus {
	color: var(--success-text);
	background: var(--success-soft);
}

.change--minus {
	color: var(--danger-text);
	background: var(--danger-soft);
}

.change__who {
	color: var(--text-muted);
}

.empty {
	padding: 20px;
	font: var(--type-body-sm);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
