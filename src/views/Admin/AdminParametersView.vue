<script setup lang="ts">
import { usePageState } from '../../composables/usePageState'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { interfacePages as pages } from '../../interface/application'
import type { SystemParameter } from '../../api-facade/contracts'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import { motifs } from './components/headers'
import FilterPanel from '../../components/FilterPanel.vue'
import UiInlineEdit from '../../components/ui/UiInlineEdit.vue'

import UiSwitch from '../../components/ui/UiSwitch.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiScrollTable from '../../components/ui/UiScrollTable.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import UiTableHeader from '../../components/ui/UiTableHeader.vue'
import { useParametersStore } from '../../stores/parametersStore'
import { useToastStore } from '../../stores/toastStore'
import { checkParameterValue } from '../../utils/systemParameter'
const page = pages['admin-parameters']
const store = useParametersStore()
const overrides = usePageState('overrides', '')
const query = usePageState('query', ''),
	group = usePageState('group', ''),
	draft = ref(''),
	editing = ref<string>(),
	busy = ref(false)
const scroll = useTemplateRef<InstanceType<typeof UiScrollTable>>('scroll')
const options = computed(() => [
	{ label: 'Все', value: '' },
	...Array.from(new Set(store.parameters.map((p) => p.group)), (value) => ({
		value,
		label: value,
	})),
])
watch(
	options,
	(items) => {
		if (group.value && !items.some((o) => o.value === group.value))
			group.value = ''
	},
	{ immediate: true },
)
const groups = computed(() => {
	const q = query.value.trim().toLocaleLowerCase()
	const result = new Map<string, SystemParameter[]>()
	for (const p of store.parameters) {
		if (overrides.value && p.isDefault !== (overrides.value === 'default'))
			continue
		if (group.value && p.group !== group.value) continue
		if (
			q &&
			![p.group, p.name, p.description].some((s) =>
				s.toLocaleLowerCase().includes(q),
			)
		)
			continue
		const rows = result.get(p.group)
		if (rows) rows.push(p)
		else result.set(p.group, [p])
	}
	return Array.from(result, ([name, rows]) => ({
		name,
		rows: rows.map((p) => ({ p, menu: menuOf(p) })),
	}))
})
const count = computed(() =>
	groups.value.reduce((sum, g) => sum + g.rows.length, 0),
)
watch([query, group, overrides], () => {
	editing.value = undefined
	scroll.value?.scrollToTop()
})
function clear() {
	group.value = ''
	overrides.value = ''
}
const show = (p: SystemParameter, v: string | null) =>
	v === null
		? 'Без ограничения'
		: p.type === 'bool'
			? v === 'true'
				? 'Да'
				: 'Нет'
			: v
function edit(p: SystemParameter) {
	editing.value = p.code
	draft.value = p.value ?? ''
}
function menuOf(p: SystemParameter): RowMenuItems {
	return [
		{
			label: 'Изменить',
			icon: 'pencil',
			disabledReason:
				p.type === 'bool' ? 'Используйте переключатель в строке' : undefined,
			select: () => edit(p),
		},
		{
			label: 'Вернуть по умолчанию',
			icon: 'rotate-ccw',
			disabledReason: p.isDefault
				? 'Уже используется значение по умолчанию'
				: undefined,
			select: () => change(p, null, true),
		},
	]
}
async function close(code: string) {
	editing.value = undefined
	await nextTick()
	document
		.getElementById('parameter-' + code)
		?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
		?.focus({ preventScroll: true })
}
const problem = computed(() => {
	const p = store.parameters.find((p) => p.code === editing.value)
	return p ? checkParameterValue(p, draft.value.trim()) : undefined
})
async function change(p: SystemParameter, value: string | null, reset = false) {
	if (busy.value) return
	busy.value = true
	let saved: boolean
	try {
		saved = reset ? await store.reset(p) : await store.save(p, value)
	} finally {
		busy.value = false
	}
	if (saved && editing.value === p.code) await close(p.code)
}
function submit(p: SystemParameter) {
	if (!problem.value)
		void change(
			p,
			draft.value.trim() ? BigInt(draft.value.trim()).toString() : null,
		)
}
onMounted(() => store.load().catch((e) => useToastStore().error(e)))
</script>
<template>
	<div class="parameters">
		<UiPageHeader :location="page" :motif="motifs.manual" />
		<FilterPanel
			v-model:query="query"
			:filters-active="!!group || !!overrides"
			@reset="clear"
			:aria-label="page.children.filters.label"
		>
			<UiPicker v-model="group" :active="!!group" label="Группа" :options />
			<UiPicker
				v-model="overrides"
				:active="!!overrides"
				label="Настройка"
				:options="[
					{ value: '', label: 'Все' },
					{ value: 'default', label: 'По умолчанию' },
					{ value: 'custom', label: 'Изменённые' },
				]"
			/>
		</FilterPanel>
		<UiScrollTable
			ref="scroll"
			:label="page.children.list.label"
			rows-label="Строки параметров"
		>
			<template #header>
				<UiTableHeader
					:title="page.children.list.label"
					:count
					live-count
					count-label="Количество параметров"
				/>
			</template>
			<div class="row row--head" role="row">
				<span role="columnheader">{{ page.children.entry.title }}</span
				><span role="columnheader">Значение</span>
			</div>
			<template v-for="g in groups" :key="g.name">
				<div class="group" role="row">
					<span role="rowheader" aria-colspan="2">{{ g.name }}</span>
				</div>
				<UiRowMenu
					v-for="{ p, menu } in g.rows"
					:id="'parameter-' + p.code"
					:key="p.code"
					class="row"
					:class="{ editing: editing === p.code }"
					role="row"
					:items="menu"
					:label="'Действия с параметром: ' + p.name"
					:disabled-reason="
						busy
							? 'Сохранение параметра'
							: editing === p.code
								? 'Завершите редактирование'
								: undefined
					"
				>
					<div
						class="name"
						role="cell"
						:title="p.description || undefined"
						:aria-description="p.description || undefined"
					>
						{{ p.name }}
						<UiBadge v-if="!p.isDefault" tone="accent">изменено</UiBadge>
					</div>
					<div class="value" role="cell">
						<UiSwitch
							v-if="p.type === 'bool'"
							:model-value="p.value === 'true'"
							:label="show(p, p.value)"
							:control-label="p.name"
							:disabled="busy"
							@update:model-value="(v) => change(p, String(v))"
						/>
						<UiInlineEdit
							v-else-if="editing === p.code"
							v-model="draft"
							:label="p.name"
							:placeholder="p.allowsNull ? 'Без ограничения' : undefined"
							numeric
							:invalid="!!problem"
							:problem
							:busy
							@save="submit(p)"
							@cancel="close(p.code)"
						/>
						<span v-else>{{ show(p, p.value) }}</span>
						<small v-if="!p.isDefault && editing !== p.code"
							>По умолчанию: {{ show(p, p.defaultValue) }}</small
						>
					</div></UiRowMenu
				></template
			>
			<div v-if="!count" class="empty" role="row">
				<span role="cell">{{
					store.parameters.length ? 'Ничего не найдено.' : 'Параметров нет.'
				}}</span>
			</div>
		</UiScrollTable>
	</div>
</template>
<style scoped>
.parameters :deep(.filter-panel) {
	--filter-field-width: clamp(165px, 21cqw, 224px);
}
.parameters {
	display: flex;
	flex-direction: column;
	min-height: 0;
	min-width: 0;
	flex: 1;
	gap: var(--space-4);
	container-type: inline-size;
}
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) clamp(170px, 32%, 304px);
	gap: 12px;
	align-items: center;
	padding: 12px 60px 12px 16px;
	border-bottom: 1px solid var(--border-subtle);
}
.row:not(.row--head) {
	min-height: 62px;
}
.group {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	background: var(--surface-sunken);
}
.group {
	padding: 8px 16px;
}
.name {
	display: flex;
	align-items: center;
	gap: 8px;
	font: 600 15px/1.45 var(--font-body);
	flex-wrap: wrap;
}
.empty {
	font: var(--type-body-sm);
	color: var(--text-muted);
	padding: 20px;
	text-align: center;
}
.value {
	min-width: 0;
	font: var(--type-body-sm);
}
small {
	display: block;
	color: var(--text-muted);
	font: var(--type-caption);
}
@container (max-width:650px) {
	.editing .value {
		grid-column: 1/-1;
	}
	.row {
		grid-template-columns: minmax(0, 1fr) minmax(110px, 29%);
	}
}
</style>
