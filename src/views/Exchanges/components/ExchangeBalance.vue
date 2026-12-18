<script setup lang="ts">
import { computed, ref, useTemplateRef, onMounted, onBeforeUnmount } from 'vue'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiPopover from '../../../components/ui/UiPopover.vue'
import type { ExchangeRow } from '../exchange'

const { row, inList } = defineProps<{
	row: ExchangeRow
	inList?: boolean
}>()
const hint = computed(() =>
	row.minimum
		? `Минимальный остаток после обмена — ${row.minimum}`
		: row.missing
			? `Не хватает ${row.missing}`
			: '',
)
const description = computed(
	() =>
		`Доступно для списания ${row.spendable}, нужно ${row.needed}` +
		(hint.value ? '. ' + hint.value : ''),
)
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
		v-if="row.meta || row.spendable === undefined"
		class="amount"
		:class="{ 'amount--danger': row.reason }"
		>{{ row.meta }}</span
	>
	<span
		v-else
		ref="anchor"
		class="stock"
		:class="{ 'stock--short': row.missing, 'stock--hint': hint && !inList }"
		:tabindex="hint && !inList ? 0 : undefined"
		@mouseenter="show"
		@mouseleave="hide"
	>
		<UiCounter
			label="Доступно для списания"
			:value="row.spendable"
			:max="row.needed"
			:title="hint ? undefined : description"
			:aria-label="description"
		/>
		<UiPopover
			v-if="hint"
			:open
			:anchor
			:min-width="row.minimum ? 264 : 146"
			passive
			@close="hide"
		>
			<span role="tooltip" class="hint">{{ hint }}</span>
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
.stock--hint {
	cursor: pointer;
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
