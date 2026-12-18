<script setup lang="ts">
import { computed } from 'vue'
import type { Season } from '../../../api-facade/contracts'
import UiBadge from '../../../components/ui/UiBadge.vue'
import { partyInterface } from '../../../interface/application'
import { dayOf, formatDay, shortDate, timeOf } from '../../../utils/calendar'
import PartyCountdown from './PartyCountdown.vue'
import PartyWaitingRoster from './PartyWaitingRoster.vue'

const { season, seconds } = defineProps<{ season: Season; seconds: number }>()
const title = partyInterface.children.startBanner.label
const startDate = computed(() => formatDay(dayOf(season.startsAt)))
const boundary = computed(() =>
	season.access.paused ? season.endsAt : season.startsAt,
)
const startTime = computed(() => timeOf(season.startsAt))
</script>

<template>
	<main
		v-if="!season.access.canRead"
		class="waiting"
		aria-labelledby="waiting-title"
	>
		<div class="waiting__content">
			<h1 id="waiting-title">{{ season.name }}</h1>
			<p class="waiting__label">До старта</p>
			<PartyCountdown class="waiting__clock" :seconds />
			<time class="waiting__date" :datetime="season.startsAt"
				>{{ startDate }} в {{ startTime }}</time
			>
			<PartyWaitingRoster />
		</div>
	</main>
	<section v-else class="preview-strip" :aria-label="title">
		<div class="preview-strip__label">
			<UiBadge tone="navy">Только просмотр</UiBadge>
			<span v-if="boundary"
				>{{ season.access.paused ? 'Дата окончания' : 'Дата начала' }}:
				<time :datetime="boundary"
					>{{ shortDate(dayOf(boundary)) }} в {{ timeOf(boundary) }}</time
				></span
			>
		</div>
		<div class="preview-strip__time">
			<span>{{
				season.access.paused ? 'Партия окончена' : 'начнется через'
			}}</span>
			<PartyCountdown
				v-if="!season.access.paused"
				class="preview-strip__clock"
				:seconds
				compact
			/>
		</div>
	</section>
</template>

<style scoped>
.waiting {
	display: flex;
	flex: 1;
	min-height: 0;
	overflow: hidden;
	justify-content: center;
	padding: clamp(12px, calc(36vh - 180px), 156px) 24px 16px;
}

.waiting__content {
	display: flex;
	flex-direction: column;
	align-items: center;
	width: min(100%, 440px);
	text-align: center;
}

.waiting__content > :not(:last-child) {
	flex-shrink: 0;
}

.waiting h1 {
	margin: 0 0 24px;
	font: var(--type-h1);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.waiting__label {
	margin: 0 0 10px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.waiting__clock {
	font: 700 clamp(38px, min(10vw, 12vh), var(--fs-72)) / var(--lh-tight)
		var(--font-mono);
	color: var(--accent);
	font-variant-numeric: tabular-nums;
}

.waiting__date {
	margin: 16px 0 32px;
	font: var(--type-body);
	color: var(--text-muted);
}

.preview-strip {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	gap: 24px;
	padding: 14px 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}

.preview-strip__label {
	display: flex;
	align-items: center;
	gap: 12px;
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.preview-strip__time {
	display: flex;
	align-items: baseline;
	gap: 12px;
	font: var(--type-label);
	color: var(--text-muted);
}

.preview-strip__clock {
	font: 600 var(--fs-18) / var(--lh-snug) var(--font-display);
	color: var(--text-strong);
	font-variant-numeric: tabular-nums;
}
</style>
