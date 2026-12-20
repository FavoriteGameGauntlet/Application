<script setup lang="ts">
import { useEditorTarget } from '../../composables/useEditorDraft'
import { usePageState } from '../../composables/usePageState'
import { computed, watch } from 'vue'
import { interfacePages as pages } from '../../interface/application'
import type { SystemParameter } from '../../api-facade/contracts'
import UiInlineEdit from '../../components/ui/UiInlineEdit.vue'
import UiSwitch from '../../components/ui/UiSwitch.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import type { RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { useParametersStore } from '../../stores/parametersStore'
import { checkParameterValue } from '../../utils/systemParameter'
import AdminList from './components/AdminList.vue'
import { useAdminRows } from './components/useAdminRows'
import { column } from './components/sort'
const page = pages['admin-parameters']
const store = useParametersStore()
const overrides = usePageState('overrides', '')
const query = usePageState('query', '')
const group = usePageState('group', '')
const draft = usePageState('parameterValue', '')
const editing = useEditorTarget<string>()
const busy = usePageState('saving', false)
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
const rows = computed(() => {
	const q = query.value.trim().toLocaleLowerCase()
	const filtered = store.parameters.filter(
		(p) =>
			(!overrides.value || p.isDefault === (overrides.value === 'default')) &&
			(!group.value || group.value === p.group) &&
			[p.group, p.name, p.description].some((v) =>
				v.toLocaleLowerCase().includes(q),
			),
	)
	const grouped = new Map<string, SystemParameter[]>()
	for (const row of filtered) {
		const items = grouped.get(row.group)
		if (items) items.push(row)
		else grouped.set(row.group, [row])
	}
	return Array.from(grouped.values()).flat()
})
const col = column<SystemParameter>
const groupOf = (p: SystemParameter) => p.group
const columns = [col('Группа', groupOf), col('Название', (p) => p.name)]
const savedId = usePageState<number | string>('saved')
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
	if (saved) {
		savedId.value = p.code
		editing.value = undefined
	}
}
function submit(p: SystemParameter) {
	if (problem.value) return
	const value = draft.value.trim()
	void change(
		p,
		p.type === 'bool' ? value : value ? BigInt(value).toString() : null,
	)
}

const { loadingRows, failedRows, loadRows } = useAdminRows(store.load)
void loadRows()
</script>

<template>
	<AdminList
		:location="page"
		:title="page.children.list.label"
		motif="params"
		v-model:query="query"
		:rows
		:identify="(p) => p.code"
		:inline-edit-id="editing"
		:name="(p) => p.name"
		:group="groupOf"
		:summary="(p) => show(p, p.value)"
		summary-below
		:menu="menuOf"
		:columns
		:filters="[group, overrides]"
		@clear="clear"
		no-add
		:disabled-reason="busy ? 'Сохранение параметра' : undefined"
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить параметры.' : undefined"
		@retry="loadRows"
		empty="Параметров нет."
	>
		<template #fields>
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
		</template>
		<template #heading="{ row: p }">
			<div class="parameter-heading">
				<span class="parameter-group">{{ p.group }}</span>
				<h2>{{ p.name }}</h2>
			</div>
		</template>
		<template #default="{ row: p }">
			<p>{{ p.description }}</p>
			<h3>Значение</h3>
			<UiInlineEdit
				v-if="editing === p.code"
				v-model="draft"
				:label="p.name"
				:placeholder="p.allowsNull ? 'Без ограничения' : undefined"
				numeric
				:invalid="!!problem"
				:problem
				:busy
				@save="submit(p)"
				@cancel="editing = undefined"
			>
				<template v-if="p.type === 'bool'" #field>
					<UiSwitch
						class="parameter-switch"
						auto-focus
						:model-value="draft === 'true'"
						:label="show(p, draft)"
						:control-label="p.name"
						:disabled="busy"
						@update:model-value="(v) => (draft = String(v))"
					/>
				</template>
			</UiInlineEdit>
			<template v-else>{{ show(p, p.value) }}</template>
			<h3>По умолчанию</h3>
			{{ show(p, p.defaultValue) }}
		</template>
	</AdminList>
</template>
<style scoped>
.parameter-switch {
	font: inherit;
	align-items: center;
	align-self: center;
	min-width: var(--space-20);
}
.parameter-heading {
	flex: 1 1 160px;
	min-width: 0;
}
.parameter-group {
	display: block;
	margin-bottom: var(--space-1);
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}
h2 {
	font: var(--type-h3);
	margin: 0;
}
</style>
