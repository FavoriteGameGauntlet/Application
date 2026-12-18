<script setup lang="ts">
import { changeText } from '../../../utils/formatResource'
import UiChange from '../../../components/ui/UiChange.vue'
import { useResourceCard } from '../../../composables/useResourceCard'
import { computed, reactive, ref, watch } from 'vue'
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
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import AdminList from './AdminList.vue'
import { column } from './sort'

const { trigger } = useResourceCard()

const { active } = defineProps<{ active: boolean }>()
const store = useAdminWheelStore()
const session = useSessionStore()
const resources = useResourcesStore()
const places = interfacePages['admin-wheel'].children
const changes = computed(() => store.kind === 'changes')
const queries = reactive({ changes: '', games: '' })
const editing = ref<{ group?: WheelCatalogGroup }>()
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
	const q = queries[store.kind].trim().toLowerCase()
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
	if (!name.toLowerCase().includes(queries[store.kind].trim().toLowerCase()))
		queries[store.kind] = ''
	editing.value = undefined
}
async function remove() {
	if (!removal.value || removal.value.system || disabled.value) return
	if (await store.removeGroup(removal.value)) removal.value = undefined
}
watch([() => active, () => store.kind, () => session.isReadOnly], () => {
	editing.value = undefined
	removal.value = undefined
})
</script>
<template>
	<template v-if="active">
		<AdminList
			embedded
			:key="store.kind"
			:location="changes ? places.changeGroups : places.gameGroups"
			motif="wheel"
			:title="changes ? places.changeGroups.label : places.gameGroups.label"
			:class="['groups', store.kind]"
			v-model:query="queries[store.kind]"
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
			<template #default="{ sorted }">
				<UiRowMenu
					v-for="group in sorted"
					:key="group.id"
					show-trigger
					class="row"
					role="row"
					:label="'Действия с группой «' + group.name + '»'"
					:items="menu(group)"
					:disabled-reason="disabled"
				>
					<span role="cell" class="primary">{{ group.name }}</span>
					<div v-if="changes" role="cell" class="table-cell-list">
						<span v-if="!group.cost.length">Бесплатно</span>
						<UiChange
							v-for="(cost, i) in costs(group)"
							v-bind="trigger(cost.resource)"
							:key="i"
							:change="cost"
						/>
					</div>
					<span role="cell">{{ repeatLabel(group) }}</span>
					<span class="num" role="cell">{{ entryCount(group) ?? '—' }}</span>
				</UiRowMenu>
			</template>
		</AdminList>
		<FormDialog
			:location="editing?.group ? places.editGroup : places.addGroup"
			:open="!!editing"
			:submit-label="editing?.group ? 'Сохранить' : 'Создать'"
			:width="changes ? 620 : 560"
			:sections
			:initial
			:busy="store.busy"
			@close="editing = undefined"
			@save="save"
		/>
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
</template>
<style scoped>
.groups {
	--row-width: 670px;
}

.groups.changes {
	--columns: minmax(180px, 1.35fr) minmax(160px, 1fr) minmax(130px, 0.62fr) 92px;
}
.groups.games {
	--columns: minmax(180px, 2.35fr) minmax(130px, 0.62fr) 92px;
}
</style>
