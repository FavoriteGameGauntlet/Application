<script setup lang="ts">
import { useTemplateRef } from 'vue'
import UiScrollArea from './UiScrollArea.vue'

defineProps<{ label: string; rowsLabel?: string }>()
const scroll = useTemplateRef<InstanceType<typeof UiScrollArea>>('scroll')

function scrollToTop() {
	scroll.value?.el?.scrollTo(0, 0)
}
defineExpose({ scrollToTop })
</script>

<template>
	<section class="scroll-table">
		<header class="scroll-table__title"><slot name="title" /></header>
		<div role="table" :aria-label="label" class="scroll-table__body">
			<UiScrollArea
				ref="scroll"
				class="scroll-table__scroll"
				tabindex="0"
				role="rowgroup"
				:aria-label="rowsLabel ?? label"
			>
				<slot />
			</UiScrollArea>
		</div>
	</section>
</template>

<style scoped>
.scroll-table {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}
.scroll-table__title {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: var(--space-2);
	height: var(--table-title-height);
	padding: var(--space-3) var(--space-5);
}
.scroll-table__body {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-height: 0;
}
.scroll-table__scroll {
	flex: 1;
	scrollbar-gutter: stable;
}
.scroll-table__scroll :slotted(.row--head) {
	position: sticky;
	top: 0;
	z-index: 1;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	white-space: nowrap;
	background: var(--surface-sunken);
}
</style>
