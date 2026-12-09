<script setup lang="ts">
import { computed } from 'vue'
import type { Season } from '../../../api-facade/contracts'
import UiButton from '../../../components/ui/UiButton.vue'
import { partyInterface } from '../../../interface/application'
import { RouteName } from '../../../router/routeNames'
import { formatClock } from '../../../utils/format'

const { season, seconds } = defineProps<{ season: Season; seconds: number }>()
const title = partyInterface.children.startBanner.label
const startDate = computed(() =>
	new Intl.DateTimeFormat('ru', {
		dateStyle: 'medium',
		timeStyle: 'short',
	}).format(new Date(season.startsAt)),
)
const days = computed(() => Math.floor(seconds / 86400))
const time = computed(() => formatClock(seconds % 86400))
</script>

<template>
	<section class="start-banner" :aria-label="title">
		<div class="start-banner__details">
			<h2>{{ season.access.canRead ? title : season.name }}</h2>
			<time :datetime="season.startsAt">{{ startDate }}</time>
			<span v-if="!season.access.canRead">Партия ещё не началась</span>
			<span v-else-if="!season.access.canWrite"
				>До старта можно только смотреть</span
			>
		</div>

		<div v-if="seconds > 0" class="start-banner__clock" role="timer">
			<span v-if="days">{{ days }} д.</span>
			<span>{{ time }}</span>
		</div>
		<span v-else role="status">Проверяем доступ…</span>

		<div v-if="!season.access.canRead" class="start-banner__actions">
			<RouterLink
				:to="{ name: RouteName.Parties }"
				custom
				v-slot="{ navigate }"
			>
				<UiButton variant="secondary" type="button" @click="navigate"
					>К списку партий</UiButton
				>
			</RouterLink>
			<RouterLink :to="{ name: RouteName.Users }" custom v-slot="{ navigate }">
				<UiButton variant="outline" type="button" @click="navigate"
					>Участники</UiButton
				>
			</RouterLink>
		</div>
	</section>
</template>

<style scoped>
.start-banner {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	align-items: center;
	gap: 16px 24px;
	padding: 18px 24px;
	color: var(--text-strong);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-sm);
}
.start-banner__details {
	display: grid;
	gap: 4px;
	min-width: 0;
	overflow-wrap: anywhere;
}
.start-banner h2 {
	margin: 0;
	font: var(--type-h4);
}
.start-banner__clock {
	display: flex;
	gap: 8px;
	font: var(--type-h4);
	font-variant-numeric: tabular-nums;
}
.start-banner__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	width: 100%;
}
</style>
