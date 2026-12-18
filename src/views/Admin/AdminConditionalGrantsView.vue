<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import { useConditionList } from './components/useConditionList'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import ConditionCheck from './components/ConditionCheck.vue'
import AdminList from './components/AdminList.vue'
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref } from 'vue'
import type { ConditionalGrant } from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import type {
	FormCheck,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { RouteName } from '../../router/routeNames'
import { useConditionalGrantsStore } from '../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../stores/conditionsStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useToastStore } from '../../stores/toastStore'
import { grantModifierConflict } from '../../utils/condition'
import UiBadge from '../../components/ui/UiBadge.vue'

const { preview } = useResourceCard()

const sessionStore = useSessionStore()

const store = useConditionalGrantsStore()
const conditions = useConditionsStore()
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
	conditionOf,
	load,
	readOptions,
} = useConditionList(false)
const opening = ref(false)
const editing = ref<{ grant?: ConditionalGrant }>()
const removing = ref<ConditionalGrant>()

const perkOptions = computed(() =>
	perks.value
		.filter((perk) => {
			const grant = store.grantForPerk(perk.id)
			return !grant || grant.id === editing.value?.grant?.id
		})
		.map((perk) => {
			const hint = grantModifierConflict(
				perk.modifiers,
				conditions.list,
				resources.pointTypes,
			)
			return {
				value: String(perk.id),
				label: perk.name,
				resource: { kind: 'perk' as const, id: perk.id },
				disabled: !!hint,
				hint,
			}
		}),
)

const sections = computed<FormSection[]>(() => [
	{
		fields: [
			{
				key: 'conditionId',
				label: 'Когда выполняется условие',
				type: 'select',
				required: 'условие',
				options: conditions.list.map((c) => ({
					value: String(c.id),
					label: c.name,
				})),
				check: (values) =>
					conditionOf(Number(values.conditionId))
						? undefined
						: { text: 'Нужно выбрать действующее условие' },
			},
			{
				key: 'perkId',
				label: 'Выдавать перк',
				type: 'select',
				required: 'перк',
				options: perkOptions.value,
				check: (values) => {
					const option = perkOptions.value.find(
						(p) => p.value === values.perkId,
					)
					if (option?.hint) return { text: option.hint }
					if (!option)
						return { text: 'Нужно выбрать действующий перк без другой выдачи' }
				},
			},
		],
	},
	{
		fields: [
			{
				key: 'revokeWhenFalse',
				label: 'Забирать перк, если условие не выполнено',
				type: 'check',
			},
		],
	},
])

const checks: FormCheck[] = [
	{
		fields: ['conditionId'],
		check: () =>
			conditions.list.length ? undefined : 'Сначала создайте условие',
	},
	{
		fields: ['perkId'],
		check: () =>
			perkOptions.value.some((option) => !option.disabled)
				? undefined
				: 'Нет доступных перков для выдачи',
	},
]

const initial = computed<FormValues>(() => ({
	conditionId: String(
		editing.value?.grant?.conditionId ?? filterId.value ?? '',
	),
	perkId: String(editing.value?.grant?.perkId ?? ''),
	revokeWhenFalse: editing.value?.grant?.revokeWhenFalse ?? false,
}))

const openEditor = async (grant?: ConditionalGrant) => {
	if (opening.value || store.busy || loading.isLoading.value) return
	opening.value = true
	try {
		await readOptions()
		const current = grant && store.list.find((g) => g.id === grant.id)
		if (grant && !current) {
			toast.show('Выдача удалена', '', 'info')
			return
		}
		editing.value = { grant: current }
	} catch (e) {
		toast.error(e)
	} finally {
		opening.value = false
	}
}

const col = column<ConditionalGrant>
const columns = [
	col('Перк', (g) => perkName(g.perkId)),
	col('Условие', (g) => conditionOf(g.conditionId)?.name),
	col('Тип очков', (g) => pointName(conditionOf(g.conditionId))),
	col('Порог', (g) => conditionOf(g.conditionId)?.threshold, true),
	col('При нарушении', (g) => (g.revokeWhenFalse ? 'Забрать' : 'Оставить')),
]
const filterOptions = choices(
	['revoke', 'Забрать перк'],
	['keep', 'Оставить перк'],
)
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return store.list.filter(
		(g) =>
			(!scope.value || g.revokeWhenFalse === (scope.value === 'revoke')) &&
			(!filterId.value || g.conditionId === filterId.value) &&
			(!q ||
				perkName(g.perkId).toLowerCase().includes(q) ||
				conditionOf(g.conditionId)?.name.toLowerCase().includes(q) ||
				pointName(conditionOf(g.conditionId)).toLowerCase().includes(q)),
	)
})

const menuOf = (grant: ConditionalGrant): RowMenuItems => [
	{ label: 'Изменить', icon: 'pencil', select: () => openEditor(grant) },
	{
		label: 'Удалить',
		icon: 'trash-2',
		danger: true,
		select: () => {
			removing.value = grant
		},
	},
]

const onSave = async (values: FormValues) => {
	if (
		await store.save(editing.value?.grant?.id, {
			conditionId: Number(values.conditionId),
			perkId: Number(values.perkId),
			revokeWhenFalse: values.revokeWhenFalse === true,
		})
	)
		editing.value = undefined
}

const onRemove = async () => {
	if (removing.value && (await store.remove(removing.value)))
		removing.value = undefined
}

const removalText = computed(() =>
	removing.value
		? {
				resource: { kind: 'perk' as const, id: removing.value.perkId },
				before: 'Удалить выдачу перка ',
				name: perkName(removing.value.perkId),
				after:
					'? Автоматически выданный перк будет отозван, в том числе у вышедших участников. Перки, выданные вручную, останутся.',
			}
		: '',
)
</script>

<template>
	<AdminList
		@clear="clearFilters"
		motif="resources"
		:rows="rows"
		class="entries"
		v-model:query="query"
		:add-disabled-reason="sessionStore.readOnlyReason"
		:location="pages['admin-conditional-grants']"
		@add="openEditor()"
		:filters="[filterId, scope]"
		:filter-tag
		@remove-tag="clearCondition"
		:columns="columns"
		title="Автоматические выдачи"
		:busy="!loading.isLoaded.value"
		:error="loading.isError.value ? 'Не удалось загрузить выдачи.' : undefined"
		@retry="load"
		:empty="filterId ? 'Для этого условия нет выдач.' : 'Выдач пока нет.'"
	>
		<template #fields
			><UiPicker
				v-model="scope"
				:active="!!scope"
				label="При нарушении условия"
				:options="filterOptions"
		/></template>
		<template #default="{ sorted }">
			<UiRowMenu
				show-trigger
				v-for="grant in sorted"
				:key="grant.id"
				class="row"
				role="row"
				label="Действия с выдачей"
				:items="menuOf(grant)"
				:disabled-reason="
					sessionStore.readOnlyReason ??
					(store.busy || opening ? 'Выполняется запрос' : undefined)
				"
			>
				<span
					class="name"
					role="cell"
					tabindex="0"
					v-bind="preview({ kind: 'perk', id: grant.perkId })"
					>{{ perkName(grant.perkId) }}</span
				>
				<div class="links" role="cell">
					<RouterLink
						class="link"
						:to="{
							name: RouteName.AdminConditions,
							query: { condition: grant.conditionId },
						}"
						>{{
							conditionOf(grant.conditionId)?.name ?? 'Условие удалено'
						}}</RouterLink
					>
				</div>
				<ConditionCheck :condition="conditionOf(grant.conditionId)" />
				<div role="cell" class="behavior last-column">
					<UiBadge :tone="grant.revokeWhenFalse ? 'danger' : 'neutral'">{{
						grant.revokeWhenFalse ? 'Забрать перк' : 'Оставить перк'
					}}</UiBadge>
				</div></UiRowMenu
			>
		</template></AdminList
	>
	<FormDialog
		:location="pages['admin-conditional-grants'].children.entry"
		:open="!!editing"
		:title="editing?.grant ? 'Изменить выдачу' : undefined"
		:submit-label="editing?.grant ? 'Сохранить' : 'Создать'"
		:width="560"
		:sections
		:checks
		:initial
		@close="!store.busy && (editing = undefined)"
		@save="onSave"
	/>
	<ConfirmDialog
		:location="pages['admin-conditional-grants'].children.remove"
		:open="!!removing"
		:text="removalText"
		:busy="store.busy"
		@close="removing = undefined"
		@confirm="onRemove"
	/>
</template>

<style scoped src="./components/conditionList.css"></style>
<style scoped>
.entries {
	--columns: minmax(134px, 1.1fr) minmax(144px, 1.1fr) minmax(121px, 1fr) 78px
		150px;
	--row-width: 755px;
}

.behavior {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-body-sm);
	color: var(--text-body);
}
</style>
