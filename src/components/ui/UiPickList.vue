<script setup lang="ts">
import { computed } from 'vue'
import {
	useResourceCard,
	type CardSource,
} from '../../composables/useResourceCard'
import UiChange from './UiChange.vue'
import type { Change } from '../../utils/formatResource'
import UiCounter, { type CounterProps } from './UiCounter.vue'
import UiIcon from './UiIcon.vue'
import UiUserAvatar from './UiUserAvatar.vue'

const { preview } = useResourceCard()

export type PickOption = {
	value: string
	resource?: CardSource
	label: string
	change?: Change
	/** the quiet text at the end of the row */
	meta?: string
	counter?: CounterProps
	/** a player: the row starts with an avatar of this color */
	color?: string
	avatarUrl?: string | null
	/** the row is shown but cannot be picked; `meta` can say why */
	disabled?: boolean
	/** Keep the reason for an unavailable option reachable with Tab. */
	focusableWhenDisabled?: boolean
	issue?: string
}

type Props = {
	options: PickOption[]
	/** how many are picked at most; 1 makes it a choice of one */
	limit?: number
	arrowNavigation?: boolean
	label?: string
}

const { options, limit, arrowNavigation } = defineProps<Props>()

const model = defineModel<string[]>({ default: () => [] })

const isOn = (value: string) => model.value.includes(value)

/** the row is off by itself, or the list is full and only a picked row can still be changed */
const isLocked = (option: PickOption) =>
	!!option.disabled ||
	(limit !== undefined &&
		limit > 1 &&
		model.value.length >= limit &&
		!isOn(option.value))

const toggle = (option: PickOption) => {
	if (isLocked(option)) return

	const value = option.value

	if (limit === 1) {
		model.value = [value]
	} else {
		model.value = isOn(value)
			? model.value.filter((v) => v !== value)
			: [...model.value, value]
	}
}

const tabStop = computed(() => {
	if (!arrowNavigation || limit !== 1) return
	const enabled = options.filter((option) => !isLocked(option))
	return enabled.find((option) => isOn(option.value)) ?? enabled[0]
})

function onKeydown(event: KeyboardEvent) {
	if (!tabStop.value || !(event.target instanceof HTMLButtonElement)) return
	const step = ['ArrowUp', 'ArrowLeft'].includes(event.key)
		? -1
		: ['ArrowDown', 'ArrowRight'].includes(event.key)
			? 1
			: 0
	if (!step) return
	const buttons = Array.from(
		(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(
			'button[role="radio"]:enabled:not([aria-disabled="true"])',
		),
	)
	const index = buttons.indexOf(event.target)
	if (index < 0) return
	event.preventDefault()
	const next = buttons[(index + step + buttons.length) % buttons.length]
	next.focus()
	next.click()
}
</script>

<template>
	<div
		class="ui-pick-list"
		:role="arrowNavigation && limit === 1 ? 'radiogroup' : 'group'"
		:aria-label="label"
		@keydown="onKeydown"
	>
		<button
			v-for="(o, index) in options"
			:key="o.value"
			class="ui-pick-list__row"
			v-bind="preview(o.resource)"
			:class="{
				'ui-pick-list__row--on': isOn(o.value),
				'ui-pick-list__row--off': isLocked(o),
			}"
			type="button"
			:role="limit === 1 ? 'radio' : 'checkbox'"
			:aria-checked="isOn(o.value)"
			:tabindex="tabStop && tabStop !== o ? -1 : undefined"
			:disabled="isLocked(o) && !o.focusableWhenDisabled"
			:aria-disabled="(o.focusableWhenDisabled && isLocked(o)) || undefined"
			@click="toggle(o)"
		>
			<span
				class="ui-pick-list__mark"
				:class="{
					'ui-pick-list__mark--radio': limit === 1,
					'ui-pick-list__mark--on': isOn(o.value),
				}"
				aria-hidden="true"
			>
				<UiIcon v-if="limit !== 1 && isOn(o.value)" name="check" :size="14" />
			</span>
			<UiUserAvatar
				v-if="o.color"
				title=""
				:name="o.label"
				:color="o.color"
				:src="o.avatarUrl"
				:size="26"
			/>
			<span
				class="ui-pick-list__label"
				:data-card-label="!o.change || undefined"
			>
				<slot name="choice" :index :option="o"
					><UiChange
						v-if="o.change"
						:preview="o.resource ? 'passive' : 'control'"
						:change="o.change"
					/>
					<template v-else>{{ o.label }}</template></slot
				>
			</span>
			<slot name="meta" :index>
				<UiCounter
					v-if="o.counter"
					class="ui-pick-list__counter"
					v-bind="o.counter"
				/>
				<span v-else-if="o.meta" class="ui-pick-list__meta">{{ o.meta }}</span>
			</slot>
		</button>
	</div>
</template>

<style scoped>
.ui-pick-list {
	display: flex;
	flex-direction: column;
	gap: 2px;
	margin: 0 -10px;
}

.ui-pick-list__row {
	display: flex;
	align-items: center;
	gap: 12px;
	min-height: 44px;
	padding: 0 10px;
	font: 500 16px / 1.45 var(--font-body);
	color: var(--text-strong);
	text-align: left;
	cursor: pointer;
	border-radius: var(--radius-md);
	outline: 0;
}

.ui-pick-list__row:focus-visible {
	box-shadow: var(--shadow-focus);
}

.ui-pick-list__row--on {
	background: var(--pick-list-selected-bg, var(--accent-soft));
}

.ui-pick-list__row--off {
	cursor: not-allowed;
	opacity: 0.45;
}

.ui-pick-list__mark {
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	color: var(--fgg-navy);
	border: var(--border-width-strong) solid var(--border-default);
	border-radius: var(--radius-xs);
}

.ui-pick-list__mark--radio {
	border-radius: 50%;
}

.ui-pick-list__mark--on {
	background: var(--accent);
	border-color: var(--accent);
}

.ui-pick-list__row[aria-disabled='true'] {
	opacity: 1;
}
.ui-pick-list__row[aria-disabled='true']
	> :is(.ui-pick-list__label, .ui-pick-list__mark) {
	opacity: 0.45;
}

/* the ring of the radio: the accent disc with a card-colored gap inside */
.ui-pick-list__mark--radio.ui-pick-list__mark--on {
	box-shadow: inset 0 0 0 4px var(--surface-card);
}

.ui-pick-list__label {
	min-width: 0;
}

.ui-pick-list__counter {
	margin-left: auto;
	--counter-width: 48px;
}
.ui-pick-list__meta {
	margin-left: auto;
	font: 500 13px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-muted);
	white-space: nowrap;
}
</style>
