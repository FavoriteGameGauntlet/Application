<script setup lang="ts">
import { Temporal } from '@js-temporal/polyfill'
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import type {
	CatalogOption,
	JournalQuery,
	ResourceKind,
	ResourceRef,
} from '../../../api-facade/contracts'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiPopover from '../../../components/ui/UiPopover.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import { interfacePages } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useToastStore } from '../../../stores/toastStore'
import { startOfDayIso } from '../../../utils/calendar'
import { historyKindOptions } from '../../../utils/historyEvent'

const { user } = defineProps<{ user?: string }>()
const emit = defineEmits<{ change: [query: JournalQuery | null] }>()
const members = useMembersStore()
const resources = useResourcesStore()
const toast = useToastStore()
const empty = {
	user: '',
	resource: '' as ResourceRef['kind'] | '',
	id: '',
	event: '',
	from: '',
	to: '',
}
const filters = reactive({ ...empty, user: user ?? '' })
const open = ref(false)
const anchor = useTemplateRef<HTMLElement>('anchor')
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
async function toggleExtra() {
	open.value = !open.value
	if (open.value) {
		await nextTick()
		extra.value?.querySelector<HTMLElement>('select:enabled, input')?.focus()
	}
}
const extra = useTemplateRef<HTMLElement>('extra')
const users = computed(() =>
	members.users.map(({ login }) => ({
		value: login,
		label: members.nameOf(login),
	})),
)
const invalidDates = computed(() => !!filters.to && filters.from > filters.to)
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
	(): JournalQuery | null =>
		invalidDates.value
			? null
			: {
					user: filters.user || undefined,
					resource: filters.resource
						? {
								kind: filters.resource,
								id: filters.id ? Number(filters.id) : undefined,
							}
						: undefined,
					sourceEventKinds: filters.event ? [filters.event] : undefined,
					from: filters.from ? startOfDayIso(filters.from) : undefined,
					to: filters.to
						? startOfDayIso(
								Temporal.PlainDate.from(filters.to).add({ days: 1 }).toString(),
							)
						: undefined,
				},
	(query) => emit('change', query),
	{ immediate: true },
)
</script>
<template>
	<section
		class="filters"
		:aria-label="interfacePages.history.children.filters.label"
	>
		<UiSelect
			v-model="filters.user"
			label="Игрок"
			placeholder="Все игроки"
			:options="users"
			compact
		/>
		<UiSelect
			v-model="filters.resource"
			label="Ресурс"
			placeholder="Все ресурсы"
			:options="resourceOptions"
			compact
		/>
		<UiSelect
			v-model="filters.event"
			label="Вид события"
			placeholder="Все события"
			:options="historyKindOptions"
			compact
		/>
		<span ref="anchor">
			<UiButton
				icon="sliders-horizontal"
				variant="outline"
				:aria-expanded="open"
				@click="toggleExtra"
				>Ещё фильтры
				<span v-if="filters.id || filters.from || filters.to">{{
					[filters.id, filters.from, filters.to].filter(Boolean).length
				}}</span></UiButton
			>
		</span>
		<UiButton
			variant="ghost"
			:disabled="!changed"
			@click="Object.assign(filters, empty)"
			>Сбросить</UiButton
		>
		<UiPopover :open :anchor :min-width="340" @close="open = false">
			<div
				ref="extra"
				class="filters__extra"
				@keydown.up.stop
				@keydown.down.stop
			>
				<UiSelect
					v-model="filters.id"
					label="Название ресурса"
					placeholder="Все названия"
					:options="names"
					:disabled="!filters.resource"
					compact
				/>
				<div class="filters__dates">
					<UiInput
						v-model="filters.from"
						type="date"
						label="С даты"
						:max="filters.to || undefined"
						compact
					/>
					<UiInput
						v-model="filters.to"
						type="date"
						label="По дату"
						:min="filters.from || undefined"
						:invalid="invalidDates"
						compact
					/>
				</div>
				<span v-if="invalidDates" role="alert"
					>Конец периода раньше начала</span
				>
			</div>
		</UiPopover>
	</section>
</template>
<style scoped>
.filters {
	display: grid;
	grid-template-columns:
		minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr)
		auto auto;
	align-items: end;
	gap: var(--space-3);
	padding: var(--space-4);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.filters__extra {
	display: grid;
	gap: var(--space-4);
	padding: var(--space-3);
}
.filters__dates {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: var(--space-3);
}
[role='alert'] {
	color: var(--danger-text);
	font: var(--type-body-sm);
}
@container (max-width: 760px) {
	.filters {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
}
</style>
