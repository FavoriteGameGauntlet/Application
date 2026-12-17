<script setup lang="ts">
import { computed } from 'vue'
import UiIcon from './UiIcon.vue'

type Item =
	| string
	| {
			value: string
			label: string
			icon?: string
			panel?: string
			count?: number
			/** Accessible reason for the attention dot. */
			mark?: string
	  }

type Props = {
	items?: Item[]
	variant?: 'underline' | 'pill' | 'vertical'
	arrowNavigation?: boolean
	iconsOnly?: boolean
	/** Match the height of a form control. */
	compact?: boolean
}

const {
	items = [],
	variant = 'underline',
	compact,
	arrowNavigation,
	iconsOnly,
} = defineProps<Props>()
const useArrows = computed(() => variant === 'vertical' || arrowNavigation)

const model = defineModel<string>()

const normalizedItems = computed(() =>
	items.map((i) => (typeof i === 'string' ? { value: i, label: i } : i)),
)

function onKeydown(event: KeyboardEvent) {
	if (!useArrows.value || !(event.target instanceof HTMLButtonElement)) return

	const buttons = Array.from(
		event.target.parentElement?.querySelectorAll('button') ?? [],
	)
	const index = buttons.indexOf(event.target)
	const last = buttons.length - 1
	let next: number
	switch (event.key) {
		case variant === 'vertical' ? 'ArrowDown' : 'ArrowRight':
			next = index === last ? 0 : index + 1
			break
		case variant === 'vertical' ? 'ArrowUp' : 'ArrowLeft':
			next = index === 0 ? last : index - 1
			break
		case 'Home':
			next = 0
			break
		case 'End':
			next = last
			break
		default:
			return
	}

	event.preventDefault()
	model.value = normalizedItems.value[next]?.value
	buttons[next]?.focus()
}
</script>

<template>
	<div
		class="ui-tabs"
		:class="[
			`ui-tabs--${variant}`,
			{ 'ui-tabs--compact': compact, 'ui-tabs--icons': iconsOnly },
		]"
		role="tablist"
		:aria-orientation="variant === 'vertical' ? 'vertical' : undefined"
		@keydown="onKeydown"
	>
		<button
			v-for="item in normalizedItems"
			:key="item.value"
			class="ui-tabs__tab"
			:class="{ 'ui-tabs__tab--on': item.value === model }"
			type="button"
			role="tab"
			:aria-label="iconsOnly ? item.label : undefined"
			:data-tooltip="iconsOnly ? item.label : undefined"
			:aria-selected="item.value === model"
			:aria-controls="item.panel"
			:tabindex="useArrows && item.value !== model ? -1 : undefined"
			@click="model = item.value"
		>
			<UiIcon v-if="item.icon" :name="item.icon" :size="18" />
			<template v-if="!iconsOnly">{{ item.label }}</template>
			<span v-if="item.count != null" class="ui-tabs__count">{{
				item.count
			}}</span>
			<span
				v-if="item.mark"
				class="attention-dot"
				role="img"
				:aria-label="item.mark"
			></span>
		</button>
	</div>
</template>

<style scoped>
.ui-tabs {
	display: flex;
}

.ui-tabs--underline {
	gap: 24px;
	border-bottom: 1px solid var(--border-subtle);
}

.ui-tabs--pill {
	gap: 4px;
	padding: 4px;
	background: var(--surface-sunken);
	border-radius: var(--radius-md);
}

.ui-tabs--vertical {
	flex-direction: column;
	gap: 3px;
	height: 100%;
}

.ui-tabs--vertical .ui-tabs__tab {
	flex: 0 1 40px;
	gap: 10px;
	min-height: 32px;
	padding: 4px 12px;
	border-radius: var(--radius-sm);
	font: var(--type-body-sm);
	letter-spacing: normal;
	text-align: left;
	text-transform: none;
	overflow-wrap: anywhere;
}

.ui-tabs--compact.ui-tabs--pill {
	padding-block: 3px;
	white-space: nowrap;
}
.ui-tabs--compact.ui-tabs--pill .ui-tabs__tab:hover {
	color: var(--text-strong);
}
.ui-tabs--vertical .ui-tabs__tab:hover {
	background: var(--surface-sunken);
}

.ui-tabs--vertical .ui-tabs__tab--on,
.ui-tabs--vertical .ui-tabs__tab--on:hover {
	background: var(--accent-soft);
	font-weight: var(--fw-bold);
}

.ui-tabs--vertical .ui-tabs__tab--on::before {
	position: absolute;
	inset: 20% auto 20% 0;
	width: 3px;
	border-radius: var(--radius-xs);
	background: var(--accent);
	content: '';
}

.ui-tabs--vertical .ui-tabs__tab:focus-visible {
	outline: 2px solid var(--border-strong);
	outline-offset: -2px;
	box-shadow: none;
}

.ui-tabs__tab {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font: 700 13px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	cursor: pointer;
}

.ui-tabs__tab--on {
	color: var(--text-strong);
}

.ui-tabs--underline .ui-tabs__tab {
	height: 44px;
}

.ui-tabs--compact.ui-tabs--underline .ui-tabs__tab {
	height: 40px;
}

.ui-tabs--underline .attention-dot {
	top: 7px;
	right: -9px;
}

.ui-tabs--underline .ui-tabs__tab--on::after {
	content: '';
	position: absolute;
	left: 0;
	right: 0;
	bottom: -1px;
	height: 3px;
	border-radius: 2px;
	background: var(--accent);
}

.ui-tabs--pill .ui-tabs__tab {
	height: 34px;
	padding: 0 14px;
	border-radius: var(--radius-sm);
}

.ui-tabs--pill .ui-tabs__tab--on {
	background: var(--surface-card);
	box-shadow: var(--shadow-1);
}

.ui-tabs__count {
	font-family: var(--font-mono);
	font-weight: 500;
	letter-spacing: 0;
	color: var(--text-subtle);
}

.ui-tabs--icons .ui-tabs__tab {
	flex: 1;
	justify-content: center;
	padding: 0;
}
.ui-tabs--icons .ui-tabs__tab:hover {
	color: var(--text-strong);
}
.ui-tabs--icons .ui-tabs__tab:focus-visible::after,
.ui-tabs--icons:not(:has(:focus-visible)) .ui-tabs__tab:hover::after {
	content: attr(data-tooltip);
	position: absolute;
	z-index: 1;
	bottom: 100%;
	padding: 2px var(--space-2);
	color: var(--text-on-floating);
	background: var(--surface-floating);
	border-radius: var(--radius-sm);
	font: var(--type-caption);
	text-transform: none;
	letter-spacing: normal;
	white-space: nowrap;
	pointer-events: none;
}
</style>
