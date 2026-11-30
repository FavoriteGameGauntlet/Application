<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiButton from './UiButton.vue'

const { disabled, label } = defineProps<{
	disabled?: boolean
	label: string
}>()

const emit = defineEmits<{ confirm: [] }>()
const elapsed = ref(0)
const holding = ref<'pointer' | 'keyboard'>()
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
		{{ disabled ? 'Выполняется…' : label }}
		<span
			class="hold__progress"
			:style="{ '--hold-progress': `${elapsed / 30}%` }"
			aria-hidden="true"
		></span>
	</UiButton>
</template>

<style scoped>
.hold {
	gap: var(--space-2);
	touch-action: none;
	user-select: none;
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
