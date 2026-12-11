<script setup lang="ts">
import GameTableSection from './GameTableSection.vue'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import { computed, ref, watch } from 'vue'
import type {
	GameEndState,
	GameHistoryEntry,
} from '../../../api-facade/contracts'
import ListBar from '../../../components/ListBar.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import { useCompletedStore } from '../../../stores/completedStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { daysBetween, dayOf, formatShortDay } from '../../../utils/calendar'
import { formatDuration } from '../../../utils/format'
import { plural } from '../../../utils/plural'
import ReviewDialog from './ReviewDialog.vue'

type Props = {
	/** whose games are shown */
	user: string
	/** the games of the current user, so they can be rated */
	mine?: boolean
}

type StateFilter = GameEndState | 'all'

const { user, mine } = defineProps<Props>()

const completedStore = useCompletedStore()
const sessionStore = useSessionStore()

const sections = [
	{ state: 'completed', title: 'Пройденные', empty: 'Пройденных игр нет.' },
	{ state: 'cancelled', title: 'Отменённые', empty: 'Отменённых игр нет.' },
	{
		state: 'rerolled',
		title: 'Перекрученные',
		empty: 'Перекрученных игр нет.',
	},
] as const

const stateLabels: Record<StateFilter, string> = {
	all: 'все',
	completed: 'пройдены',
	cancelled: 'отменены',
	rerolled: 'перекручены',
}

const stateOptions = (Object.keys(stateLabels) as StateFilter[]).map(
	(value) => ({ value, label: stateLabels[value] }),
)

const query = ref('')
const state = ref<StateFilter>('all')

const reviewing = ref<{ game: GameHistoryEntry; editing: boolean }>()

const games = computed(() => {
	const entries = completedStore.lists[user] ?? []
	return completedStore.canReadReviews(user)
		? entries
		: entries.map((g) => ({ ...g, rating: null, reviewComment: null }))
})

const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return games.value.filter(
		(g) =>
			(state.value === 'all' || g.endState === state.value) &&
			(!q || g.name.toLowerCase().includes(q)),
	)
})

const summary = computed(() => {
	const total = rows.value.reduce((sum, g) => sum + g.timeSpent, 0)
	const ratings = rows.value.flatMap((g) => (g.rating ? [g.rating] : []))
	const parts = [`Всего: ${formatDuration(total)}`]

	if (ratings.length) {
		const average = ratings.reduce((sum, r) => sum + r, 0) / ratings.length
		parts.push(
			`Средняя оценка: ${average.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}`,
		)
	}

	return parts
})

const period = (g: GameHistoryEntry) => {
	const days = { start: dayOf(g.startedDate), end: dayOf(g.endedDate) }
	const length = daysBetween(days)

	return {
		dates: `${formatShortDay(days.start)} → ${formatShortDay(days.end)}`,
		length: length
			? `${length} ${plural(length, ['день', 'дня', 'дней'])}`
			: 'в тот же день',
	}
}

const menuOf = (game: GameHistoryEntry): RowMenuItems => [
	{
		label: 'Отзыв',
		icon: 'book-open',
		disabledReason: !completedStore.canReadReviews(user)
			? 'Чужие отзывы скрыты'
			: game.rating
				? undefined
				: 'Отзыва пока нет',
		select: () => (reviewing.value = { game, editing: false }),
	},
	{
		label: 'Оценить',
		icon: 'star',
		disabledReason: !mine
			? 'Оценку ставит сам игрок'
			: (sessionStore.readOnlyReason ??
				(game.rating ? 'Оценка уже поставлена' : undefined)),
		select: () => (reviewing.value = { game, editing: true }),
	},
]

const groups = computed(() =>
	sections
		.filter((section) => state.value === 'all' || section.state === state.value)
		.map((section) => ({
			...section,
			lines: rows.value
				.filter((game) => game.endState === section.state)
				.map((game) => ({
					game,
					period: period(game),
					menu: menuOf(game),
				})),
		})),
)

watch(
	() => [user, completedStore.canReadReviews(user)],
	() => completedStore.load(user),
	{ immediate: true },
)

// the dialog shows the actual game even after it is saved
const reviewedGame = computed(() =>
	games.value.find(
		(g) =>
			g.gameId === reviewing.value?.game.gameId &&
			g.startedDate === reviewing.value?.game.startedDate,
	),
)
</script>

<template>
	<ListBar v-model:query="query">
		<template #before-search>
			<slot />
			<div class="state-filter">
				<UiPicker
					:model-value="state"
					label="Состояние"
					:options="stateOptions"
					:active="state !== 'all'"
					@update:model-value="state = $event as StateFilter"
				/>
			</div>
			<div v-if="rows.length" class="summary">
				<UiBadge v-for="part in summary" :key="part">{{ part }}</UiBadge>
			</div>
		</template>
	</ListBar>

	<UiScrollTable label="Пройденные игры">
		<template #title><slot name="title" /></template>
		<div class="row row--head" role="row">
			<span role="columnheader">{{ mine ? 'Игра' : `Игра (${user})` }}</span>
			<span role="columnheader">Период</span>
			<span role="columnheader">Время</span>
			<span role="columnheader">Оценка</span>
		</div>

		<GameTableSection
			v-for="group in groups"
			:key="group.state"
			:title="group.title"
			:columns="4"
			:empty-text="
				group.lines.length
					? undefined
					: query.trim()
						? 'Ничего не нашлось.'
						: group.empty
			"
		>
			<UiRowMenu
				v-for="{ game, period: days, menu } in group.lines"
				:key="game.gameId + '/' + game.startedDate"
				class="row row--body"
				role="row"
				:items="menu"
				label="Действия с игрой"
			>
				<span class="cell" role="cell">
					<span class="name">{{ game.name }}</span>
					<span v-if="completedStore.canReadReviews(user)" class="sub">{{
						game.reviewComment ? `«${game.reviewComment}»` : 'Отзыва пока нет'
					}}</span>
				</span>
				<span class="cell" role="cell">
					<span class="period">{{ days.dates }}</span>
					<span class="sub">{{ days.length }}</span>
				</span>
				<span class="num" role="cell">{{
					formatDuration(game.timeSpent)
				}}</span>
				<span class="rating" role="cell">
					<template v-if="game.rating">
						<span
							class="pips"
							role="img"
							:aria-label="`Оценка ${game.rating} из 10`"
						>
							<i
								v-for="i in 10"
								:key="i"
								class="pips__pip"
								:class="{ 'pips__pip--on': i <= game.rating }"
							></i>
						</span>
						<span class="num">{{ game.rating }}</span>
					</template>
					<span v-else class="none">—</span>
				</span>
			</UiRowMenu>
		</GameTableSection>
	</UiScrollTable>

	<ReviewDialog
		:game="completedStore.canReadReviews(user) ? reviewedGame : undefined"
		:login="user"
		:own="mine"
		:start-editing="reviewing?.editing"
		@close="reviewing = undefined"
	/>
</template>

<style scoped>
.state-filter {
	width: min(154px, 100%);
}
.summary {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	min-height: var(--form-control-height);
}

/* the right 60px stay free for the «⋯» of the row */
.row {
	display: grid;
	grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr) 92px 156px;
	gap: 16px;
	align-items: center;
	box-sizing: border-box;
	padding: 12px 60px 12px 20px;
}

.row--body {
	min-height: 72px;
	border-top: 1px solid var(--border-subtle);
}

.row--body:hover {
	background: var(--surface-sunken);
}

.cell {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.name {
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
}

.period {
	color: var(--text-strong);
}

.sub {
	overflow: hidden;
	font: var(--type-caption);
	color: var(--text-muted);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.num {
	font: 500 14px / 1.2 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}

.rating {
	display: flex;
	align-items: center;
	gap: 10px;
}

.pips {
	display: inline-flex;
	gap: 2px;
}

.pips__pip {
	display: block;
	width: 6px;
	height: 14px;
	border-radius: 2px;
	background: var(--border-default);
}

.pips__pip--on {
	background: var(--accent);
}

.none {
	color: var(--text-muted);
}
</style>
