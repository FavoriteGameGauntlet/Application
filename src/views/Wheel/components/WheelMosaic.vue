<script setup lang="ts">
import { useResourceCard } from '../../../composables/useResourceCard'

import {
	computed,
	onBeforeUnmount,
	onMounted,
	shallowRef,
	useTemplateRef,
	watch,
} from 'vue'
import { loadWheelLaser, playWheelAudio } from '../../../services/wheelSound'
import { useWheelSoundStore } from '../../../stores/wheelSoundStore'
import { useWheelSpinTrack, type WheelDisplayProps } from '../wheelDisplay'

const { preview } = useResourceCard()

const { entries, animating, target, winner, busy, loading, emptyText } =
	defineProps<WheelDisplayProps>()
const emit = defineEmits<{ landed: [] }>()
const sound = useWheelSoundStore()

const NAMED_STAGE_SIZE = 40
const FINALISTS = 3
const SWEEP_MS = 650
const BURN_MS = 270
const SWEEP_INTERVAL_MS = SWEEP_MS + BURN_MS
const REBUILD_MS = 560
const SETTLE_MS = 700
const TILE_MOVE_MS = 500
const MIN_ANIMATION_SCALE = 0.4
const PADDING = 12
const tileSizes = [
	{ maxCount: FINALISTS, width: 280, gap: 24 },
	{ maxCount: 6, width: 204, gap: 12 },
	{ maxCount: 16, width: 150, gap: 12 },
	{ maxCount: NAMED_STAGE_SIZE, width: 102, gap: 8 },
]

const stage = useTemplateRef<HTMLElement>('stage')
const size = shallowRef({ width: 0, height: 0 })
let observer: ResizeObserver | undefined

onMounted(() => {
	void loadWheelLaser()
	const el = stage.value
	if (!el) return

	const measure = () => {
		size.value = { width: el.clientWidth, height: el.clientHeight }
	}
	measure()
	observer = new ResizeObserver(measure)
	observer.observe(el)
})

onBeforeUnmount(() => observer?.disconnect())

const scene = shallowRef<number[]>()
const spinEntries = shallowRef<string[]>()
const burns = shallowRef(new Map<number, number>())
const beam = shallowRef<{
	pass: number
	reverse: boolean
	durationMs: number
}>()
const visibleBeam = shallowRef<EventTarget | null>(null)
const animationScale = shallowRef(1)
let laserOffset = 0

const onBeamHidden = (event: AnimationEvent) => {
	if (visibleBeam.value === event.currentTarget) visibleBeam.value = null
}

const displayedEntries = computed(() => spinEntries.value ?? entries)
const pool = computed(() => displayedEntries.value.map((_, index) => index))
const placeholder = Array.from(
	{ length: NAMED_STAGE_SIZE },
	(_, index) => index,
)
const centered = computed(
	() => winner !== undefined || scene.value?.length === 1,
)

watch(
	() => visibleBeam.value !== null && sound.enabled('tick'),
	async (sweeping, _, onCleanup) => {
		if (!sweeping) return

		let cancelled = false
		onCleanup(() => {
			cancelled = true
		})

		const audio = await loadWheelLaser()
		if (cancelled || !audio) return

		const offset = laserOffset
		const source = playWheelAudio(audio, { loop: true, offset })
		if (!source) return

		const startedAt = source.context.currentTime
		onCleanup(() => {
			laserOffset =
				(offset + (source.context.currentTime - startedAt)) % audio.duration
			source.stop()
		})
	},
	{ flush: 'sync' },
)

const layout = computed(() => {
	if (loading || !size.value.width) return []

	const indices = scene.value ?? (winner === undefined ? pool.value : [winner])
	const visible = indices.length ? indices : placeholder
	const count = visible.length
	const { width, height } = size.value
	const availableWidth = Math.max(1, width - 2 * PADDING)
	const availableHeight = Math.max(1, height - 2 * PADDING)

	const columns =
		count <= 6
			? Math.min(count, Math.max(1, Math.floor(availableWidth / 145)))
			: Math.min(
					count,
					Math.ceil(
						Math.sqrt((count * availableWidth) / (availableHeight * 1.65)),
					),
				)
	const rows = Math.ceil(count / columns)
	const tileSize = tileSizes.find(({ maxCount }) => count <= maxCount)
	const gap = Math.min(
		tileSize?.gap ?? 3,
		availableWidth / columns / 4,
		availableHeight / rows / 4,
	)
	const maxWidth = centered.value ? 340 : (tileSize?.width ?? Infinity)
	const tileWidth = Math.min(
		maxWidth,
		(availableWidth - (columns - 1) * gap) / columns,
	)
	const tileHeight = Math.min(
		180,
		(availableHeight - (rows - 1) * gap) / rows,
		centered.value ? 180 : tileWidth / 1.55,
	)

	return visible.map((index, i) => {
		const row = Math.floor(i / columns)
		const column = i % columns
		const rowLength = Math.min(columns, count - row * columns)
		return {
			index,
			x: width / 2 + (column - (rowLength - 1) / 2) * (tileWidth + gap),
			y: height / 2 + (row - (rows - 1) / 2) * (tileHeight + gap),
			width: tileWidth,
			height: tileHeight,
			showName:
				count <= NAMED_STAGE_SIZE && tileWidth >= 48 && tileHeight >= 32,
		}
	})
})

type Step = { eliminate: number[] } | { arrange: number[] }

const stepDuration = (step: Step) => {
	if ('eliminate' in step) return SWEEP_INTERVAL_MS

	return step.arrange.length === 1 ? SETTLE_MS : REBUILD_MS
}

const shuffle = (indices: number[]) => {
	for (let i = indices.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		const tile = indices[i]
		indices[i] = indices[j]
		indices[j] = tile
	}
	return indices
}

const eliminationSteps = (losers: number[], individually = false) => {
	const passes = losers.length > 150 ? 3 : losers.length > 12 ? 2 : 1
	const passSize = individually ? 1 : Math.ceil(losers.length / passes)
	const steps: { eliminate: number[] }[] = []
	for (let start = 0; start < losers.length; start += passSize) {
		steps.push({ eliminate: losers.slice(start, start + passSize) })
	}
	return steps
}

const resultSteps = (candidates: number[], index: number, rebuild: boolean) => {
	// Only the visual elimination order is random. The API result stays in every scene.
	const losers = shuffle(candidates.filter((tile) => tile !== index))
	const steps: Step[] = rebuild ? [{ arrange: candidates }] : []
	let finalSweepStart = 0
	for (const remaining of [FINALISTS, 1]) {
		const remove = losers.length + 1 - remaining
		if (remove <= 0) continue

		if (remaining === 1) finalSweepStart = steps.length
		steps.push(...eliminationSteps(losers.splice(0, remove), remaining === 1), {
			arrange: [index, ...losers].sort((a, b) => a - b),
		})
	}

	return { steps, finalSweepStart }
}

const plannedDuration = (steps: Step[]) =>
	steps.reduce((total, step) => total + stepDuration(step), 0)

const sweep = (pass: number, durationMs: number, eliminate?: number[]) => {
	const reverse = pass % 2 !== 0
	if (eliminate?.length) {
		const out = new Set(eliminate)
		const nextBurns = new Map(burns.value)
		for (const tile of layout.value) {
			if (!out.has(tile.index)) continue

			const edge = reverse ? tile.x + tile.width / 2 : tile.x - tile.width / 2
			const position = edge / size.value.width
			nextBurns.set(
				tile.index,
				(reverse ? 1 - position : position) * durationMs,
			)
		}
		burns.value = nextBurns
	}
	beam.value = { pass, reverse, durationMs }
}

let timer: number | undefined

const stopAnimation = () => {
	window.clearTimeout(timer)
	timer = undefined
	visibleBeam.value = null
	scene.value = undefined
	spinEntries.value = undefined
	beam.value = undefined
	burns.value = new Map()
	animationScale.value = 1
	laserOffset = 0
}

const run = (trackDurationMs?: number) => {
	let deadline = performance.now()
	const trackEnd =
		trackDurationMs === undefined ? undefined : deadline + trackDurationMs
	const names = entries.slice()
	spinEntries.value = names
	const order = shuffle(pool.value.slice())
	const candidates = order.slice(0, NAMED_STAGE_SIZE).sort((a, b) => a - b)
	const opening = eliminationSteps(order.slice(NAMED_STAGE_SIZE))
	const rebuild = opening.length > 0
	const naturalDuration =
		plannedDuration(opening) +
		plannedDuration(resultSteps(candidates, candidates[0], rebuild).steps)
	let scale =
		trackDurationMs === undefined
			? 1
			: Math.min(1, trackDurationMs / naturalDuration)
	let pass = 0
	let steps: Step[] | undefined
	animationScale.value = scale

	const schedule = (duration: number) => {
		deadline += duration * scale
		timer = window.setTimeout(
			advance,
			Math.max(0, deadline - performance.now()),
		)
	}

	const advance = () => {
		visibleBeam.value = null
		const openingStep = opening.shift()
		if (openingStep) {
			sweep(pass++, SWEEP_MS * scale, openingStep.eliminate)
			schedule(SWEEP_INTERVAL_MS)
			return
		}

		if (!steps) {
			if (target === undefined) {
				deadline = performance.now()
				sweep(pass++, SWEEP_MS * scale)
				schedule(SWEEP_INTERVAL_MS)
				return
			}

			const resultName = entries[target]
			const survivor = candidates.find((tile) => names[tile] === resultName)
			const index = survivor ?? candidates[0]
			if (survivor === undefined) {
				// The large pool has no visible names until this first rearrangement.
				names[index] = resultName
				spinEntries.value = names.slice()
			}

			const plan = resultSteps(candidates, index, rebuild)
			steps = plan.steps
			deadline = performance.now()
			if (trackEnd !== undefined) {
				const remaining = trackEnd - deadline
				const baseDuration = plannedDuration(steps)
				const extraSweeps = Math.max(
					0,
					Math.ceil((remaining - baseDuration) / SWEEP_INTERVAL_MS),
				)
				steps.splice(
					plan.finalSweepStart,
					0,
					...Array.from({ length: extraSweeps }, () => ({ eliminate: [] })),
				)
				scale = Math.max(
					MIN_ANIMATION_SCALE,
					remaining / (baseDuration + extraSweeps * SWEEP_INTERVAL_MS),
				)
				animationScale.value = scale
			}
		}

		const step = steps.shift()
		if (!step) {
			emit('landed')
			return
		}

		if ('arrange' in step) {
			beam.value = undefined
			burns.value = new Map()
			scene.value = step.arrange
		} else {
			sweep(pass++, SWEEP_MS * scale, step.eliminate)
		}
		schedule(stepDuration(step))
	}

	advance()
}

useWheelSpinTrack(() => animating && entries.length > 1, run, stopAnimation)

watch(
	() => (entries.length === 1 ? target : undefined),
	(index) => {
		if (index !== undefined) emit('landed')
	},
	{ immediate: true },
)
</script>

<template>
	<div
		ref="stage"
		class="mosaic"
		:class="{
			'mosaic--busy': busy,
			'mosaic--finalists': layout.length <= FINALISTS,
			'mosaic--compact': layout.length > 16,
		}"
		:aria-busy="loading || animating"
		:style="{
			'--burn-duration': `${BURN_MS * animationScale}ms`,
			'--tile-move-duration': `${TILE_MOVE_MS * animationScale}ms`,
		}"
	>
		<div :aria-hidden="!entries.length || animating || winner !== undefined">
			<div
				v-for="tile in layout"
				:key="tile.index"
				class="mosaic__tile"
				v-bind="preview(cardsByName?.get(displayedEntries[tile.index]))"
				:class="{
					'mosaic__tile--empty': !entries.length,
					'mosaic__tile--dense': !tile.showName,
					'mosaic__tile--winner': centered,
					'mosaic__tile--burn': burns.has(tile.index),
				}"
				:style="{
					left: `${tile.x}px`,
					top: `${tile.y}px`,
					width: `${tile.width}px`,
					height: `${tile.height}px`,
					'--burn-delay': `${burns.get(tile.index) ?? 0}ms`,
				}"
				:title="
					!cardsByName?.has(displayedEntries[tile.index]) &&
					(!animating || tile.showName)
						? displayedEntries[tile.index]
						: undefined
				"
			>
				<span
					v-if="displayedEntries[tile.index]"
					class="mosaic__name"
					data-card-label
					:class="{ 'mosaic__name--hidden': !tile.showName }"
				>
					{{ displayedEntries[tile.index] }}
				</span>
			</div>
		</div>
		<span
			v-if="beam"
			:key="beam.pass"
			class="mosaic__beam"
			:class="{ 'mosaic__beam--reverse': beam.reverse }"
			:style="{ '--sweep-duration': `${beam.durationMs}ms` }"
			aria-hidden="true"
			@animationstart="visibleBeam = $event.currentTarget"
			@animationend="onBeamHidden"
			@animationcancel="onBeamHidden"
		></span>
		<div v-if="!entries.length && !loading" class="mosaic__empty">
			{{ emptyText }}
		</div>
	</div>
</template>

<style scoped>
.mosaic {
	position: relative;
	height: 340px;
	overflow: hidden;
	background: var(--surface-sunken);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}

.mosaic__tile {
	position: absolute;
	box-sizing: border-box;
	display: grid;
	grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	place-items: center;
	overflow: hidden;
	padding: var(--space-1);
	background: var(--surface-card);
	border: 1px solid var(--border-default);
	border-radius: var(--radius-md);
	transform: translate(-50%, -50%);
	transition:
		left var(--tile-move-duration) var(--ease-out),
		top var(--tile-move-duration) var(--ease-out),
		width var(--tile-move-duration) var(--ease-out),
		height var(--tile-move-duration) var(--ease-out);
}

.mosaic--busy .mosaic__tile:not(.mosaic__tile--winner) {
	opacity: 0.55;
}

.mosaic__tile--dense {
	padding: 0;
	border-radius: var(--radius-xs);
}

/* Dense tiles hide the name but still offer the same preview. */
.mosaic__tile--dense[data-card-source]::after {
	content: '';
	position: absolute;
	inset: auto 20% 12%;
	border-bottom: 2px var(--card-line) var(--card-color);
}

.mosaic__tile--empty {
	background: transparent;
	border-style: dashed;
}

.mosaic__tile--winner {
	border: 2px solid var(--accent);
	box-shadow: var(--shadow-3);
}

.mosaic__name {
	display: -webkit-box;
	width: 100%;
	max-height: 100%;
	overflow: hidden;
	overflow-wrap: anywhere;
	font: 700 var(--fs-16) / var(--lh-snug) var(--font-display);
	text-align: center;
	color: var(--text-strong);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 3;
}

.mosaic--finalists .mosaic__name {
	font-size: var(--fs-20);
}

.mosaic--compact .mosaic__name {
	font-size: var(--fs-12);
	-webkit-line-clamp: 2;
}

.mosaic__tile--winner .mosaic__name {
	font: var(--type-h3);
	-webkit-line-clamp: 5;
}

.mosaic__name--hidden {
	position: absolute;
	width: 1px;
	height: 1px;
	clip-path: inset(50%);
}

.mosaic__beam {
	position: absolute;
	inset-block: 0;
	z-index: 1;
	width: clamp(24px, 12%, 120px);
	pointer-events: none;
	background: linear-gradient(to right, transparent, var(--accent-soft));
	border-right: 2px solid var(--accent);
	transform: translateX(-100%);
	animation: mosaic-sweep var(--sweep-duration) linear both;
}

.mosaic__beam--reverse {
	background: linear-gradient(to left, transparent, var(--accent-soft));
	border-right: 0;
	border-left: 2px solid var(--accent);
	transform: none;
	animation-direction: reverse;
}

.mosaic__tile--burn {
	animation: mosaic-burn var(--burn-duration) ease-out var(--burn-delay)
		forwards;
}

.mosaic__empty {
	position: absolute;
	inset: 50% auto auto 50%;
	max-width: calc(100% - var(--space-6));
	padding: var(--space-2) var(--space-6);
	font: var(--type-h4);
	text-align: center;
	text-transform: uppercase;
	color: var(--text-on-contrast);
	background: var(--surface-contrast);
	border-radius: var(--radius-sm);
	transform: translate(-50%, -50%);
}

@keyframes mosaic-sweep {
	from {
		left: 0;
		opacity: 0;
	}
	12%,
	88% {
		opacity: 1;
	}
	to {
		left: 100%;
		opacity: 0;
	}
}

@keyframes mosaic-burn {
	25% {
		border-color: var(--accent);
	}
	to {
		opacity: 0.12;
		transform: translate(-50%, -50%) scale(0.8);
	}
}

@keyframes mosaic-fade {
	to {
		opacity: 0.12;
	}
}

@media (prefers-reduced-motion: reduce) {
	.mosaic__tile {
		transition: none;
	}

	.mosaic__tile--burn {
		animation-name: mosaic-fade;
	}

	.mosaic__beam {
		display: none;
	}
}
</style>
