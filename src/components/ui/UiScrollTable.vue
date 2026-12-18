<script setup lang="ts">
import { cancelRestore } from '../../composables/useScrollPosition'
import { useTemplateRef } from 'vue'
import UiScrollArea from './UiScrollArea.vue'

defineProps<{ label: string; rowsLabel?: string }>()
const scroll = useTemplateRef<InstanceType<typeof UiScrollArea>>('scroll')

function scrollToTop() {
	const el = scroll.value?.el
	if (!el) return
	cancelRestore(el)
	el.scrollTo(0, 0)
}
defineExpose({ scrollToTop })
</script>

<template>
	<section class="scroll-table">
		<slot name="header" />
		<div role="table" :aria-label="label" class="scroll-table__body">
			<UiScrollArea
				ref="scroll"
				remember="table"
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
	block-size: var(--space-10);
	min-block-size: var(--space-10);
	max-block-size: var(--space-10);
	padding-block: 0;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	white-space: nowrap;
	background: var(--surface-sunken);
}
</style>
