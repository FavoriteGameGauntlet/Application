<script setup lang="ts">
import { nameMaxLength } from '../../constants/nameLimits'
import { useSessionStore } from '../../stores/sessionStore'
import { interfacePages as pages } from '../../interface/application'
import {
	locationTitle,
	type InterfaceLocation,
} from '../../interface/locations'
import { computed, onMounted, ref, watch } from 'vue'
import type {
	ApplyMode,
	WheelCatalogEntry,
	WheelCatalogGroup,
} from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import type {
	FormRow,
	FormSection,
	FormValues,
} from '../../components/formDialog'
import { applyModeOptions } from '../../utils/applyMode'
import {
	itemEntriesToForm,
	parseItemEntries,
	parsedRows,
	problemOf,
} from '../../utils/formRows'
import FormDialog from '../../components/FormDialog.vue'
import InlineAddRow from '../../components/InlineAddRow.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiPageTitle from '../../components/ui/UiPageTitle.vue'
import type { RowMenuItem } from '../../components/ui/UiRowMenu.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import WheelEntryTable from '../../components/WheelEntryTable.vue'
import { useAdminWheelStore } from '../../stores/adminWheelStore'
import AdminWheelGroupCard from './components/AdminWheelGroupCard.vue'
import AdminWheelGroups from './components/AdminWheelGroups.vue'

/** `{}` adds an item of changes, undefined means the dialog is closed */
type Dialog = { entry?: WheelCatalogEntry }

type Confirm = {
	location: InterfaceLocation
	title?: string
	text: string
	run: () => void
}

const sessionStore = useSessionStore()

const store = useAdminWheelStore()

const tabs = [
	{ value: 'changes', label: pages['admin-wheel'].children.changes.label },
	{ value: 'games', label: pages['admin-wheel'].children.games.label },
]

const dialog = ref<Dialog>()
const confirm = ref<Confirm>()

const isChanges = computed(() => store.kind === 'changes')
const group = computed(() => store.group)

const query = ref('')
const newGame = ref('')

/** the rows of the open dialog: with none there is nothing to choose from */
const hasRows = ref(false)

const sections = computed<FormSection[]>(() => {
	// a game has only a name, the backend takes nothing else for it
	if (!isChanges.value) {
		return [
			{
				fields: [
					{
						key: 'name',
						maxLength: nameMaxLength,
						label: 'Игра',
						required: 'название',
						placeholder: 'Hades',
					},
				],
			},
		]
	}

	return [
		{
			fields: [
				{
					key: 'name',
					maxLength: nameMaxLength,
					label: 'Название',
					required: 'название',
					placeholder: '+50 золота',
				},
				{
					key: 'description',
					label: 'Описание',
					type: 'area',
					optional: true,
					placeholder: 'Что произойдёт — так увидят игроки',
				},
			],
		},
		{
			title: 'Когда выпал',
			aside: {
				key: 'applies',
				type: 'segment',
				label: 'Что применяется',
				options: applyModeOptions,
				disabled: !hasRows.value,
			},
			fields: [
				{
					key: 'entries',
					label: '',
					type: 'rows',
					variant: 'item-entry',
					addLabel: 'Действие',
					check: (values) =>
						problemOf(parseItemEntries(values.entries as FormRow[])),
				},
				{
					key: 'isManualChange',
					type: 'check',
					label: 'Потом ручное изменение',
				},
			],
		},
	]
})

const onChange = (values: FormValues) => {
	hasRows.value = (values.entries as FormRow[] | undefined)?.length !== 0
}

const initial = computed<FormValues>(() => {
	const current = dialog.value

	const values: FormValues = {
		name: '',
		description: '',
		entries: [],
		isManualChange: false,
		applies: 'all',
	}

	if (current?.entry) {
		values.name = current.entry.name
		values.description = current.entry.description ?? ''
		values.entries = itemEntriesToForm(current.entry.entries)
		values.isManualChange = current.entry.isManualChange
		values.applies = current.entry.applyMode
	}

	return values
})

watch(initial, (values) => {
	hasRows.value = (values.entries as FormRow[]).length > 0
})

const dialogTitle = computed(() => {
	if (dialog.value?.entry)
		return isChanges.value ? 'Изменить пункт' : 'Изменить игру'

	return locationTitle(pages['admin-wheel'].children.entry)
})

const dialogSubtitle = computed(() =>
	group.value ? `Группа «${group.value.name}»` : undefined,
)

const submitLabel = computed(() =>
	dialog.value?.entry ? 'Сохранить' : 'Добавить',
)

const onSave = async (values: FormValues) => {
	const current = dialog.value
	const name = String(values.name).trim()
	const description = String(values.description ?? '').trim()

	if (!group.value) return

	const entries = isChanges.value
		? parsedRows(parseItemEntries(values.entries as FormRow[]))
		: []

	const isManualChange = isChanges.value && values.isManualChange === true

	const input = {
		name,
		description,
		entries,
		isManualChange,
		applyMode: values.applies as ApplyMode,
	}

	if (await store.saveEntry(group.value, current?.entry, input))
		dialog.value = undefined
}

const askRemoveGroup = (target: WheelCatalogGroup) => {
	confirm.value = {
		location: pages['admin-wheel'].children.removeGroup,
		title: `Удалить группу «${target.name}»?`,
		text: `Пропадут все ${isChanges.value ? 'пункты' : 'игры'} группы (${target.entries.length}). Уже выпавшие останутся в журнале.`,
		run: () => store.removeGroup(target),
	}
}

const askRemoveEntry = (
	target: WheelCatalogGroup,
	entry: WheelCatalogEntry,
) => {
	confirm.value = {
		location: isChanges.value
			? pages['admin-wheel'].children.removeEntry
			: pages['admin-wheel'].children.removeGame,
		text: `«${entry.name}» больше не выпадет на колесе.`,
		run: () => store.removeEntry(target, entry),
	}
}

const onConfirm = () => {
	const current = confirm.value

	confirm.value = undefined
	current?.run()
}

const menuOf = (
	target: WheelCatalogGroup,
	entry: WheelCatalogEntry,
): RowMenuItem[] => [
	{
		label: 'Изменить',
		icon: 'pencil',
		select: () => (dialog.value = { entry }),
	},
	{
		label: 'Удалить',
		icon: 'trash-2',
		danger: true,
		select: () => askRemoveEntry(target, entry),
	},
]

const addGame = async (name: string) => {
	if (!group.value) return

	const added = await store.saveEntry(group.value, undefined, {
		name,
		description: '',
		entries: [],
		isManualChange: false,
		applyMode: 'all',
	})

	if (added) newGame.value = ''
}

const selectGroup = (target: WheelCatalogGroup) => {
	store.groupId = target.id
	query.value = ''
	newGame.value = ''
}

const setKind = (value: string) => {
	query.value = ''
	newGame.value = ''
	store.setKind(value as 'changes' | 'games')
}

onMounted(() => store.load())
</script>

<template>
	<div class="wheel">
		<UiPageTitle :location="pages['admin-wheel']" />

		<UiTabs
			:model-value="store.kind"
			:items="tabs"
			@update:model-value="setKind($event!)"
		/>

		<div class="layout">
			<AdminWheelGroups :selected-id="group?.id" @select="selectGroup" />

			<div v-if="group" class="main">
				<AdminWheelGroupCard :group @remove="askRemoveGroup(group)" />

				<WheelEntryTable
					v-if="!group.system"
					v-model:query="query"
					:group
					:menu-of="
						sessionStore.isReadOnly
							? undefined
							: (entry) => menuOf(group!, entry)
					"
					:empty-text="
						sessionStore.isReadOnly
							? 'В группе нет пунктов.'
							: isChanges
								? 'В группе нет пунктов. Нажми «Пункт».'
								: 'В списке нет игр. Впиши название ниже.'
					"
				>
					<template v-if="isChanges" #action>
						<UiButton
							:disabled="sessionStore.isReadOnly"
							icon="plus"
							@click="dialog = {}"
							>Пункт</UiButton
						>
					</template>

					<template v-if="!isChanges && !sessionStore.isReadOnly" #add>
						<div class="add">
							<InlineAddRow
								v-model="newGame"
								:max-length="nameMaxLength"
								placeholder="Название игры"
								label="Название новой игры"
								@submit="addGame"
							/>
						</div>
					</template>
				</WheelEntryTable>
			</div>
		</div>
	</div>

	<FormDialog
		:location="
			isChanges
				? pages['admin-wheel'].children.entry
				: pages['admin-wheel'].children.game
		"
		:open="!!dialog"
		:title="dialogTitle"
		:subtitle="dialogSubtitle"
		:submit-label
		:sections
		:initial
		@close="dialog = undefined"
		@save="onSave"
		@change="onChange"
	/>

	<ConfirmDialog
		:location="confirm?.location ?? pages['admin-wheel'].children.removeEntry"
		:open="!!confirm"
		:title="confirm?.title"
		:text="confirm?.text ?? ''"
		@close="confirm = undefined"
		@confirm="onConfirm"
	/>
</template>

<style scoped>
.wheel {
	display: flex;
	flex-direction: column;
	gap: 16px;
}

.layout {
	display: grid;
	grid-template-columns: 256px minmax(0, 1fr);
	gap: 20px;
	align-items: start;
}

.main {
	display: flex;
	flex-direction: column;
	gap: 16px;
	min-width: 0;
}

.add {
	padding: 8px 12px 8px 20px;
	border-top: 1px solid var(--border-subtle);
}
</style>
