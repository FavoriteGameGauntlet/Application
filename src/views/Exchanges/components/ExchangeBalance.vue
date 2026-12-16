<script setup lang="ts">
import { ref, useTemplateRef, onMounted, onBeforeUnmount } from 'vue'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiPopover from '../../../components/ui/UiPopover.vue'
import type { ExchangeRow } from '../exchange'

const { row, inList } = defineProps<{
	row: ExchangeRow
	inList?: boolean
}>()
const anchor = useTemplateRef<HTMLElement>('anchor')
const open = ref(false)
const show = () => (open.value = true)
const hide = () => (open.value = false)
let target: HTMLElement | null
onMounted(() => {
	target = inList ? (anchor.value?.closest('button') ?? null) : anchor.value
	target?.addEventListener('focus', show)
	target?.addEventListener('blur', hide)
})
onBeforeUnmount(() => {
	target?.removeEventListener('focus', show)
	target?.removeEventListener('blur', hide)
})
</script>
<template>
	<span
		v-if="row.meta"
		class="amount"
		:class="{ 'amount--danger': row.reason }"
		>{{ row.meta }}</span
	>
	<span
		v-else
		ref="anchor"
		class="stock"
		:class="{ 'stock--short': row.missing }"
		:tabindex="row.missing && !inList ? 0 : undefined"
		@mouseenter="show"
		@mouseleave="hide"
	>
		<UiCounter
			label="В наличии"
			:value="row.before"
			:max="row.needed"
			:title="
				row.missing
					? undefined
					: 'В наличии ' + row.before + ', нужно ' + row.needed
			"
			:aria-label="
				'В наличии ' +
				row.before +
				', нужно ' +
				row.needed +
				(row.missing ? '. Не хватает ' + row.missing : '')
			"
		/>
		<UiPopover
			v-if="row.missing"
			:open
			:anchor
			:min-width="146"
			passive
			@close="hide"
		>
			<span role="tooltip" class="hint">Не хватает {{ row.missing }}</span>
		</UiPopover>
	</span>
</template>
<style scoped>
.stock {
	display: inline-flex;
	align-items: center;
	margin-left: auto;
	min-height: 28px;
	border-radius: var(--radius-xs);
}
.stock--short {
	cursor: help;
}
.stock--short :deep(strong),
.amount--danger {
	color: var(--danger-text);
}
.hint {
	padding: 2px 6px;
	font: var(--type-body-sm);
	color: var(--text-strong);
	text-align: center;
}
.amount {
	margin-left: auto;
	font: 500 13px/1.4 var(--font-mono);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.amount:not(.amount--danger) {
	color: var(--text-muted);
}
</style>
