<script lang="ts">
export type SortControl = {
	key: string
	descending: boolean
	options: { value: string; label: string }[]
	select: (key: string) => void
	toggleDirection: () => void
}
</script>

<script setup lang="ts">
import { nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiPopover from './ui/UiPopover.vue'
import UiPicker from './ui/UiPicker.vue'
import UiInput from './ui/UiInput.vue'

const {
	searchLabel,
	searchDisabled,
	filtersActive = undefined,
} = defineProps<{
	sort?: SortControl
	extraActive?: boolean
	filtersActive?: boolean
	searchLabel?: string
	searchDisabled?: boolean
}>()
defineEmits<{ reset: [] }>()
const extraOpen = ref(false)
const anchor = ref<HTMLButtonElement | null>(null)
const extraLabelId = useId()
async function toggleExtra(event: MouseEvent) {
	anchor.value = event.currentTarget as HTMLButtonElement
	extraOpen.value = !extraOpen.value
	if (extraOpen.value) {
		await nextTick()
		extra.value
			?.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')
			?.focus()
	}
}
const extra = useTemplateRef<HTMLElement>('extra')

const resetLabelId = useId()
const query = defineModel<string>('query')
const panel = useTemplateRef('panel')
const search = useTemplateRef('search')
const toggle = useTemplateRef('toggle')
const compact = ref(false)
const expanded = ref(false)

function focusInput() {
	search.value?.querySelector('input')?.focus({ preventScroll: true })
}

// The reserved space stays in the layout even when the input covers the filters.
watch(search, (slot, _, onCleanup) => {
	const container = panel.value
	if (!slot || !container) return
	const observer = new ResizeObserver((entries) => {
		const space = entries.find((entry) => entry.target === slot)
		if (space) compact.value = space.contentRect.width < 180
		// Results can change the width of the game summary while the player types.
		if (expanded.value && !entries.some((entry) => entry.target === container))
			return
		if (!compact.value) {
			expanded.value = false
			if (document.activeElement === toggle.value?.$el)
				void nextTick(focusInput)
		} else if (!toggle.value && slot.contains(document.activeElement)) {
			expanded.value = true
		}
	})
	observer.observe(slot)
	observer.observe(container)
	onCleanup(() => observer.disconnect())
})

watch(expanded, (open, _, onCleanup) => {
	if (!open) return
	function closeOutside(event: Event) {
		if (!panel.value?.contains(event.target as Node)) expanded.value = false
	}
	document.addEventListener('pointerdown', closeOutside, true)
	document.addEventListener('focusin', closeOutside, true)
	onCleanup(() => {
		document.removeEventListener('pointerdown', closeOutside, true)
		document.removeEventListener('focusin', closeOutside, true)
	})
})

async function toggleSearch() {
	expanded.value = !expanded.value
	await nextTick()
	if (expanded.value || !compact.value) focusInput()
	else toggle.value?.$el.focus({ preventScroll: true })
}

function onSearchKey(event: KeyboardEvent) {
	if (event.isComposing || event.defaultPrevented) return
	if (expanded.value) {
		event.preventDefault()
		void toggleSearch()
	} else if (!compact.value && event.key === 'Escape') {
		event.preventDefault()
		query.value = ''
	}
}
</script>

<template>
	<section ref="panel" class="filter-panel">
		<div class="filter-panel__bar" :class="{ expanded }">
			<div
				v-if="
					$slots.default ||
					sort ||
					$slots.extra ||
					$slots.actions ||
					filtersActive !== undefined
				"
				class="filter-panel__controls"
				:inert="expanded"
			>
				<div v-if="$slots.default || sort" class="filter-panel__fields">
					<slot />
					<div v-if="sort" class="sort">
						<UiPicker
							label="Сортировка"
							:model-value="sort.key"
							:active="!!sort.key"
							:options="sort.options"
							:panel-width="220"
							@update:model-value="sort.select"
						/>
						<UiIconButton
							v-if="sort.key"
							:icon="sort.descending ? 'chevron-down' : 'chevron-up'"
							:label="sort.descending ? 'По убыванию' : 'По возрастанию'"
							@click="sort.toggleDirection()"
						/>
					</div>
				</div>
				<div
					v-if="$slots.extra || $slots.actions || filtersActive !== undefined"
					class="filter-panel__actions"
				>
					<slot name="actions" />
					<template v-if="$slots.extra">
						<span class="filters__action">
							<UiIconButton
								type="button"
								icon="sliders-horizontal"
								:aria-labelledby="extraLabelId"
								:aria-description="
									extraActive
										? 'Есть применённые дополнительные фильтры'
										: undefined
								"
								:aria-expanded="extraOpen"
								@click="toggleExtra"
							/>
							<span
								v-if="extraActive"
								class="attention-dot"
								aria-hidden="true"
							></span>
							<span
								:id="extraLabelId"
								class="filters__tooltip"
								aria-hidden="true"
								>Дополнительные фильтры</span
							>
						</span>
						<UiPopover
							:open="extraOpen"
							:anchor
							:min-width="340"
							@close="extraOpen = false"
						>
							<div
								ref="extra"
								class="filters__extra"
								@keydown.up.stop
								@keydown.down.stop
							>
								<slot name="extra" />
							</div>
						</UiPopover>
					</template>
					<span v-if="filtersActive !== undefined" class="filters__action">
						<UiIconButton
							type="button"
							icon="rotate-ccw"
							:aria-labelledby="resetLabelId"
							:disabled="!filtersActive"
							@click="$emit('reset')"
						/>
						<span :id="resetLabelId" class="filters__tooltip" aria-hidden="true"
							>Сбросить фильтры</span
						>
					</span>
				</div>
			</div>
			<div
				v-if="query !== undefined"
				ref="search"
				class="filter-panel__search"
				@keydown.esc="onSearchKey"
			>
				<div v-if="!compact || expanded" class="filter-panel__input">
					<UiInput
						v-model="query"
						compact
						icon="search"
						clear-search
						@keydown.enter="onSearchKey"
						label="Поиск"
						:aria-label="searchLabel"
						:disabled="searchDisabled"
					/>
				</div>
				<span v-if="compact || expanded" class="filters__action">
					<UiIconButton
						ref="toggle"
						type="button"
						:icon="expanded ? 'arrow-left' : 'search'"
						:label="
							expanded
								? 'Вернуться к фильтрам'
								: query
									? 'Поиск «' + query + '»'
									: searchLabel || 'Поиск'
						"
						:variant="query && !expanded ? 'secondary' : 'ghost'"
						:aria-expanded="expanded"
						:disabled="searchDisabled && !expanded"
						@click="toggleSearch"
					/>
					<span
						v-if="query && !expanded"
						class="attention-dot"
						aria-hidden="true"
					></span>
				</span>
			</div>
		</div>
	</section>
</template>

<style scoped>
.filter-panel {
	gap: var(--space-3);
	padding: var(--space-4) var(--list-panel-inset);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.filter-panel__bar,
.filter-panel__controls {
	display: flex;
	align-items: flex-end;
	gap: inherit;
}
.filter-panel__bar {
	position: relative;
}
.filter-panel__controls {
	min-width: 0;
	flex-wrap: wrap;
}
.expanded .filter-panel__controls {
	visibility: hidden;
}
.filter-panel__fields {
	display: contents;
}
.filter-panel__fields > :deep(*) {
	width: var(--filter-field-width, 224px);
	max-width: 100%;
}
.sort {
	display: flex;
	align-items: flex-end;
	gap: 4px;
	width: var(--filter-field-width, 210px);
}
.sort > .ui-picker-field {
	flex: 1;
	min-width: 0;
}
.filter-panel__actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	min-height: var(--form-control-height);
	gap: var(--space-2);
}
.filter-panel__actions:only-child,
.filter-panel__bar:has(.filter-panel__search) {
	min-height: calc(
		var(--form-label-size) + var(--form-label-gap) + var(--form-control-height)
	);
}
.filter-panel__search {
	display: flex;
	justify-content: flex-end;
	flex: 1 0 var(--form-control-height);
	min-width: 0;
	max-width: var(--list-search-width);
	margin-inline-start: auto;
}
.filter-panel__input {
	flex: 1;
	min-width: 0;
}
.expanded .filter-panel__input {
	position: absolute;
	inset-inline: 0 calc(var(--form-control-height) + var(--space-3));
	bottom: 0;
}
.filter-panel :deep(.filters__action) {
	position: relative;
	display: inline-flex;
}
.filter-panel :deep(.filters__tooltip) {
	display: none;
	position: absolute;
	z-index: 1;
	inset-inline-end: 0;
	bottom: calc(100% + var(--space-1));
	padding: var(--space-1) var(--space-2);
	color: var(--text-on-floating);
	background: var(--surface-floating);
	border-radius: var(--radius-sm);
	font: var(--type-caption);
	white-space: nowrap;
	pointer-events: none;
}
.filter-panel :deep(.filters__action:hover .filters__tooltip),
.filter-panel :deep(.filters__action:has(:focus-visible) .filters__tooltip) {
	display: block;
}
.filters__action .attention-dot {
	top: var(--space-1);
	right: var(--space-1);
}
.filters__extra {
	display: grid;
	gap: var(--space-4);
	padding: var(--space-3);
}
</style>
