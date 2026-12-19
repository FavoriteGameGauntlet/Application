<script setup lang="ts">
import { useEditorTarget } from '../../composables/useEditorDraft'
import { usePageState } from '../../composables/usePageState'
import { useConditionList } from './components/useConditionList'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import ConditionCheck from './components/ConditionCheck.vue'
import AdminList from './components/AdminList.vue'
import { nameField } from '../../components/formDialog'
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref } from 'vue'
import type { Condition } from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import type {
	FormCheck,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import type { RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { RouteName } from '../../router/routeNames'
import { useConditionalGrantsStore } from '../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../stores/conditionsStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useToastStore } from '../../stores/toastStore'
import { conditionComparisons, modifiesPoint } from '../../utils/condition'

const sessionStore = useSessionStore()

const store = useConditionsStore()
const grants = useConditionalGrantsStore()
const resources = useResourcesStore()
const toast = useToastStore()
const {
	loading,
	query,
	scope,
	filterId,
	filterTag,
	clearCondition,
	clearFilters,
	perks,
	pointName,
	perkName,
	load,
	readOptions,
} = useConditionList(true)
const opening = ref(false)
const editing = useEditorTarget<{ condition?: Condition }>()
const removing = ref<Condition>()

const pointOptions = computed(() => {
	const granted = perks.value.filter((perk) => grants.grantForPerk(perk.id))
	return resources.pointTypes.map((p) => {
		const perk = granted.find((perk) => modifiesPoint(perk.modifiers, p.id))
		const conflict = perk
			? `Очки «${p.name}» меняет перк «${perk.name}» с автоматической выдачей`
			: undefined
		return {
			value: String(p.id),
			label: p.name,
			resource: { kind: 'points' as const, id: p.id },
			disabled: !!conflict,
			hint: conflict ?? (p.isShared ? 'Общие очки' : undefined),
		}
	})
})

const sections = computed<FormSection[]>(() => [
	{
		fields: [nameField],
	},
	{
		title: 'Проверка баланса',
		fields: [
			{
				key: 'pointTypeId',
				label: 'Очки',
				type: 'select',
				required: 'очки',
				options: pointOptions.value,
				check: (values) => {
					const point = pointOptions.value.find(
						(p) => p.value === values.pointTypeId,
					)
					if (!point) return { text: 'Нужно выбрать действующий тип очков' }
					if (point.disabled && point.hint) return { text: point.hint }
				},
			},
		],
	},
	{
		columns: '1.5fr 1fr',
		fields: [
			{
				key: 'comparison',
				label: 'Сравнение',
				type: 'select',
				required: 'сравнение',
				options: Object.entries(conditionComparisons).map(
					([value, { label, symbol }]) => ({
						value,
						label: `${label} (${symbol})`,
					}),
				),
			},
			{
				key: 'threshold',
				label: 'Порог',
				numeric: true,
				required: 'порог',
				check: (values) => {
					const text = String(values.threshold).trim().replace('−', '-')
					const value = Number(text)
					return /^-?\d+$/.test(text) &&
						Number.isInteger(value) &&
						value >= -2147483648 &&
						value <= 2147483647
						? undefined
						: {
								text: 'Порог должен быть целым числом от −2 147 483 648 до 2 147 483 647',
							}
				},
			},
		],
	},
])

const checks: FormCheck[] = [
	{
		fields: ['pointTypeId'],
		check: () => {
			if (!resources.pointTypes.length) return 'Сначала создайте тип очков'
			if (!pointOptions.value.some((p) => !p.disabled))
				return 'Нет доступных типов очков для условия'
		},
	},
]

const initial = computed<FormValues>(() => ({
	name: editing.value?.condition?.name ?? '',
	pointTypeId: String(editing.value?.condition?.pointTypeId ?? ''),
	comparison: editing.value?.condition?.comparison ?? 'gte',
	threshold: String(editing.value?.condition?.threshold ?? ''),
}))

const openEditor = async (condition?: Condition) => {
	if (opening.value || store.busy || loading.isLoading.value) return
	opening.value = true
	try {
		await readOptions()
		const current = condition && store.list.find((c) => c.id === condition.id)
		if (condition && !current) {
			toast.show('Условие удалено', condition.name, 'info')
			return
		}
		editing.value = { condition: current }
	} catch (e) {
		toast.error(e)
	} finally {
		opening.value = false
	}
}

const col = column<Condition>
const columns = [
	col('Условие', (c) => c.name),
	col('Тип очков', pointName),
	col('Порог', (c) => c.threshold, true),
	col('Выдачи', (c) => linkedGrants(c.id).length),
]
const filterOptions = computed(() => [
	...choices(),
	...resources.pointTypes.map((p) => ({
		value: String(p.id),
		label: p.name,
		resource: { kind: 'points' as const, id: p.id },
	})),
])
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return store.list.filter(
		(c) =>
			(!scope.value || String(c.pointTypeId) === scope.value) &&
			(!filterId.value || c.id === filterId.value) &&
			(!q ||
				c.name.toLowerCase().includes(q) ||
				linkedGrants(c.id).some((g) =>
					perkName(g.perkId).toLowerCase().includes(q),
				) ||
				pointName(c).toLowerCase().includes(q)),
	)
})

const linkedGrants = (id: number) =>
	grants.list.filter((g) => g.conditionId === id)

const menuOf = (condition: Condition): RowMenuItems => [
	{ label: 'Изменить', icon: 'pencil', select: () => openEditor(condition) },
	{
		label: 'Удалить',
		icon: 'trash-2',
		danger: true,
		select: () => {
			removing.value = condition
		},
	},
]

const onSave = async (values: FormValues) => {
	const saved = await store.save(editing.value?.condition?.id, {
		name: String(values.name).trim(),
		pointTypeId: Number(values.pointTypeId),
		comparison: values.comparison as Condition['comparison'],
		threshold: Number(String(values.threshold).trim().replace('−', '-')),
	})
	if (saved) {
		savedId.value = saved.id
		editing.value = undefined
	}
}

const onRemove = async () => {
	if (removing.value && (await store.remove(removing.value)))
		removing.value = undefined
}

const removalText = computed(() => {
	const condition = removing.value
	if (!condition) return ''
	return linkedGrants(condition.id).length
		? `Удалить «${condition.name}» и связанные выдачи? Автоматически выданные перки будут отозваны, в том числе у вышедших участников. Перки, выданные вручную, останутся.`
		: `Удалить «${condition.name}»? Условие не используется в выдачах.`
})
const savedId = usePageState<number | string>('saved')
</script>

<template>
	<AdminList
		:menu="menuOf"
		:identify="(r) => r.id"
		:disabled-reason="
			sessionStore.readOnlyReason ??
			(store.busy || opening ? 'Выполняется запрос' : undefined)
		"
		:name="(r) => r.name"
		:summary="pointName"
		@clear="clearFilters"
		motif="conditions"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location="pages['admin-conditions']"
		@add="openEditor()"
		:filters="[filterId, scope]"
		:filter-tag
		@remove-tag="clearCondition"
		:columns="columns"
		title="Условия"
		:busy="!loading.isLoaded.value"
		:error="loading.isError.value ? 'Не удалось загрузить условия.' : undefined"
		@retry="load"
		:empty="filterId ? 'Условие не найдено.' : 'Условий пока нет.'"
	>
		<template #fields>
			<UiPicker
				v-model="scope"
				:active="!!scope"
				label="Тип очков"
				:options="filterOptions"
			/>
		</template>
		<template #default="{ row: condition }">
			<ConditionCheck :condition />
			<h3>Выдачи</h3>
			<div v-for="grant in linkedGrants(condition.id)" :key="grant.id">
				<RouterLink
					:to="{
						name: RouteName.AdminConditionalGrants,
						query: { condition: condition.id },
					}"
					>{{ perkName(grant.perkId) }}</RouterLink
				>
			</div>
			<span v-if="!linkedGrants(condition.id).length">Не используется</span>
		</template>
		<template #editor v-if="editing">
			<FormDialog
				inline
				:location="pages['admin-conditions'].children.entry"
				:open="!!editing"
				:title="editing?.condition ? 'Изменить условие' : undefined"
				:submit-label="editing?.condition ? 'Сохранить' : 'Создать'"
				:sections
				:checks
				:initial
				:busy="store.busy"
				@close="editing = undefined"
				@save="onSave"
			/>
		</template>
	</AdminList>
	<ConfirmDialog
		:location="pages['admin-conditions'].children.remove"
		:open="!!removing"
		:text="removalText"
		:busy="store.busy"
		@close="removing = undefined"
		@confirm="onRemove"
	/>
</template>
