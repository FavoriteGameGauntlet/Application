<script setup lang="ts">
import { useEditorTarget } from '../../composables/useEditorDraft'
import {
	presenceConditions,
	type ConditionUse,
} from './components/conditionUses'
import { useRouter } from 'vue-router'
import { RouteName } from '../../router/routeNames'
import { useTabSelection, usePageState } from '../../composables/usePageState'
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
	uses,
	perks,
	pointName,
	perkName,
	load,
	readOptions,
} = useConditionList('conditions')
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

const router = useRouter()
const selectTab = useTabSelection()
function openUse(use: ConditionUse) {
	const tab = use.group ? 'changes' : use.route
	selectTab(tab, {
		query: '',
		selection: '',
		kind: '',
		scope: '',
		filters: use.group ? [String(use.group)] : [],
		status: use.deleted ? 'deleted' : 'active',
		...(use.group ? { selected: use.group + '-' + use.id } : { saved: use.id }),
	})
	void router.push({
		name: use.route,
		query: use.group ? { tab: 'changes' } : {},
	})
}
type Row = Condition | (typeof presenceConditions)[number]
const summary = (c: Row) => ('pointTypeId' in c ? pointName(c) : 'Присутствие')
const links = (c: Row): ConditionUse[] =>
	'pointTypeId' in c
		? linkedGrants(c.id).map((g) => ({
				id: g.id,
				name: perkName(g.perkId),
				section: 'Автоматические выдачи',
				route: RouteName.AdminConditionalGrants,
			}))
		: (uses.value[c.id] ?? [])
const col = column<Row>
const columns = [
	col('Условие', (c) => c.name),
	col('Проверка', summary),
	col('Порог', (c) => ('threshold' in c ? c.threshold : undefined), true),
	col('Использований', (c) => links(c).length),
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
	return [...presenceConditions, ...store.list].filter(
		(c) =>
			(!scope.value ||
				('pointTypeId' in c && String(c.pointTypeId) === scope.value)) &&
			(!q ||
				c.name.toLowerCase().includes(q) ||
				summary(c).toLowerCase().includes(q) ||
				links(c).some((l) => l.name.toLowerCase().includes(q))),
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
		:editor-id="editing?.condition?.id"
		:menu="(c) => ('pointTypeId' in c ? menuOf(c) : undefined)"
		:identify="(r) => r.id"
		:disabled-reason="
			sessionStore.readOnlyReason ??
			(store.busy || opening ? 'Выполняется запрос' : undefined)
		"
		:name="(r) => r.name"
		:summary="summary"
		@clear="scope = ''"
		motif="conditions"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location="pages['admin-conditions']"
		@add="openEditor()"
		:filters="[scope]"
		:columns="columns"
		title="Условия"
		:busy="!loading.isLoaded.value"
		:error="loading.isError.value ? 'Не удалось загрузить условия.' : undefined"
		@retry="load"
		empty="Условий пока нет."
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
			<ConditionCheck v-if="'pointTypeId' in condition" :condition />
			<h3>Где используется</h3>
			<div
				v-for="use in links(condition)"
				:key="use.section + '-' + use.id + '-' + use.group"
				class="usage"
			>
				<span>{{ use.section }}</span>
				<button type="button" class="resource-link" @click="openUse(use)">
					{{ use.name }}
				</button>
				<span v-if="use.deleted">Удалено</span>
			</div>
			<span v-if="!links(condition).length">Не используется</span>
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

<style scoped>
.usage {
	display: flex;
	gap: 8px;
	align-items: baseline;
	flex-wrap: wrap;
}
.usage span {
	color: var(--text-muted);
}
.usage button {
	color: inherit;
	text-align: left;
	text-decoration: underline;
	cursor: pointer;
	overflow-wrap: anywhere;
}
</style>
