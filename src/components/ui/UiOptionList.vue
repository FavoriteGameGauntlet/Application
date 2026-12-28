<script setup lang="ts">
import { compareLabels } from '../../utils/alphabetical'
import {
	useResourceCard,
	type CardSource,
} from '../../composables/useResourceCard'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import UiCounter, { type CounterProps } from './UiCounter.vue'
import UiInput from './UiInput.vue'
import UiIcon from './UiIcon.vue'

const { preview } = useResourceCard()

export type OptionGroup = {
	title?: string
	preserveOrder?: boolean
	options: {
		value: string
		resource?: CardSource
		icon?: string
		label: string
		hint?: string
		meta?: string
		counter?: CounterProps
		disabled?: boolean
		pinned?: boolean
	}[]
}

type Props = {
	groups: OptionGroup[]
	selected?: string
}

const { groups } = defineProps<Props>()

const emit = defineEmits<{ select: [value: string] }>()

const showSearch = computed(
	() => groups.reduce((count, group) => count + group.options.length, 0) > 5,
)
const query = ref('')
watch(showSearch, (visible) => {
	if (!visible) query.value = ''
})
const list = useTemplateRef<HTMLElement>('list')

function isPinned(option: OptionGroup['options'][number]) {
	return option.pinned || option.value === ''
}

const ordered = computed(() =>
	groups.map((group) => {
		if (group.preserveOrder) return group
		const pinned = group.options.filter(isPinned)
		const rest = group.options
			.filter((option) => !isPinned(option))
			.sort(compareLabels)
		return { ...group, options: [...pinned, ...rest] }
	}),
)
const found = computed(() => {
	const q = query.value.trim().toLowerCase()

	return ordered.value
		.map((g) => ({
			...g,
			options: g.options.filter(
				(o) =>
					!q ||
					[o.label, o.hint, g.title].some((text) =>
						text?.toLowerCase().includes(q),
					),
			),
		}))
		.filter((g) => g.options.length)
})

/** Enter in the search field takes the first match */
function pickFirst() {
	const first = found.value
		.flatMap((group) => group.options)
		.find((option) => !option.disabled)

	if (first) emit('select', first.value)
}

// the focus goes into the panel so that the keyboard works at once
onMounted(async () => {
	await nextTick()
	const target = showSearch.value
		? list.value?.querySelector('input')
		: (list.value?.querySelector<HTMLButtonElement>(
				'[role="option"][aria-selected="true"]:enabled',
			) ??
			list.value?.querySelector<HTMLButtonElement>('[role="option"]:enabled'))
	target?.focus()
})
</script>

<template>
	<div ref="list" class="ui-option-list">
		<div v-if="showSearch" class="ui-option-list__search">
			<UiInput
				list-search
				icon="search"
				v-model="query"
				placeholder="Найти…"
				aria-label="Найти"
				@keydown.enter.prevent="pickFirst"
			/>
		</div>

		<div role="listbox" class="ui-option-list__options">
			<template v-for="(group, i) in found" :key="i">
				<div v-if="group.title" class="ui-option-list__group">
					{{ group.title }}
				</div>
				<button
					v-for="o in group.options"
					:key="o.value"
					class="ui-option-list__option"
					v-bind="preview(o.resource)"
					:class="{ 'ui-option-list__option--on': o.value === selected }"
					type="button"
					role="option"
					:aria-selected="o.value === selected"
					:disabled="o.disabled"
					@click="emit('select', o.value)"
				>
					<UiIcon v-if="o.icon" :name="o.icon" :size="18" first-line />
					<span class="ui-option-list__text">
						<span data-card-label>{{ o.label }}</span>
						<UiCounter
							v-if="o.counter"
							v-bind="o.counter"
							class="option-counter"
						/>
						<small v-else-if="o.hint">{{ o.hint }}</small>
					</span>
					<span v-if="o.meta" class="ui-option-list__meta">{{ o.meta }}</span>
				</button>
			</template>

			<div v-if="!found.length" class="ui-option-list__empty">
				Ничего не нашлось
			</div>
		</div>
	</div>
</template>

<style scoped>
.option-counter {
	display: flex;
	--counter-font: var(--type-caption);
	--counter-width: 44px;
}
.ui-option-list {
	display: flex;
	flex-direction: column;
}

.ui-option-list__search {
	margin-bottom: 4px;
}

.ui-option-list__options {
	display: flex;
	flex-direction: column;
}

.ui-option-list__group {
	padding: 10px 10px 4px;
	font: 700 11px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.ui-option-list__option {
	display: flex;
	align-items: baseline;
	gap: 10px;
	padding: 8px 10px;
	text-align: left;
	font: var(--form-control-font);
	color: var(--text-strong);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.ui-option-list__option:has(> .ui-icon) {
	padding-block: 10px;
}

.ui-option-list__option:enabled:hover,
.ui-option-list__option:focus-visible {
	background: var(--surface-sunken);
}

.ui-option-list__option:disabled {
	color: var(--text-muted);
	cursor: default;
}

.ui-option-list__option--on {
	background: var(--accent-soft);
}

.ui-option-list__text {
	min-width: 0;
	overflow-wrap: anywhere;
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.ui-option-list__text small {
	font: var(--type-caption);
	color: var(--text-muted);
}

.ui-option-list__meta {
	margin-left: auto;
	font: 500 12px / 1 var(--font-mono);
	color: var(--text-muted);
}

.ui-option-list__empty {
	padding: 10px;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
