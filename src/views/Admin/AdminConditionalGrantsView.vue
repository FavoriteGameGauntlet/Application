<script setup lang="ts">
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { CatalogEntry, ConditionalGrant } from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormDialog from '../../components/FormDialog.vue'
import type {
	FormCheck,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import ListBar from '../../components/ListBar.vue'
import ListHead from '../../components/ListHead.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiTag from '../../components/ui/UiTag.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import { RouteName } from '../../router/routeNames'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { useConditionalGrantsStore } from '../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../stores/conditionsStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useToastStore } from '../../stores/toastStore'
import { LoadingStatus, makeLoadingState } from '../../utils/loadingState'
import { grantModifierConflict } from '../../utils/condition'
import ConditionCheck from './components/ConditionCheck.vue'

const sessionStore = useSessionStore()

const store = useConditionalGrantsStore()
const conditions = useConditionsStore()
const resources = useResourcesStore()
const catalog = useAdminCatalogStore()
const toast = useToastStore()
const route = useRoute()
const router = useRouter()
const loading = makeLoadingState()
const query = ref('')
const perks = ref<CatalogEntry[]>([])
const opening = ref(false)
const editing = ref<{ grant?: ConditionalGrant }>()
const removing = ref<ConditionalGrant>()

const readOptions = async () => {
	const [list] = await Promise.all([
		catalog.fetchCatalog('perks'),
		resources.loadPointTypes(),
		conditions.load(),
		store.load(),
	])
	perks.value = list
}

const filterId = computed(() => {
	const id = Number(route.query.condition)
	return Number.isInteger(id) && id > 0 ? id : undefined
})
const conditionOf = (id: number) => conditions.list.find((c) => c.id === id)
const perkName = (id: number) =>
	perks.value.find((p) => p.id === id)?.name ?? 'Перк удалён'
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
				placeholder: 'Выбрать условие',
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
				placeholder: 'Выбрать перк',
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
		loading.status.value = LoadingStatus.LOADED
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

const load = async () => {
	loading.status.value = LoadingStatus.LOADING
	try {
		await readOptions()
		loading.status.value = LoadingStatus.LOADED
	} catch (e) {
		loading.status.value = LoadingStatus.ERROR
		toast.error(e)
	}
}
onMounted(load)

const rows = computed(() => {
	const q = query.value.trim().toLowerCase()
	return store.list.filter(
		(g) =>
			(!filterId.value || g.conditionId === filterId.value) &&
			(!q ||
				perkName(g.perkId).toLowerCase().includes(q) ||
				conditionOf(g.conditionId)?.name.toLowerCase().includes(q)),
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
		? `Удалить выдачу перка «${perkName(removing.value.perkId)}»? Автоматически выданный перк будет отозван, в том числе у вышедших участников. Перки, выданные вручную, останутся.`
		: '',
)
</script>

<template>
	<div class="grants">
		<ListHead
			:add-disabled-reason="sessionStore.readOnlyReason"
			:location="pages['admin-conditional-grants']"
			:count="loading.isLoaded.value ? store.list.length : undefined"
			@add="openEditor()"
		/>
		<ListBar v-model:query="query">
			<UiTag
				v-if="loading.isLoaded.value && filterId"
				removable
				@remove="router.replace({ name: RouteName.AdminConditionalGrants })"
				>Условие: {{ conditionOf(filterId)?.name ?? 'удалено' }}</UiTag
			>
		</ListBar>
		<div v-if="loading.isError.value" class="state" role="alert">
			<span>Не удалось загрузить выдачи.</span
			><UiButton variant="secondary" @click="load">Повторить</UiButton>
		</div>
		<div v-else-if="!loading.isLoaded.value" class="state" role="status">
			Загрузка…
		</div>
		<div v-else class="table" role="table" aria-label="Выдачи">
			<div class="row row--head" role="row">
				<span role="columnheader">Перк</span
				><span role="columnheader">Условие</span
				><span role="columnheader">Если условие не выполнено</span>
			</div>
			<UiRowMenu
				v-for="grant in rows"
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
				<span class="name" role="cell">{{ perkName(grant.perkId) }}</span>
				<div class="condition" role="cell">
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
					<ConditionCheck
						v-if="conditionOf(grant.conditionId)"
						:condition="conditionOf(grant.conditionId)!"
					/>
				</div>
				<div class="behavior" role="cell">
					<UiIcon
						:name="grant.revokeWhenFalse ? 'rotate-ccw' : 'check'"
						:size="16"
					/><span>{{
						grant.revokeWhenFalse ? 'Забрать перк' : 'Оставить перк'
					}}</span>
				</div>
			</UiRowMenu>
			<div v-if="!rows.length" class="empty">
				{{
					query.trim()
						? 'Ничего не найдено.'
						: filterId
							? 'Для этого условия нет выдач.'
							: 'Выдач пока нет.'
				}}
			</div>
		</div>
	</div>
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

<style scoped>
.grants {
	display: flex;
	flex-direction: column;
	gap: 16px;
}

.table {
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

/* 60px on the right belong to the row menu. */
.row {
	display: grid;
	grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 0.8fr);
	gap: 24px;
	align-items: start;
	padding: 20px 60px 20px 20px;
	border-top: 1px solid var(--border-subtle);
}

.row--head {
	padding-block: 12px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
	border-top: 0;
}

.row:not(.row--head):hover {
	background: var(--surface-sunken);
}

.name {
	min-width: 0;
	font: 600 15px / 1.45 var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.condition {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 8px;
	min-width: 0;
}

.link {
	font: var(--type-body-sm);
	text-decoration-color: var(--border-default);
	text-underline-offset: 3px;
	overflow-wrap: anywhere;
}

.link:hover {
	color: var(--accent);
}

.behavior {
	display: flex;
	align-items: center;
	gap: 8px;
	font: var(--type-body-sm);
	color: var(--text-body);
}

.behavior .ui-icon {
	color: var(--text-muted);
}

.empty,
.state {
	font: var(--type-body-sm);
	color: var(--text-subtle);
}

.empty {
	padding: 20px;
	border-top: 1px solid var(--border-subtle);
}

.state {
	display: flex;
	align-items: center;
	gap: 16px;
}
</style>
