<script setup lang="ts">
import { compareNames } from '../../utils/alphabetical'
import CatalogRelations from '../../components/CatalogRelations.vue'
import { useEditorTarget } from '../../composables/useEditorDraft'
import { type ConditionUse } from './components/conditionUses'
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

const kinds = [
	{ value: 'any', label: 'Все участники', pinned: true },
	{ value: 'online', label: 'Игрок онлайн' },
	{ value: 'offline', label: 'Игрок офлайн' },
	{ value: 'points', label: 'Баланс очков' },
]
const sections = computed<FormSection[]>(() => [
	{
		fields: [nameField],
	},
	{
		fields: [
			{
				key: 'kind',
				label: 'Проверка',
				type: 'select',
				required: 'проверку',
				options: kinds,
			},
			{
				key: 'pointTypeId',
				when: { key: 'kind', is: 'points' },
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
				when: { key: 'kind', is: 'points' },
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
				when: { key: 'kind', is: 'points' },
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
		fields: ['name'],
		check: (v) =>
			store.list.some(
				(c) =>
					c.id !== editing.value?.condition?.id &&
					c.name.toLowerCase() === String(v.name).trim().toLowerCase(),
			)
				? 'Условие с таким названием уже есть'
				: undefined,
	},
	{
		fields: ['pointTypeId'],
		check: (values) => {
			if (values.kind !== 'points') return
			if (!resources.pointTypes.length) return 'Сначала создайте тип очков'
			if (!pointOptions.value.some((p) => !p.disabled))
				return 'Нет доступных типов очков для условия'
		},
	},
]

const initial = computed<FormValues>(() => ({
	kind: editing.value?.condition?.kind ?? 'points',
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
function relation(use: ConditionUse) {
	const view: 'wheel' | 'exchange' | 'items' | 'perks' | 'effects' =
		use.route === RouteName.AdminWheel
			? 'wheel'
			: use.route === RouteName.AdminExchanges
				? 'exchange'
				: use.route === RouteName.AdminCatalogItems
					? 'items'
					: use.route === RouteName.AdminCatalogEffects
						? 'effects'
						: 'perks'
	return {
		view,
		iconLabel: use.section,
		name: use.name,
		context: use.section,
		note: use.deleted ? 'Удалено' : undefined,
		changes: [],
	}
}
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
type Row = Condition
const summary = (c: Row) => pointName(c)
const links = (c: Row): ConditionUse[] =>
	[
		...(uses.value[c.id] ?? []),
		...linkedGrants(c.id).map((g) => ({
			id: g.id,
			name: perkName(g.perkId),
			section: 'Автоматические выдачи',
			route: RouteName.AdminConditionalGrants,
		})),
	].sort(compareNames)
const col = column<Row>
const columns = [
	col('Условие', (c) => c.name),
	col('Проверка', summary),
	col('Порог', (c) => c.threshold, true),
	col('Использований', (c) => links(c).length),
]
const filterOptions = computed(() => [
	...choices(),
	...kinds.slice(0, 3),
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
			(!scope.value ||
				c.kind === scope.value ||
				String(c.pointTypeId) === scope.value) &&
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
		disabledReason: uses.value[condition.id]?.length
			? 'Сначала выбери других получателей в связанных действиях'
			: undefined,
		select: () => {
			removing.value = condition
		},
	},
]

const onSave = async (values: FormValues) => {
	const saved = await store.save(editing.value?.condition?.id, {
		name: String(values.name).trim(),

		...(values.kind === 'points'
			? {
					kind: 'points' as const,
					pointTypeId: Number(values.pointTypeId),
					comparison: values.comparison as NonNullable<Condition['comparison']>,
					threshold: Number(String(values.threshold).trim().replace('−', '-')),
				}
			: { kind: values.kind as 'any' | 'online' | 'offline' }),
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
		:menu="menuOf"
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
				label="Проверка"
				:options="filterOptions"
			/>
		</template>
		<template #default="{ row: condition }">
			<ConditionCheck :condition />
			<div class="usages">
				<CatalogRelations
					v-if="links(condition).length"
					title="Где используется"
					:rows="links(condition).map(relation)"
					@open="openUse(links(condition)[$event])"
				/>
				<template v-else
					><h3>Где используется</h3>
					<span>Не используется</span></template
				>
			</div>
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
.usages {
	container-type: inline-size;
	margin-top: var(--space-4);
}
</style>
