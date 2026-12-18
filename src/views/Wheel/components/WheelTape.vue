<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'

import { computed, ref, watch } from 'vue'
import { playWheelTick } from '../../../services/wheelSound'
import { useWheelSoundStore } from '../../../stores/wheelSoundStore'
import { useWheelSpinTrack, type WheelDisplayProps } from '../wheelDisplay'

const { preview } = useResourceCard()

type Phase = 'idle' | 'spin' | 'hold' | 'settle' | 'result'

const {
	entries,
	animating,
	target,
	winner,
	busy = false,
	loading = false,
	emptyText,
} = defineProps<WheelDisplayProps>()

const emit = defineEmits<{ landed: [] }>()
const sound = useWheelSoundStore()

const CARD_WIDTH = 216
const CARD_GAP = 16
const CENTER_SCALE = 1.1
const PITCH = CARD_WIDTH + CARD_GAP
const BASE_SPIN_MS = 6200
const BRAKE_START_MS = 2400
const MIN_BRAKE_MS = 1400
const EXTRA_BRAKE_CARDS = 4
const HOLD_MS = 700
const SETTLE_MS = 750
/**
 * The default distance keeps the opening speed independent of group size.
 * Moving more than half a pitch per frame can make the tape look reversed.
 */
const REEL_CARDS = 20 + EXTRA_BRAKE_CARDS
/** the cards at each end of the reel that are the pool in its own order, so the tape starts and lands without a jump */
const REEL_EDGE = 5
/** the slots of the cards around the centre; the tape is at most about 1140px wide, so a card is out of it from 3 pitches on */
const OFFSETS = [-3, -2, -1, 0, 1, 2, 3, 4]
/** a card farther from the centre than this, in pitches, is outside the tape and is not drawn */
const VISIBLE_CARDS = 3
const STREAK_WIDTHS = [180, 260, 140, 300, 200, 160]
const STREAK_TOPS = [52, 92, 138, 170, 214, 248]

const mod = (a: number, n: number) => ((a % n) + n) % n

const pos = ref(winner ?? 0)
const speed = ref(0)
const phase = ref<Phase>(winner === undefined ? 'idle' : 'result')

let frame = 0

type Landing = { land: number; index: number; entries: string[] }

type Reel = {
	first: number
	entries: string[]
	filler: string[]
	previous: number
	landing?: Landing
}

let reel: Reel | undefined

const textAt = (position: number) => {
	if (!reel) return entries.length ? entries[mod(position, entries.length)] : ''

	const { first, entries: pool, filler, landing } = reel
	if (position <= first + REEL_EDGE) return pool[mod(position, pool.length)]

	if (landing && position >= landing.land - REEL_EDGE) {
		return landing.entries[
			mod(landing.index + position - landing.land, landing.entries.length)
		]
	}

	const index = position - first - REEL_EDGE - 1
	while (filler.length <= index) {
		if (pool.length > 1) {
			reel.previous =
				(reel.previous + 1 + Math.floor(Math.random() * (pool.length - 1))) %
				pool.length
		}
		filler.push(pool[reel.previous])
	}

	return filler[index]
}

const advance = (position: number) => {
	const crossedGap = Math.floor(position + 0.5) > Math.floor(pos.value + 0.5)
	pos.value = position

	if (crossedGap && sound.enabled('tick')) playWheelTick()
}

const run = (trackDurationMs?: number) => {
	const start = pos.value
	const first = Math.floor(start)
	const stopDistance =
		Math.random() < 0.75 ? 0.34 + Math.random() * 0.08 : Math.random() * 0.34
	const stopOffset = Math.random() < 0.5 ? -stopDistance : stopDistance
	const baseStop = first + REEL_CARDS + stopOffset - EXTRA_BRAKE_CARDS
	const baseDistance = baseStop - start
	const baseSpeed = (4 * baseDistance) / (BASE_SPIN_MS / 1000)
	const remainingAtBrake = 1 - BRAKE_START_MS / BASE_SPIN_MS
	const openingEnd = baseStop - baseDistance * remainingAtBrake ** 4
	const brakeSpeed = baseSpeed * remainingAtBrake ** 3
	const defaultBrakeMs =
		((3 * (baseStop + EXTRA_BRAKE_CARDS - openingEnd)) / brakeSpeed) * 1000
	const desiredStopMs = trackDurationMs ?? BRAKE_START_MS + defaultBrakeMs
	const t0 = performance.now()

	const movingReel: Reel = {
		first,
		entries: entries.slice(),
		filler: [],
		previous: mod(first + REEL_EDGE, entries.length),
	}
	reel = movingReel
	phase.value = 'spin'

	const movingPosition = (elapsed: number) => {
		if (elapsed >= BRAKE_START_MS)
			return openingEnd + (brakeSpeed * (elapsed - BRAKE_START_MS)) / 1000

		const remaining = 1 - elapsed / BASE_SPIN_MS
		return baseStop - baseDistance * remaining ** 4
	}

	const planLanding = (index: number, elapsed: number) => {
		const readyMs = Math.max(elapsed, BRAKE_START_MS)
		const readyPosition = movingPosition(readyMs)
		const brakeMs = Math.min(
			defaultBrakeMs,
			Math.max(MIN_BRAKE_MS, desiredStopMs - readyMs),
		)
		const distance = (brakeSpeed * brakeMs) / 3000

		// Put the result and its neighbours beyond the cards already visible.
		const minLand =
			Math.floor(movingPosition(elapsed)) + VISIBLE_CARDS + REEL_EDGE + 1
		const msToMinLand =
			((minLand + stopOffset - readyPosition - distance) * 1000) / brakeSpeed
		const cruiseMs = Math.max(0, desiredStopMs - readyMs - brakeMs, msToMinLand)
		const brakeStart = readyPosition + (brakeSpeed * cruiseMs) / 1000
		const land = Math.round(brakeStart + distance - stopOffset)
		const stop = land + stopOffset
		const brakeDistance = stop - brakeStart
		const brakePower = (brakeSpeed * brakeMs) / (1000 * brakeDistance)
		const brakeAtMs = readyMs + cruiseMs
		const stopMs = brakeAtMs + brakeMs

		movingReel.landing = { land, index, entries }
		return {
			land,
			index,
			stop,
			brakeMs,
			brakeStart,
			brakeDistance,
			brakePower,
			brakeAtMs,
			stopMs,
		}
	}

	let landing: ReturnType<typeof planLanding> | undefined

	const step = (now: number) => {
		const elapsed = now - t0
		if (!landing && target !== undefined) landing = planLanding(target, elapsed)

		if (!landing || elapsed < landing.brakeAtMs) {
			advance(movingPosition(elapsed))
			const remaining = 1 - Math.min(elapsed, BRAKE_START_MS) / BASE_SPIN_MS
			speed.value = baseSpeed * remaining ** 3
		} else if (elapsed < landing.stopMs) {
			const remaining = (landing.stopMs - elapsed) / landing.brakeMs
			advance(
				landing.stop - landing.brakeDistance * remaining ** landing.brakePower,
			)
			speed.value = brakeSpeed * remaining ** (landing.brakePower - 1)
		} else if (elapsed < landing.stopMs + HOLD_MS) {
			pos.value = landing.stop
			speed.value = 0
			phase.value = 'hold'
		} else if (elapsed < landing.stopMs + HOLD_MS + SETTLE_MS) {
			const q = (elapsed - landing.stopMs - HOLD_MS) / SETTLE_MS
			const c1 = 1.70158
			const e = 1 + (c1 + 1) * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2)
			pos.value = landing.stop + (landing.land - landing.stop) * e
			phase.value = 'settle'
		} else {
			reel = undefined
			pos.value = landing.index
			phase.value = 'result'
			frame = 0
			emit('landed')
			return
		}

		frame = requestAnimationFrame(step)
	}

	frame = requestAnimationFrame(step)
}

useWheelSpinTrack(
	() => animating && entries.length > 0,
	run,
	() => {
		cancelAnimationFrame(frame)
		frame = 0
		reel = undefined
		speed.value = 0
		pos.value = winner ?? 0
		phase.value = winner === undefined ? 'idle' : 'result'
	},
)

watch(
	() => winner,
	(w) => {
		if (frame) return

		if (w === undefined) {
			phase.value = 'idle'
		} else {
			pos.value = w
			phase.value = 'result'
		}
	},
)

watch(
	() => entries,
	() => {
		if (!frame && winner === undefined) pos.value = 0
	},
)

const empty = computed(() => !entries.length)
const result = computed(() => phase.value === 'result' && !empty.value)

const cards = computed(() => {
	const base = Math.floor(pos.value)
	const fraction = pos.value - base
	// a few steps and not a radius per frame: a card with the same blur is drawn once and then only moved
	const blur = speed.value > 6 ? 3 : speed.value > 2 ? 1 : 0
	let left = 0

	const layout = OFFSETS.map((offset) => {
		const d = offset - fraction
		const isWin = result.value && Math.abs(d) < 0.5
		const scale = 1 + (CENTER_SCALE - 1) * Math.max(0, 1 - Math.abs(d))
		const width = CARD_WIDTH * scale
		const center = left + width / 2

		left += width + CARD_GAP

		return { offset, d, isWin, scale, center }
	})

	// Anchor the tape between the two cards on either side of the current position.
	const currentIndex = -OFFSETS[0]
	const currentCenter = layout[currentIndex].center
	const nextCenter = layout[currentIndex + 1].center
	const tapeCenter = currentCenter + fraction * (nextCenter - currentCenter)

	return layout.map(({ offset, d, isWin, scale, center }) => {
		const x = center - tapeCenter
		const dimmed = result.value && !isWin ? 0.22 : 1

		return {
			key: offset,
			text: textAt(base + offset),
			win: isWin,
			style: {
				// the place is a transform, not `left`: the tape moves without a layout every frame
				transform: `translateX(${x}px) scale(${scale})`,
				opacity: dimmed * (busy ? 0.5 : 1),
				filter: blur ? `blur(${blur}px)` : 'none',
				...(Math.abs(d) > VISIBLE_CARDS && { display: 'none' }),
			},
		}
	})
})

const streaks = computed(() => {
	const strength = Math.min(1, speed.value / 18)

	if (strength <= 0.05) return []

	return STREAK_WIDTHS.map((w, i) => ({
		key: i,
		style: {
			top: `${STREAK_TOPS[i]}px`,
			left: `${1300 - ((pos.value * PITCH * (0.55 + 0.12 * i) + i * 230) % 1700)}px`,
			width: `${w}px`,
			opacity: (i % 2 ? 0.55 : 0.3) * strength,
		},
	}))
})
</script>

<template>
	<div
		class="tape"
		:aria-busy="loading || animating"
		:style="{
			'--card-width': `${CARD_WIDTH}px`,
			'--center-scale': CENTER_SCALE,
		}"
		:class="{
			'tape--active': phase !== 'idle',
			'tape--busy': busy,
		}"
	>
		<div v-if="!loading" class="stage">
			<div
				v-for="card in cards"
				:key="card.key"
				class="card"
				v-bind="preview(cardsByName?.get(card.text))"
				:class="{ 'card--win': card.win, 'card--ghost': empty }"
				:style="card.style"
			>
				<span class="card__hex"></span>
				<span class="card__text" data-card-label>{{ card.text }}</span>
			</div>

			<span
				v-for="streak in streaks"
				:key="streak.key"
				class="streak"
				:style="streak.style"
			></span>
		</div>

		<span v-if="loading" class="frame"></span>
		<span class="mark mark--top"></span>
		<span class="mark mark--bottom"></span>

		<div v-if="empty && !loading" class="empty">{{ emptyText }}</div>
	</div>
</template>

<style scoped>
.tape {
	--pointer-gap: 186px;
	--frame-color: var(--border-default);

	position: relative;
	height: 296px;
	overflow: hidden;
	background: var(--surface-sunken);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}

.tape--active {
	--frame-color: var(--accent);
}

/* the edge fade lives here and not on the tape, so the tape keeps its background and border; the width of the window doesn't matter */
.stage {
	position: absolute;
	inset: 0;
	-webkit-mask-image: linear-gradient(
		to right,
		transparent,
		#000 18%,
		#000 82%,
		transparent
	);
	mask-image: linear-gradient(
		to right,
		transparent,
		#000 18%,
		#000 82%,
		transparent
	);
}

.card,
.frame {
	position: absolute;
	top: 74px;
	left: calc(50% - var(--card-width) / 2);
	box-sizing: border-box;
	width: var(--card-width);
	height: 148px;
}

.card {
	will-change: transform;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	padding: 16px;
	background: var(--surface-card);
	border: 1.5px solid var(--border-default);
	border-radius: var(--radius-lg);
}

.card--win {
	border: 2px solid var(--accent);
}

.card--ghost {
	background: transparent;
	border-style: dashed;
}

.card__hex {
	width: 12px;
	height: 13px;
	background: var(--border-default);
	clip-path: var(--hex-clip);
}

.card__text {
	display: -webkit-box;
	overflow: hidden;
	font: 700 var(--fs-18) / var(--lh-snug) var(--font-display);
	color: var(--text-strong);
	-webkit-line-clamp: 3;
	-webkit-box-orient: vertical;
}

.streak {
	position: absolute;
	height: 2px;
	background: var(--text-subtle);
	border-radius: 1px;
}

.frame {
	transform: scale(var(--center-scale));
	pointer-events: none;
	border: 3px solid var(--frame-color);
	border-radius: var(--radius-xl);
}

.mark {
	position: absolute;
	left: calc(50% - 9px);
	width: 18px;
	height: 10px;
	background: var(--frame-color);
}

.mark--top {
	top: calc((296px - var(--pointer-gap)) / 2 - 10px);
	clip-path: polygon(0 0, 100% 0, 50% 100%);
}

.mark--bottom {
	top: calc((296px + var(--pointer-gap)) / 2);
	clip-path: polygon(50% 0, 100% 100%, 0 100%);
}

.tape--busy .frame,
.tape--busy .mark {
	opacity: 0.5;
}

.empty {
	position: absolute;
	top: 126px;
	left: 50%;
	display: flex;
	align-items: center;
	height: 44px;
	padding: 0 24px;
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	white-space: nowrap;
	color: var(--text-on-contrast);
	background: var(--surface-contrast);
	border-radius: var(--radius-sm);
	transform: translateX(-50%);
}
</style>
