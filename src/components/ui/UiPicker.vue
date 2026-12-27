<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import { computed, ref, useTemplateRef, mergeProps } from 'vue'
import UiCounter, { counterDescription } from './UiCounter.vue'
import UiField from './UiField.vue'
import UiIcon from './UiIcon.vue'
import UiOptionList, { type OptionGroup } from './UiOptionList.vue'
import UiPopover from './UiPopover.vue'

const { preview } = useResourceCard()

defineOptions({ inheritAttrs: false })

type Props = {
	groups?: OptionGroup[]
	options?: OptionGroup['options']
	active?: boolean
	label?: string
	hint?: string
	/** the choice is wrong: the border turns red, the text of the problem is elsewhere */
	invalid?: boolean
	/** a quiet label for a field inside a titled group */
	sub?: boolean
	placeholder?: string
	showSelectedHint?: boolean
	wrap?: boolean
	/** the list is at least this wide, whatever the width of the button */
	panelWidth?: number
}

const { groups, options } = defineProps<Props>()
const optionGroups = computed(() => groups ?? [{ options: options ?? [] }])

const model = defineModel<string>({ default: '' })

const open = ref(false)
const trigger = useTemplateRef<HTMLElement>('trigger')

const chosen = computed(() =>
	optionGroups.value
		.flatMap((g) => g.options)
		.find((o) => o.value === model.value),
)

function onSelect(value: string) {
	model.value = value
	open.value = false
	trigger.value?.focus()
}
</script>

<template>
	<UiField class="ui-picker-field" group :label :hint :sub>
		<template #counter><slot name="counter" /></template>
		<button
			ref="trigger"
			class="ui-picker"
			:class="{
				'ui-picker--active': active,
				'ui-picker--invalid': invalid,
				'ui-picker--wrap': wrap,
			}"
			type="button"
			:aria-label="
				label
					? [
							label,
							chosen?.label ?? placeholder,
							showSelectedHint && chosen?.hint,
							showSelectedHint &&
								chosen?.counter &&
								counterDescription(chosen.counter),
						]
							.filter(Boolean)
							.join('. ')
					: undefined
			"
			aria-haspopup="listbox"
			:aria-invalid="invalid || undefined"
			:aria-expanded="open"
			v-bind="mergeProps($attrs, preview(open ? undefined : chosen?.resource))"
			@keydown.down.prevent="open = true"
			@click="open = !open"
		>
			<span class="ui-picker__text" :class="{ 'ui-picker__text--ph': !chosen }">
				<UiIcon v-if="chosen?.icon" :name="chosen.icon" :size="18" first-line />
				<span class="ui-picker__label" data-card-label>{{
					chosen?.label ?? placeholder
				}}</span>
				<UiCounter
					v-if="showSelectedHint && chosen?.counter"
					v-bind="chosen.counter"
					class="ui-picker__counter"
				/>
				<small
					v-else-if="showSelectedHint && chosen?.hint"
					class="ui-picker__hint"
				>
					{{ chosen.hint }}
				</small>
			</span>
			<UiIcon
				:name="open ? 'chevron-up' : 'chevron-down'"
				:size="18"
				color="var(--text-muted)"
			/>
		</button>

		<UiPopover
			:open
			:anchor="trigger"
			:min-width="panelWidth"
			@close="open = false"
		>
			<UiOptionList
				:groups="optionGroups"
				:selected="model"
				@select="onSelect"
			/>
		</UiPopover>
	</UiField>
</template>

<style scoped>
.ui-picker-field {
	contain: inline-size;
	contain-intrinsic-inline-size: var(--picker-width, 224px);
}

.ui-picker {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	width: 100%;
	box-sizing: border-box;
	height: var(--form-control-height);
	flex-shrink: 0;
	padding: 0 10px;
	text-align: left;
	font: var(--form-control-font);
	color: var(--text-strong);
	background: var(--surface-card);
	border: var(--border-width) solid var(--border-default);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.ui-picker--wrap {
	min-height: var(--form-control-height);
	height: auto;
	padding-block: var(--space-2);
}
.ui-picker--wrap .ui-picker__label,
.ui-picker--wrap .ui-picker__hint {
	white-space: normal;
	overflow-wrap: anywhere;
}

.ui-picker[aria-expanded='true'] {
	border-color: var(--border-strong);
	box-shadow: var(--shadow-focus);
}

.ui-picker--invalid,
.ui-picker--invalid:focus-visible {
	border-color: var(--danger);
}

.ui-picker:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}

.ui-picker--active {
	border-color: var(--accent);
}

.ui-picker__text {
	flex: 1;
	min-width: 0;
}

.ui-picker__text:has(> .ui-icon) {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	column-gap: var(--space-2);
}
.ui-picker__text > .ui-icon ~ * {
	grid-column: 2;
}

.ui-picker__label,
.ui-picker__hint {
	display: block;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.ui-picker__hint {
	font: var(--type-caption);
	color: var(--text-muted);
}

.ui-picker__counter {
	display: flex;
	--counter-font: var(--type-caption);
	--counter-width: 44px;
}
.ui-picker__text--ph {
	color: var(--text-muted);
}
</style>
