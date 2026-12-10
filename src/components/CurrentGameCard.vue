<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { useWishlistStore } from '../stores/wishlistStore'
import { useToastStore } from '../stores/toastStore'
import { useClickOutside } from '../composables/useClickOutside'
import { RouteName } from '../router/routeNames'
import { enableWheelSound } from '../services/wheelSound'
import { useCurrentGameStore } from '../stores/currentGameStore'
import { useRewardsStore } from '../stores/rewardsStore'
import { useSessionStore } from '../stores/sessionStore'
import { useTimerSoundStore } from '../stores/timerSoundStore'
import { useTimerStore } from '../stores/timerStore'
import { useWheelStore } from '../stores/wheelStore'
import { formatHours } from '../utils/format'
import { rewardChange } from '../utils/formatResource'
import RewardPopover from './RewardPopover.vue'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiIcon from './ui/UiIcon.vue'
import { currentGameInterface as location } from '../interface/application'

type Props = {
	/** the timer block is shown on the home screen only */
	withTimer?: boolean
}

defineProps<Props>()

const router = useRouter()
const currentGameStore = useCurrentGameStore()
const rewardsStore = useRewardsStore()
const timerStore = useTimerStore()
const sessionStore = useSessionStore()
const timerSoundStore = useTimerSoundStore()
const wheelStore = useWheelStore()

const card = useTemplateRef('card')

const gameInfoOpen = ref(false)
const timerInfoOpen = ref(false)
const menuOpen = ref(false)

const wishlistReady = ref(false)
const toggleMenu = async () => {
	menuOpen.value = !menuOpen.value
	if (!menuOpen.value) return
	wishlistReady.value = false
	try {
		await useWishlistStore().loadMine()
		wishlistReady.value = true
	} catch (e) {
		useToastStore().error(e)
	}
}
const rerollReason = computed(() =>
	wishlistReady.value
		? currentGameStore.rerollReason
		: 'Нужен список желаемого',
)
useClickOutside(card, () => {
	menuOpen.value = false
})

const game = computed(() => currentGameStore.current?.game)

const ring = computed(
	() => `${((113.1 * timerStore.elapsed) / timerStore.goal).toFixed(1)} 113.1`,
)

const goToWheelGames = () => {
	wheelStore.setTab('games')
	router.push({ name: RouteName.Wheel })
}

const onComplete = () => {
	menuOpen.value = false
	currentGameStore.complete()
}

const onReroll = () => {
	menuOpen.value = false
	enableWheelSound()
	currentGameStore.reroll()
}

const onCancel = () => {
	menuOpen.value = false
	currentGameStore.cancel()
}
</script>

<template>
	<div ref="card" class="current-game">
		<span class="current-game__accent"></span>

		<div class="current-game__row">
			<div class="current-game__info">
				<span class="current-game__label-row">
					<span class="label">{{ location.label }}</span>

					<button
						class="info-button"
						:aria-label="location.children.reward.label"
						:aria-expanded="gameInfoOpen"
						@mouseenter="gameInfoOpen = true"
						@mouseleave="gameInfoOpen = false"
						@focus="gameInfoOpen = true"
						@blur="gameInfoOpen = false"
					>
						<UiIcon name="info" :size="16" />
					</button>

					<UiBadge v-if="game">
						Сыграно:
						{{ formatHours(currentGameStore.playedSeconds) }}
					</UiBadge>

					<RewardPopover
						v-if="gameInfoOpen"
						class="popover popover--game"
						:title="location.children.reward.label"
						:changes="rewardsStore.gameCompletion.map(rewardChange)"
					/>
				</span>

				<span
					class="current-game__name"
					:class="{ 'current-game__name--empty': !game }"
				>
					{{ game?.name ?? 'Нет текущей игры' }}
				</span>
			</div>

			<div v-if="game" class="split">
				<UiButton
					class="split__main"
					variant="outline"
					icon="check"
					:disabled="!!currentGameStore.finishReason"
					:title="currentGameStore.finishReason"
					@click="onComplete"
				>
					Завершить
				</UiButton>
				<UiButton
					class="split__toggle"
					:class="{ 'split__toggle--open': menuOpen }"
					variant="outline"
					:icon="menuOpen ? 'chevron-up' : 'chevron-down'"
					aria-label="Другие действия"
					:aria-expanded="menuOpen"
					:disabled="sessionStore.isReadOnly || currentGameStore.rerolling"
					@click="toggleMenu"
				/>

				<div v-if="menuOpen && !sessionStore.isReadOnly" class="menu">
					<button
						type="button"
						class="menu__item"
						:disabled="!!rerollReason || currentGameStore.rerolling"
						:title="rerollReason"
						@click="onReroll"
					>
						<div class="menu__title">Перекрутить</div>
						<div class="menu__hint">
							{{ rerollReason ?? 'новая случайная игра' }}
						</div>
					</button>
					<button
						type="button"
						class="menu__item"
						:disabled="!currentGameStore.canCancel"
						@click="onCancel"
					>
						<div class="menu__title">Отменить игру</div>
						<div class="menu__hint">без новой игры</div>
					</button>
				</div>
			</div>

			<UiButton
				v-else
				class="current-game__wheel"
				variant="outline"
				icon="refresh-cw"
				:disabled="sessionStore.isReadOnly"
				@click="goToWheelGames"
			>
				Прокрутить
			</UiButton>
		</div>

		<div v-if="withTimer && timerSoundStore.ringing" class="timer">
			<span class="timer__bell">
				<UiIcon name="volume-2" :size="22" />
			</span>

			<!-- the same rows as the clock, so the card keeps its height -->
			<div class="timer__info">
				<span class="current-game__label-row">
					<span class="label">{{ location.children.timer.label }}</span>
				</span>
				<span class="timer__time">
					<span class="timer__done">Время вышло</span>
				</span>
			</div>

			<div class="timer__spacer"></div>

			<UiButton
				class="timer__toggle"
				icon="square"
				@click="timerSoundStore.stop()"
			>
				Стоп
			</UiButton>
		</div>

		<div v-else-if="withTimer" class="timer">
			<svg
				class="timer__ring"
				width="44"
				height="44"
				viewBox="0 0 44 44"
				aria-hidden="true"
			>
				<circle
					cx="22"
					cy="22"
					r="18"
					fill="none"
					stroke="var(--surface-sunken)"
					stroke-width="6"
				/>
				<circle
					v-if="timerStore.clock"
					cx="22"
					cy="22"
					r="18"
					fill="none"
					stroke="var(--accent)"
					stroke-width="6"
					stroke-linecap="round"
					:stroke-dasharray="ring"
				/>
			</svg>

			<div class="timer__info">
				<span class="current-game__label-row">
					<span class="label">{{ location.children.timer.label }}</span>
					<button
						class="info-button"
						:aria-label="location.children.timer.children.reward.label"
						:aria-expanded="timerInfoOpen"
						@mouseenter="timerInfoOpen = true"
						@mouseleave="timerInfoOpen = false"
						@focus="timerInfoOpen = true"
						@blur="timerInfoOpen = false"
					>
						<UiIcon name="info" :size="16" />
					</button>
				</span>
				<span class="timer__time">
					<template v-if="timerStore.clock">
						<span class="timer__elapsed">{{ timerStore.clock.remaining }}</span>
						<span class="timer__goal">/ {{ timerStore.clock.goal }}</span>
					</template>
					<template v-else>
						<span
							class="timer__bar timer__bar--elapsed"
							aria-hidden="true"
						></span>
						<span class="timer__goal" aria-hidden="true">
							/ <span class="timer__bar timer__bar--goal"></span>
						</span>
					</template>
				</span>
			</div>

			<RewardPopover
				v-if="timerInfoOpen"
				class="popover popover--timer"
				:title="location.children.timer.children.reward.label"
				:changes="rewardsStore.timerEnd.map(rewardChange)"
			/>

			<div class="timer__spacer"></div>

			<UiButton
				class="timer__toggle"
				:icon="timerStore.isRunning ? 'pause' : 'play'"
				:disabled="!!timerStore.toggleReason"
				:title="timerStore.toggleReason"
				@click="timerStore.toggle()"
			>
				{{ timerStore.isRunning ? 'Пауза' : 'Старт' }}
			</UiButton>
		</div>
	</div>
</template>

<style scoped>
.current-game {
	/* the main buttons above and below, with a game and without one, are of the same width */
	--action-width: 200px;

	position: relative;
	z-index: 3;
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 14px 16px 14px 20px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.current-game__accent {
	position: absolute;
	top: 0;
	left: 20px;
	width: 40px;
	height: 4px;
	background: var(--accent);
	border-radius: 0 0 2px 2px;
}

.current-game__row {
	display: flex;
	align-items: center;
	gap: 16px;
}

.current-game__info {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}

.current-game__label-row {
	position: relative;
	display: flex;
	align-items: center;
	gap: 6px;
	height: 16px;
}

.label {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.current-game__name {
	overflow: hidden;
	font: var(--type-h3);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--text-strong);
}

.current-game__name--empty {
	color: var(--text-muted);
}

.info-button {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 24px;
	height: 24px;
	margin: -4px 0;
	color: var(--text-muted);
	border-radius: var(--radius-xs);
	cursor: pointer;
}

.info-button:hover {
	color: var(--text-strong);
	background: var(--surface-sunken);
}

/* the pointer passes through, so the panel never takes the hover from the button */
.popover {
	position: absolute;
	pointer-events: none;
}

.popover--game {
	top: 28px;
	left: 0;
}

.popover--timer {
	top: 74px;
	left: 56px;
}

.split {
	position: relative;
	display: flex;
	flex: none;
	width: var(--action-width);
}

.current-game .current-game__wheel {
	flex: none;
	width: var(--action-width);
}

.split .split__main {
	flex: 1;
	border-top-right-radius: 0;
	border-bottom-right-radius: 0;
}

.split .split__toggle {
	gap: 0;
	padding: 0 10px;
	margin-left: -2px;
	border-top-left-radius: 0;
	border-bottom-left-radius: 0;
}

.split .split__toggle--open {
	background: var(--surface-sunken);
}

.menu {
	position: absolute;
	top: 48px;
	right: 0;
	z-index: 4;
	display: flex;
	flex-direction: column;
	gap: 2px;
	width: 248px;
	padding: 4px;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
	box-shadow: var(--shadow-3);
}

.menu__item {
	padding: 10px 12px;
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.menu__item {
	text-align: left;
}
.menu__item:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
.menu__item:hover:enabled {
	background: var(--surface-sunken);
}

.menu__title {
	font: 600 14px / 1.45 var(--font-body);
	color: var(--text-strong);
}

.menu__hint {
	font: var(--type-caption);
	color: var(--text-muted);
}

.timer {
	position: relative;
	display: flex;
	align-items: center;
	gap: 12px;
	padding-top: 14px;
	border-top: 1px solid var(--border-subtle);
}

.timer__bell {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 44px;
	height: 44px;
	color: var(--accent);
	background: var(--surface-sunken);
	border-radius: 50%;
}

.timer__done {
	font: 800 24px / 1 var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.timer__ring {
	flex: none;
	transform: rotate(-90deg);
}

.timer__info {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.timer__time {
	/* a fixed line, so the clock and «Время вышло» keep the card at one height */
	height: 28px;
	display: flex;
	align-items: baseline;
	gap: 8px;
}

.timer__elapsed {
	font: 800 24px / 1 var(--font-display);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}

.timer__goal {
	font: var(--type-mono);
	color: var(--text-muted);
}

/* stand in for the clock while there is no timer */
.timer__bar {
	background: var(--surface-sunken);
	border-radius: var(--radius-xs);
}

.timer__bar--elapsed {
	width: 112px;
	height: 24px;
}

.timer__bar--goal {
	display: inline-block;
	vertical-align: middle;
	width: 56px;
	height: 14px;
}

.timer__spacer {
	flex: 1;
}

.timer .timer__toggle {
	flex: none;
	width: var(--action-width);
}
</style>
