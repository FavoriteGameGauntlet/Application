<script setup lang="ts">
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { CatalogEntry, Condition } from '../../api-facade/contracts'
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
import UiTag from '../../components/ui/UiTag.vue'
import UiRowMenu, { type RowMenuItem } from '../../components/ui/UiRowMenu.vue'
import { RouteName } from '../../router/routeNames'
import { useAdminCatalogStore } from '../../stores/adminCatalogStore'
import { useConditionalGrantsStore } from '../../stores/conditionalGrantsStore'
import { useConditionsStore } from '../../stores/conditionsStore'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useToastStore } from '../../stores/toastStore'
import { conditionComparisons, modifiesPoint } from '../../utils/condition'
import { LoadingStatus, makeLoadingState } from '../../utils/loadingState'
import ConditionCheck from './components/ConditionCheck.vue'

const sessionStore = useSessionStore()

const store = useConditionsStore()
const grants = useConditionalGrantsStore()
const resources = useResourcesStore()
const catalog = useAdminCatalogStore()
const toast = useToastStore()
const route = useRoute()
const router = useRouter()
const loading = makeLoadingState()
const query = ref('')
const perks = ref<CatalogEntry[]>([])
const opening = ref(false)
const editing = ref<{ condition?: Condition }>()
const removing = ref<Condition>()

const readOptions = async () => {
	const [list] = await Promise.all([
		catalog.fetchCatalog('perks', true),
		resources.loadPointTypes(),
		store.load(),
		grants.load(),
	])
	perks.value = list
}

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
			disabled: !!conflict,
			hint: conflict ?? (p.isShared ? 'Общие очки' : undefined),
		}
	})
})

const sections = computed<FormSection[]>(() => [
	{
		fields: [
			{
				key: 'name',
				label: 'Название',
				required: 'название',
				placeholder: 'Хороший старт',
				check: (values) =>
					[...String(values.name).trim()].length > 70
						? { text: 'Название должно быть не длиннее 70 символов' }
						: undefined,
			},
		],
	},
	{
		title: 'Проверка баланса',
		fields: [
			{
				key: 'pointTypeId',
				label: 'Очки',
				type: 'select',
				required: 'очки',
				placeholder: 'Выбрать очки',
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
				placeholder: '0',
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
		loading.status.value = LoadingStatus.LOADED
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

const filterId = computed(() => {
	const id = Number(route.query.condition)
	return Number.isInteger(id) && id > 0 ? id : undefined
})
const filteredCondition = computed(() =>
	store.list.find((c) => c.id === filterId.value),
)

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
		(c) =>
			(!filterId.value || c.id === filterId.value) &&
			(!q ||
				c.name.toLowerCase().includes(q) ||
				resources.pointTypes
					.find((p) => p.id === c.pointTypeId)
					?.name.toLowerCase()
					.includes(q)),
	)
})

const linkedGrants = (id: number) =>
	grants.list.filter((g) => g.conditionId === id)
const perkName = (id: number) =>
	perks.value.find((p) => p.id === id)?.name ?? 'Перк удалён'

const menuOf = (condition: Condition): RowMenuItem[] => [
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
	if (
		await store.save(editing.value?.condition?.id, {
			name: String(values.name).trim(),
			pointTypeId: Number(values.pointTypeId),
			comparison: values.comparison as Condition['comparison'],
			threshold: Number(String(values.threshold).trim().replace('−', '-')),
		})
	)
		editing.value = undefined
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
</script>

<template>
	<div class="conditions">
		<ListHead
			:add-disabled-reason="sessionStore.readOnlyReason"
			:location="pages['admin-conditions']"
			:count="loading.isLoaded.value ? store.list.length : undefined"
			@add="openEditor()"
		/>
		<ListBar v-model:query="query">
			<UiTag
				v-if="loading.isLoaded.value && filterId"
				removable
				@remove="router.replace({ name: RouteName.AdminConditions })"
				>Условие: {{ filteredCondition?.name ?? 'удалено' }}</UiTag
			>
		</ListBar>
		<div v-if="loading.isError.value" class="state" role="alert">
			<span>Не удалось загрузить условия.</span>
			<UiButton variant="secondary" @click="load">Повторить</UiButton>
		</div>
		<div v-else-if="!loading.isLoaded.value" class="state" role="status">
			Загрузка…
		</div>
		<div v-else class="table" role="table" aria-label="Условия">
			<div class="row row--head" role="row">
				<span role="columnheader">Условие</span
				><span role="columnheader">Проверка</span
				><span role="columnheader">Выдачи</span>
			</div>
			<UiRowMenu
				v-for="condition in rows"
				:key="condition.id"
				class="row"
				role="row"
				label="Действия с условием"
				:items="menuOf(condition)"
				:disabled="sessionStore.isReadOnly || store.busy || opening"
			>
				<span class="name" role="cell">{{ condition.name }}</span>
				<ConditionCheck :condition role="cell" />
				<div class="links" role="cell">
					<RouterLink
						v-for="grant in linkedGrants(condition.id)"
						:key="grant.id"
						class="link"
						:to="{
							name: RouteName.AdminConditionalGrants,
							query: { condition: condition.id },
						}"
						>{{ perkName(grant.perkId) }}</RouterLink
					>
					<span v-if="!linkedGrants(condition.id).length" class="quiet"
						>Не используется</span
					>
				</div>
			</UiRowMenu>
			<div v-if="!rows.length" class="empty">
				{{
					query.trim()
						? 'Ничего не найдено.'
						: filterId
							? 'Условие не найдено.'
							: 'Условий пока нет.'
				}}
			</div>
		</div>
	</div>
	<FormDialog
		:location="pages['admin-conditions'].children.entry"
		:open="!!editing"
		:title="editing?.condition ? 'Изменить условие' : undefined"
		:submit-label="editing?.condition ? 'Сохранить' : 'Создать'"
		:width="560"
		:sections
		:checks
		:initial
		@close="!store.busy && (editing = undefined)"
		@save="onSave"
	/>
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
.conditions {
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

.links {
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

.quiet,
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
