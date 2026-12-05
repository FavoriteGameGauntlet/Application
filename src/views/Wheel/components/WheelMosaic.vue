<script setup lang="ts">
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

const { entries, target, winner, busy, loading, emptyText, waitingForResult } =
	defineProps<WheelDisplayProps & { waitingForResult?: boolean }>()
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
const burns = shallowRef(new Map<number, number>())
const beam = shallowRef<{ key: string; reverse: boolean }>()
const visibleBeam = shallowRef<EventTarget | null>(null)
const animationScale = shallowRef(1)
let laserOffset = 0

const onBeamHidden = (event: AnimationEvent) => {
	if (visibleBeam.value === event.currentTarget) visibleBeam.value = null
}

const pool = computed(() => entries.map((_, index) => index))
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

const spinPlan = (index: number, trackDurationMs?: number) => {
	// Only the visual elimination order is random. The API result stays in every scene.
	const losers = pool.value.filter((tile) => tile !== index)
	for (let i = losers.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		const tile = losers[i]
		losers[i] = losers[j]
		losers[j] = tile
	}

	const steps: Step[] = []
	let finalSweepStart = 0
	for (const remaining of [NAMED_STAGE_SIZE, FINALISTS, 1]) {
		const remove = losers.length + 1 - remaining
		if (remove <= 0) continue

		if (remaining === 1) finalSweepStart = steps.length
		const passes = remove > 150 ? 3 : remove > 12 ? 2 : 1
		const passSize = remaining === 1 ? 1 : Math.ceil(remove / passes)
		const eliminated = losers.splice(0, remove)
		for (let start = 0; start < remove; start += passSize) {
			steps.push({ eliminate: eliminated.slice(start, start + passSize) })
		}

		steps.push({ arrange: [index, ...losers].sort((a, b) => a - b) })
	}

	if (trackDurationMs === undefined) return { steps, scale: 1 }

	const baseDuration = steps.reduce(
		(total, step) => total + stepDuration(step),
		REBUILD_MS,
	)
	const extraSweeps = Math.max(
		0,
		Math.ceil((trackDurationMs - baseDuration) / SWEEP_INTERVAL_MS),
	)
	steps.splice(
		finalSweepStart,
		0,
		...Array.from({ length: extraSweeps }, () => ({ eliminate: [] })),
	)

	return {
		steps,
		scale: trackDurationMs / (baseDuration + extraSweeps * SWEEP_INTERVAL_MS),
	}
}

let timer: number | undefined

const run = (index: number, trackDurationMs?: number) => {
	let deadline = performance.now()
	laserOffset = 0
	scene.value = pool.value
	const { steps, scale } = spinPlan(index, trackDurationMs)
	animationScale.value = scale
	let pass = 0

	const schedule = (duration: number) => {
		deadline += duration * scale
		timer = window.setTimeout(
			advance,
			Math.max(0, deadline - performance.now()),
		)
	}

	const advance = () => {
		visibleBeam.value = null
		const step = steps.shift()
		if (!step) {
			emit('landed')
			return
		}

		if ('arrange' in step) {
			beam.value = undefined
			burns.value = new Map()
			scene.value = step.arrange
			schedule(stepDuration(step))
			return
		}

		const reverse = pass % 2 !== 0
		const out = new Set(step.eliminate)
		const nextBurns = new Map(burns.value)
		for (const tile of layout.value) {
			if (!out.has(tile.index)) continue

			const edge = reverse ? tile.x + tile.width / 2 : tile.x - tile.width / 2
			const position = edge / size.value.width
			nextBurns.set(
				tile.index,
				(reverse ? 1 - position : position) * SWEEP_MS * scale,
			)
		}

		burns.value = nextBurns
		beam.value = { key: `spin-${pass++}`, reverse }
		schedule(stepDuration(step))
	}

	schedule(REBUILD_MS)
}

watch(
	() => waitingForResult && entries.length > 1,
	(waiting, _, onCleanup) => {
		if (!waiting) return

		laserOffset = 0
		let pass = 0
		const sweep = () => {
			visibleBeam.value = null
			beam.value = { key: `waiting-${pass}`, reverse: pass++ % 2 !== 0 }
		}

		sweep()
		const interval = window.setInterval(sweep, SWEEP_INTERVAL_MS)
		onCleanup(() => {
			window.clearInterval(interval)
			visibleBeam.value = null
			beam.value = undefined
		})
	},
	{ immediate: true },
)

useWheelSpinTrack(
	() => (entries.length > 1 ? target : undefined),
	run,
	() => {
		window.clearTimeout(timer)
		visibleBeam.value = null
		scene.value = undefined
		burns.value = new Map()
		beam.value = undefined
		animationScale.value = 1
	},
)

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
		:aria-busy="loading || waitingForResult || target !== undefined"
		:style="{
			'--sweep-duration': `${SWEEP_MS * animationScale}ms`,
			'--burn-duration': `${BURN_MS * animationScale}ms`,
			'--tile-move-duration': `${TILE_MOVE_MS * animationScale}ms`,
		}"
	>
		<div
			:aria-hidden="
				!entries.length || target !== undefined || winner !== undefined
			"
		>
			<div
				v-for="tile in layout"
				:key="tile.index"
				class="mosaic__tile"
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
				:title="entries[tile.index]"
			>
				<span
					v-if="entries[tile.index]"
					class="mosaic__name"
					:class="{ 'mosaic__name--hidden': !tile.showName }"
				>
					{{ entries[tile.index] }}
				</span>
			</div>
		</div>
		<span
			v-if="beam"
			:key="beam.key"
			class="mosaic__beam"
			:class="{ 'mosaic__beam--reverse': beam.reverse }"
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
