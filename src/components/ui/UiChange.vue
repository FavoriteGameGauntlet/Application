<script setup lang="ts">
import { computed } from 'vue'
import {
	useResourceCard,
	type CardSource,
} from '../../composables/useResourceCard'
import {
	changeRecipient,
	signedAmount,
	type Change,
} from '../../utils/formatResource'

const {
	change,
	truncate,
	preview = 'standalone',
} = defineProps<{
	change: number | (Omit<Change, 'resource'> & { resource?: CardSource })
	truncate?: boolean
	/** Controls keep their own click and focus. Passive labels have no independent preview. */
	preview?: 'standalone' | 'control' | 'passive'
}>()

const { trigger, preview: controlPreview, hasPreview } = useResourceCard()
const source = computed(() => {
	if (typeof change === 'number' || preview === 'passive') return undefined
	const { resource } = change
	return resource && hasPreview(resource) ? resource : undefined
})

// Opening a resource must not also open the surrounding table row.
function onClick(event: MouseEvent) {
	if (source.value && preview === 'standalone') event.stopPropagation()
}

// Allow a very long amount to wrap between groups of digits in narrow columns.
const amountText = (value: number) =>
	signedAmount(value).replaceAll('\u00a0', ' ')
</script>

<template>
	<span
		class="ui-change"
		v-bind="preview === 'control' ? controlPreview(source) : trigger(source)"
		:data-card-anchor="typeof change !== 'number' || undefined"
		@click="onClick"
		:class="{ 'ui-change--compact': typeof change === 'number' }"
	>
		<b v-if="typeof change === 'number'">{{ amountText(change) }}</b>
		<template v-else>
			<b v-if="change.amount != null">{{ amountText(change.amount) + ' ' }}</b>
			<span :class="{ truncate }"
				><span data-card-label>{{ change.text }}</span
				>{{
					change.chosen ? ' ' + (change.recipient ?? changeRecipient) : ''
				}}</span
			>
		</template>
	</span>
</template>

<style scoped>
.ui-change {
	display: inline-block;
	max-width: 100%;
	min-width: 0;
	padding: 2px 7px;
	font: var(--fw-regular) var(--fs-12)/18px var(--font-body);
	color: var(--text-body);
	background: var(--navy-200);
	border-radius: var(--radius-sm);
	letter-spacing: normal;
	text-transform: none;
	text-align: left;
	overflow-wrap: anywhere;
}
[data-theme='dark'] .ui-change {
	background: var(--navy-700);
}
.ui-change--compact {
	text-align: center;
	min-width: 36px;
}
.ui-change:has(.truncate) {
	display: inline-flex;
	align-items: baseline;
	column-gap: 4px;
}
b:has(+ span) {
	margin-right: 2px;
}
b {
	white-space: normal;
	font-weight: var(--fw-semibold);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}
.truncate {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>
