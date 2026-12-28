<script setup lang="ts">
import { compareNames } from '../../../utils/alphabetical'
import { useEditorTarget } from '../../../composables/useEditorDraft'
import { usePageState } from '../../../composables/usePageState'
import { changeText } from '../../../utils/formatResource'
import UiChange from '../../../components/ui/UiChange.vue'
import { computed, ref } from 'vue'
import { useAdminWheelStore } from '../../../stores/adminWheelStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { interfacePages } from '../../../interface/application'
import { nameField } from '../../../components/formDialog'
import {
	changeRowsToForm,
	parseCostRows,
	problemOf,
	parsedRows,
} from '../../../utils/formRows'
import { price, repeatLabel } from '../../../components/catalogDetails'
import type { WheelCatalogGroup } from '../../../api-facade/contracts'
import type {
	FormSection,
	FormValues,
	FormRow,
} from '../../../components/formDialog'
import FormDialog from '../../../components/FormDialog.vue'
import ConfirmDialog from '../../../components/ConfirmDialog.vue'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
import AdminList from './AdminList.vue'
import { column } from './sort'

const store = useAdminWheelStore()
const session = useSessionStore()
const resources = useResourcesStore()
const places = interfacePages['admin-wheel'].children
const changes = computed(() => store.kind === 'changes')
const query = usePageState('query', '')
const editing = useEditorTarget<{ group?: WheelCatalogGroup }>()
const removal = ref<WheelCatalogGroup>()

const disabled = computed(
	() =>
		session.readOnlyReason ??
		(store.busy || store.state ? 'Данные недоступны' : undefined),
)
const costs = (g: WheelCatalogGroup) => price(g, resources.pointTypes)
const entryCount = (g: WheelCatalogGroup) =>
	g.system ? undefined : g.entries.length
const col = column<WheelCatalogGroup>
const columns = computed(() => [
	col('Название', (g) => g.name),
	...(changes.value
		? [
				col(
					'Цена прокрута',
					(g) => costs(g).map(changeText).join(' ') || 'Бесплатно',
				),
			]
		: []),
	col('Повторы', (g) => (g.system ? undefined : repeatLabel(g))),
	col(changes.value ? 'Пунктов' : 'Игр', entryCount, true),
])
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return store.groups.filter((g) => !q || g.name.toLowerCase().includes(q))
})
function menu(g: WheelCatalogGroup): RowMenuItems | undefined {
	if (g.system) return
	return [
		{
			label: 'Изменить',
			icon: 'pencil',
			select: () => (editing.value = { group: g }),
		},
		{
			label: 'Удалить',
			icon: 'trash-2',
			danger: true,
			select: () => (removal.value = g),
		},
	]
}
const sections = computed<FormSection[]>(() => {
	const fields: FormSection[] = [
		{
			fields: [
				nameField,
				{
					key: 'repeat',
					type: 'check',
					label: changes.value
						? 'Не повторять применённые пункты'
						: 'Не повторять начатые игры',
				},
			],
		},
	]
	if (changes.value)
		fields.push({
			fields: [
				{
					key: 'cost',
					type: 'rows',
					label: 'Цена прокрута',
					variant: 'cost',
					addLabel: 'Ресурс',
					empty: 'Бесплатно',
					check: (v) => problemOf(parseCostRows(v.cost as FormRow[])),
				},
			],
		})
	return fields
})
const initial = computed(() => {
	const g = editing.value?.group
	return {
		name: g?.name ?? '',
		repeat: g?.noRepeat ?? false,
		cost: changeRowsToForm(
			(g?.cost ?? []).map((r) => ({
				kind: r.kind,
				targetId: r.id,
				amount: r.amount,
			})),
		),
	}
})
async function save(v: FormValues) {
	if (disabled.value || !editing.value || editing.value.group?.system) return
	const name = String(v.name).trim()
	const result = await store.saveGroup(
		editing.value.group,
		name,
		!!v.repeat,
		changes.value ? parsedRows(parseCostRows(v.cost as FormRow[])) : [],
	)
	if (!result.ok) {
		if (result.group) editing.value = { group: result.group }
		return
	}
	if (!name.toLowerCase().includes(query.value.trim().toLowerCase()))
		query.value = ''
	savedId.value = result.group?.id
	editing.value = undefined
}
async function remove() {
	if (!removal.value || removal.value.system || disabled.value) return
	if (await store.removeGroup(removal.value)) removal.value = undefined
}
const savedId = usePageState<number | string>('saved')
</script>

<template>
	<AdminList
		:editor-id="editing?.group?.id"
		:identify="(g) => g.id"
		:name="(g) => g.name"
		:summary="(g) => (g.system ? 'Системная' : String(g.entries.length))"
		:menu
		:disabled-reason="disabled"
		:location="changes ? places.changeGroups : places.gameGroups"
		motif="wheel"
		:title="changes ? places.changeGroups.label : places.gameGroups.label"
		:class="['groups', store.kind]"
		v-model:query="query"
		:rows
		:columns
		:busy="!!store.state"
		:error="
			store.state === 'error' ? 'Не удалось загрузить группы.' : undefined
		"
		:add-disabled-reason="disabled"
		@add="editing = {}"
		@retry="store.load()"
		empty="Групп пока нет."
	>
		<template #default="{ row: group }">
			<template v-if="changes">
				<h3>Цена прокрута</h3>
				<span v-if="!group.cost.length">Бесплатно</span>
				<div v-for="(change, i) in costs(group)" :key="i">
					<UiChange :change />
				</div>
			</template>
			<h3>Повторы</h3>
			{{ repeatLabel(group) }}
			<h3>{{ changes ? 'Пункты' : 'Игры' }}</h3>
			<span v-if="group.system">Список желаемого у каждого игрока свой</span>
			<span v-else-if="!group.entries.length">Группа пуста</span>
			<div
				v-for="entry in [...group.entries].sort(compareNames)"
				:key="entry.id"
			>
				{{ entry.name }}
			</div>
		</template>
		<template #editor v-if="editing">
			<FormDialog
				inline
				:location="editing?.group ? places.editGroup : places.addGroup"
				:open="!!editing"
				:submit-label="editing?.group ? 'Сохранить' : 'Создать'"
				:sections
				:initial
				:busy="store.busy"
				@close="editing = undefined"
				@save="save"
			/>
		</template>
	</AdminList>
	<ConfirmDialog
		:location="places.removeGroup"
		:title-resource="removal && { kind: 'group', group: removal }"
		:open="!!removal"
		:title="'Удалить группу «' + removal?.name + '»?'"
		:text="
			removal?.entries.length
				? 'Пропадут все ' +
					(changes ? 'пункты' : 'игры') +
					' группы (' +
					removal.entries.length +
					'). Уже выпавшие останутся в журнале.'
				: 'В группе нет ' + (changes ? 'пунктов.' : 'игр.')
		"
		:busy="store.busy"
		@close="removal = undefined"
		@confirm="remove"
	/>
</template>
