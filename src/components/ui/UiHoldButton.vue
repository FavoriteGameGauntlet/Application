<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiButton from './UiButton.vue'

const {
	disabled,
	label,
	durationMs = 3000,
	variant = 'danger',
	cooldown = false,
	fill = false,
} = defineProps<{
	disabled?: boolean
	label: string
	durationMs?: number
	variant?: 'primary' | 'danger'
	cooldown?: boolean
	fill?: boolean
}>()

const emit = defineEmits<{
	confirm: []
	'hold-start': [elapsedMs: number]
	'hold-end': []
}>()
const elapsed = ref(0)
let holding: { pointerId: number } | { key: string } | undefined
let interval: ReturnType<typeof setInterval> | undefined
let updatedAt = 0

function stopInterval() {
	clearInterval(interval)
	interval = undefined
}

function cancel() {
	const wasCharging = holding && interval !== undefined
	stopInterval()
	holding = undefined
	elapsed.value = 0
	if (wasCharging) emit('hold-end')
}

function updateElapsed(now: number) {
	const delta = now - updatedAt
	updatedAt = now
	elapsed.value = Math.max(
		0,
		Math.min(durationMs, elapsed.value + (holding ? delta : -delta)),
	)
}

function tick() {
	updateElapsed(performance.now())
	if (!holding && elapsed.value === 0) stopInterval()
	if (!holding || elapsed.value < durationMs) return

	stopInterval()
	// Keep the hold latched until release, including after a failed request.
	emit('confirm')
}

function start(input: NonNullable<typeof holding>) {
	if (disabled || holding) return
	const now = performance.now()
	if (interval !== undefined) updateElapsed(now)
	holding = input
	updatedAt = now
	interval ??= setInterval(tick, 25)
	emit('hold-start', elapsed.value)
}

function release() {
	if (!cooldown || interval === undefined) {
		cancel()
		return
	}

	updateElapsed(performance.now())
	holding = undefined
	emit('hold-end')
}

function onKeydown(event: KeyboardEvent) {
	if (event.key !== ' ' && event.key !== 'Enter') return
	event.preventDefault()
	if (!event.repeat) start({ key: event.key })
}

function onKeyup(event: KeyboardEvent) {
	if (event.key !== ' ' && event.key !== 'Enter') return
	event.preventDefault()
	if (holding && 'key' in holding && holding.key === event.key) release()
}

function onPointerdown(event: PointerEvent) {
	if (event.button === 0 && event.isPrimary)
		start({ pointerId: event.pointerId })
}

function onPointerup(event: PointerEvent) {
	if (
		holding &&
		'pointerId' in holding &&
		holding.pointerId === event.pointerId
	)
		release()
}

function onVisibility() {
	if (document.hidden) cancel()
}

watch(() => [disabled, durationMs], cancel)
onMounted(() => {
	window.addEventListener('pointerup', onPointerup)
	window.addEventListener('blur', cancel)
	document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
	cancel()
	window.removeEventListener('pointerup', onPointerup)
	window.removeEventListener('blur', cancel)
	document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<template>
	<UiButton
		type="button"
		:variant
		class="hold"
		:class="{ 'hold--fill': fill }"
		:style="{ '--hold-progress': `${(elapsed / durationMs) * 100}%` }"
		:disabled
		:aria-label="`${label}. ${durationMs === 3000 ? 'Удерживайте 3 секунды' : 'Удерживайте до заполнения'}`"
		@pointerdown="onPointerdown"
		@pointerleave="onPointerup"
		@pointercancel="onPointerup"
		@keydown="onKeydown"
		@keyup="onKeyup"
		@blur="cancel"
		@click.prevent
		@contextmenu.prevent
	>
		<slot>{{ disabled ? 'Выполняется…' : label }}</slot>
		<span v-if="!fill" class="hold__progress" aria-hidden="true"></span>
	</UiButton>
</template>

<style scoped>
.hold {
	gap: var(--space-2);
	touch-action: none;
	user-select: none;
}

.hold--fill {
	position: relative;
	isolation: isolate;
}

.hold--fill::before {
	position: absolute;
	z-index: -1;
	inset: 0;
	pointer-events: none;
	content: '';
	background: color-mix(in srgb, currentColor 20%, transparent);
	border-radius: inherit;
	clip-path: inset(0 calc(100% - var(--hold-progress)) 0 0);
}

.hold__progress {
	flex: none;
	box-sizing: border-box;
	width: var(--space-5);
	height: var(--space-5);
	background: conic-gradient(currentColor var(--hold-progress), transparent 0);
	border: var(--border-width-strong) solid currentColor;
	border-radius: 50%;
}
</style>
