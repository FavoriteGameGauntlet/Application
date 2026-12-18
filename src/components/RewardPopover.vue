<script setup lang="ts">
import { nextTick, ref, useTemplateRef, onBeforeUnmount, watch } from 'vue'
import { useResourceCard } from '../composables/useResourceCard'
import type { Change } from '../utils/formatResource'
import UiChange from './ui/UiChange.vue'
import UiPopover from './ui/UiPopover.vue'

defineProps<{ title: string; changes: Change[] }>()
const { trigger, card, close } = useResourceCard()
const anchor = ref<HTMLElement | null>(null)
const list = useTemplateRef('list')
let timer: ReturnType<typeof setTimeout> | undefined
const keep = () => clearTimeout(timer)
let returningFocus = false
function show(event: Event) {
	if (returningFocus && event.type === 'focus') return
	keep()
	close()
	anchor.value = event.currentTarget as HTMLElement
}
function focusFirst(event: KeyboardEvent) {
	if (event.key !== 'ArrowDown') return
	event.preventDefault()
	list.value?.querySelector<HTMLElement>('[tabindex]')?.focus()
}
function hide() {
	keep()
	anchor.value = null
	// Escape returns focus to the button in the same event.
	returningFocus = true
	nextTick(() => {
		returningFocus = false
	})
}
function leave() {
	keep()
	timer = setTimeout(() => {
		if (!list.value?.contains(card.value?.anchor ?? null)) hide()
	}, 300)
}
watch(card, (current, previous) => {
	if (
		previous &&
		list.value?.contains(previous.anchor) &&
		!list.value.matches(':hover, :focus-within') &&
		!list.value.contains(current?.anchor ?? null)
	)
		leave()
})
onBeforeUnmount(keep)
</script>
<template>
	<slot
		:bindings="{
			'aria-expanded': !!anchor,
			onMouseenter: show,
			onMouseleave: leave,
			onFocus: show,
			onBlur: leave,
			onKeydown: focusFirst,
		}"
	/>
	<UiPopover v-if="anchor" :open="true" :anchor :min-width="240" @close="hide">
		<div
			ref="list"
			class="reward-popover"
			@mouseenter="keep"
			@mouseleave="leave"
			@focusin="keep"
			@focusout="leave"
		>
			<span class="reward-popover__title">{{ title }}</span>
			<UiChange
				v-for="(change, i) in changes"
				:key="i"
				v-bind="trigger(change.resource)"
				class="reward-popover__change"
				:tone="change.tone"
				>{{ change.text }}</UiChange
			>
		</div>
	</UiPopover>
</template>
<style scoped>
.reward-popover {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 6px 8px;
	color: var(--text-body);
	overflow-wrap: anywhere;
}
.reward-popover__title {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
}

.reward-popover__change {
	align-self: flex-start;
}
</style>
