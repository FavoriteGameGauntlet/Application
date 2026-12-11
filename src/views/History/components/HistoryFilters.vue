<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import {
	computed,
	nextTick,
	reactive,
	ref,
	useId,
	useTemplateRef,
	watch,
} from 'vue'
import type {
	CatalogOption,
	JournalQuery,
	ResourceKind,
	ResourceRef,
} from '../../../api-facade/contracts'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiPopover from '../../../components/ui/UiPopover.vue'
import { interfacePages } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import { splitPeriod, startOfDayIso } from '../../../utils/calendar'
import { historyKindGroups } from '../../../utils/historyEvent'
import UiDateRange from '../../../components/ui/UiDateRange.vue'

const { user } = defineProps<{ user?: string }>()
const emit = defineEmits<{ change: [query: JournalQuery] }>()
const members = useMembersStore()
const resources = useResourcesStore()
const toast = useToastStore()
const empty = {
	user: '',
	resource: '' as ResourceRef['kind'] | '',
	id: '',
	event: '',
	period: '',
}
const filters = reactive({ ...empty, user: user ?? '' })
const open = ref(false)
const anchor = ref<HTMLButtonElement | null>(null)
const extraLabelId = useId()
const resetLabelId = useId()
function withAll(label: string, options: { value: string; label: string }[]) {
	return [{ value: '', label }, ...options]
}
const eventGroups = [
	{ options: [{ value: '', label: 'Все события' }] },
	...historyKindGroups,
]
const resourceOptions = [
	{ value: 'points', label: 'Очки' },
	{ value: 'item', label: 'Предметы' },
	{ value: 'perk', label: 'Перки' },
	{ value: 'effect', label: 'Эффекты' },
]
const catalogKinds = {
	item: 'items',
	perk: 'perks',
	effect: 'effects',
} as const satisfies Record<string, ResourceKind>
const catalog = ref<CatalogOption[]>([])
const names = computed(() =>
	(filters.resource === 'points' ? resources.pointTypes : catalog.value).map(
		({ id, name }) => ({ value: String(id), label: name }),
	),
)
async function toggleExtra(event: MouseEvent) {
	anchor.value = event.currentTarget as HTMLButtonElement
	open.value = !open.value
	if (open.value) {
		await nextTick()
		extra.value
			?.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')
			?.focus()
	}
}
const extra = useTemplateRef<HTMLElement>('extra')
const users = computed(() =>
	members.users.map(({ login }) => ({
		value: login,
		label: members.nameOf(login),
	})),
)
const period = computed(() => splitPeriod(filters.period, true))
const hasExtraFilters = computed(() =>
	Boolean(filters.resource || filters.id || filters.period),
)
const changed = computed(() => Object.values(filters).some(Boolean))
watch(
	() => user,
	(value) => {
		filters.user = value ?? ''
	},
)
watch(
	() => filters.resource,
	async (kind, _, onCleanup) => {
		filters.id = ''
		catalog.value = []
		if (!kind || kind === 'points') return
		let active = true
		onCleanup(() => {
			active = false
		})
		try {
			const entries = await resources.loadCatalog(catalogKinds[kind])
			if (active) catalog.value = entries
		} catch (e) {
			if (active) toast.error(e)
		}
	},
	{ flush: 'sync' },
)
watch(
	(): JournalQuery => ({
		user: filters.user || undefined,
		resource: filters.resource
			? {
					kind: filters.resource,
					id: filters.id ? Number(filters.id) : undefined,
				}
			: undefined,
		sourceEventKinds: filters.event ? [filters.event] : undefined,
		from: period.value?.start ? startOfDayIso(period.value.start) : undefined,
		to: period.value?.end
			? startOfDayIso(
					Temporal.PlainDate.from(period.value.end).add({ days: 1 }).toString(),
				)
			: undefined,
	}),
	(query) => emit('change', query),
	{ immediate: true },
)
</script>
<template>
	<section
		class="filters"
		:aria-label="interfacePages.history.children.filters.label"
	>
		<UiPicker
			v-model="filters.user"
			label="Игрок"
			:options="withAll('Все игроки', users)"
		/>
		<UiPicker
			v-model="filters.event"
			label="Вид события"
			:groups="eventGroups"
		/>
		<div class="filters__actions">
			<span class="filters__action">
				<UiIconButton
					type="button"
					icon="sliders-horizontal"
					variant="outline"
					:class="{ filters__applied: hasExtraFilters }"
					:aria-labelledby="extraLabelId"
					:aria-description="
						hasExtraFilters
							? 'Есть применённые дополнительные фильтры'
							: undefined
					"
					:aria-expanded="open"
					@click="toggleExtra"
				/>
				<span :id="extraLabelId" class="filters__tooltip" aria-hidden="true"
					>Дополнительные фильтры</span
				>
			</span>
			<span class="filters__action">
				<UiIconButton
					type="button"
					icon="rotate-ccw"
					:aria-labelledby="resetLabelId"
					:disabled="!changed"
					@click="Object.assign(filters, empty)"
				/>
				<span :id="resetLabelId" class="filters__tooltip" aria-hidden="true"
					>Сбросить фильтры</span
				>
			</span>
		</div>
		<UiPopover :open :anchor :min-width="340" @close="open = false">
			<div
				ref="extra"
				class="filters__extra"
				@keydown.up.stop
				@keydown.down.stop
			>
				<UiPicker
					v-model="filters.resource"
					label="Ресурс"
					:options="withAll('Все ресурсы', resourceOptions)"
				/>
				<UiPicker
					v-model="filters.id"
					label="Название ресурса"
					:options="withAll('Все названия', names)"
					:disabled="!filters.resource"
				/>
				<UiDateRange v-model="filters.period" label="Период" allow-open-ends />
			</div>
		</UiPopover>
	</section>
</template>
<style scoped>
.filters {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 224px)) 1fr;
	align-items: end;
	gap: var(--space-3);
	padding: var(--space-4);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.filters__actions {
	display: flex;
	gap: var(--space-2);
}
.filters__action {
	position: relative;
	display: inline-flex;
}
.filters__applied {
	position: relative;
}
.filters__applied::after {
	content: '';
	position: absolute;
	inset-block-start: var(--space-1);
	inset-inline-end: var(--space-1);
	width: var(--space-2);
	height: var(--space-2);
	border: 1px solid var(--text-strong);
	border-radius: 50%;
	background: var(--accent);
	pointer-events: none;
}
.filters__tooltip {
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
.filters__action:hover .filters__tooltip,
.filters__action:has(:focus-visible) .filters__tooltip {
	display: block;
}
.filters__extra {
	display: grid;
	gap: var(--space-4);
	padding: var(--space-3);
}
@container (max-width: 680px) {
	.filters {
		grid-template-columns: repeat(2, minmax(0, 224px));
	}
	.filters__actions {
		grid-column: 1 / -1;
	}
}
</style>
