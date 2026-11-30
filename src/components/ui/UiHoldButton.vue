<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiButton from './UiButton.vue'

const { disabled, label } = defineProps<{
	disabled?: boolean
	label: string
}>()

const emit = defineEmits<{ confirm: [] }>()
const elapsed = ref(0)
const holding = ref<'pointer' | 'keyboard'>()
const seconds = computed(() => Math.ceil((3000 - elapsed.value) / 1000))
let interval: ReturnType<typeof setInterval> | undefined

function cancel() {
	clearInterval(interval)
	interval = undefined
	holding.value = undefined
	elapsed.value = 0
}

function start(source: 'pointer' | 'keyboard') {
	if (disabled || holding.value) return
	holding.value = source
	const started = Date.now()
	interval = setInterval(() => {
		elapsed.value = Math.min(Date.now() - started, 3000)
		if (elapsed.value < 3000) return
		clearInterval(interval)
		interval = undefined
		// Keep the hold latched until release, including after a failed request.
		emit('confirm')
	}, 25)
}

function onKeydown(event: KeyboardEvent) {
	if (event.key !== ' ' && event.key !== 'Enter') return
	event.preventDefault()
	if (!event.repeat) start('keyboard')
}

function onKeyup(event: KeyboardEvent) {
	if (event.key !== ' ' && event.key !== 'Enter') return
	event.preventDefault()
	if (holding.value === 'keyboard') cancel()
}

function onPointerup() {
	if (holding.value === 'pointer') cancel()
}

function onVisibility() {
	if (document.hidden) cancel()
}

watch(() => disabled, cancel)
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
		variant="danger"
		class="hold"
		:disabled
		:aria-label="`${label}. Удерживайте 3 секунды`"
		@pointerdown="
			(event: PointerEvent) => event.button === 0 && start('pointer')
		"
		@pointerleave="onPointerup"
		@pointercancel="cancel"
		@keydown="onKeydown"
		@keyup="onKeyup"
		@blur="cancel"
		@click.prevent
		@contextmenu.prevent
	>
		<span
			class="hold__progress"
			:style="{ width: `${elapsed / 30}%` }"
			aria-hidden="true"
		></span>
		<span class="hold__label">{{ disabled ? 'Выполняется…' : label }}</span>
		<span class="hold__time" aria-hidden="true">{{
			holding ? `${seconds} с` : 'Удерживайте 3 с'
		}}</span>
	</UiButton>
</template>

<style scoped>
.hold {
	position: relative;
	flex-direction: column;
	gap: var(--space-1);
	height: auto;
	min-height: var(--ui-button-h);
	padding-block: var(--space-2);
	overflow: hidden;
	touch-action: none;
	user-select: none;
}

.hold__progress {
	position: absolute;
	inset: 0 auto 0 0;
	background: var(--red-700);
	pointer-events: none;
}

.hold__label,
.hold__time {
	position: relative;
}

.hold__time {
	font: var(--type-caption);
	letter-spacing: var(--tracking-normal);
	text-transform: none;
}
</style>
