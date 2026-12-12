<script setup lang="ts">
import { memberDisplayNameMaxLength } from '../../constants/nameLimits'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Login, PartyMember } from '../../api-facade/contracts'
import ListBar from '../../components/ListBar.vue'
import ListHead from '../../components/ListHead.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import TransferCreatorDialog from '../../components/TransferCreatorDialog.vue'
import type { FormField, FormValues } from '../../components/formDialog'
import FormDialog from '../../components/FormDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiChoiceChips from '../../components/ui/UiChoiceChips.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import UiRowMenu, { type RowMenuItems } from '../../components/ui/UiRowMenu.vue'
import UiUserAvatar from '../../components/ui/UiUserAvatar.vue'
import { usePartiesStore } from '../../stores/partiesStore'
import { useRouter } from 'vue-router'
import { RouteName } from '../../router/routeNames'
import { useMembersStore } from '../../stores/membersStore'
import { useAdminSettingsStore } from '../../stores/adminSettingsStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { AVATAR_ACCEPT, avatarFileError } from '../../utils/avatar'
import { formatDate } from '../../utils/format'
import { nextMemberColor } from '../../utils/memberColor'
import {
	creatorOnlyReason,
	creatorRecipientReason,
	hasPartyAdminRights,
	leavePartyReason,
	partyRoleLabel,
} from '../../utils/partyRole'

type Filter = 'all' | 'admins' | 'players' | 'left'

const store = useAdminSettingsStore()
const partiesStore = usePartiesStore()
const sessionStore = useSessionStore()
const membersStore = useMembersStore()
const router = useRouter()
const toastStore = useToastStore()

const editingLogin = ref<Login>()
const editing = computed(() =>
	store.members.find((member) => member.login === editingLogin.value),
)
const avatarInput = useTemplateRef<HTMLInputElement>('avatar-input')
const avatarError = ref<string>()
const avatarUpload = shallowRef<Promise<void>>()
const saving = ref(false)
const removing = ref<PartyMember>()
const leaving = computed(() => removing.value?.login === sessionStore.login)
const transferring = ref<PartyMember>()
const isAdding = ref(false)
/** the refusal of the last «Добавить», for the login that was typed */
const addError = ref<string>()
let refusedLogin = ''

const query = ref('')
const filter = ref<Filter>('all')

const current = computed(() => store.members.filter((m) => !m.leftDate))

const filters = computed(() => {
	const admins = current.value.filter((m) => hasPartyAdminRights(m.role)).length

	return [
		{ value: 'all', label: 'Все', count: store.members.length },
		{ value: 'admins', label: 'Админы', count: admins },
		{ value: 'players', label: 'Игроки', count: current.value.length - admins },
		{
			value: 'left',
			label: 'Вышли',
			count: store.members.length - current.value.length,
		},
	]
})

const inFilter = (m: PartyMember) => {
	if (filter.value === 'all') return true
	if (filter.value === 'left') return !!m.leftDate

	return (
		!m.leftDate && hasPartyAdminRights(m.role) === (filter.value === 'admins')
	)
}

/** those who left stay in the list so that an admin can bring them back, they go last */
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()

	return store.members
		.filter(
			(m) =>
				inFilter(m) &&
				(!q ||
					m.login.toLowerCase().includes(q) ||
					m.displayName?.toLowerCase().includes(q)),
		)
		.sort((a, b) => Number(!!a.leftDate) - Number(!!b.leftDate))
})

function removeReason(member: PartyMember) {
	if (member.login === sessionStore.login)
		return leavePartyReason(sessionStore.season?.role ?? member.role)
	if (member.leftDate) return 'Участник выбыл из пати'
	if (member.role === 'creator') return 'Создателя нельзя исключить'
	if (member.role === 'admin' && !sessionStore.isCreator)
		return creatorOnlyReason
	return sessionStore.readOnlyReason
}

function menuOf(member: PartyMember): RowMenuItems {
	const ownRow = member.login === sessionStore.login
	return [
		{
			label: 'Изменить',
			icon: 'pencil',
			disabledReason: member.leftDate
				? 'Участник выбыл из пати'
				: sessionStore.readOnlyReason,
			select: () => {
				avatarError.value = undefined
				editingLogin.value = member.login
			},
		},
		{
			label: 'Вернуть в пати',
			icon: 'rotate-ccw',
			disabledReason: member.leftDate ? store.addReason : 'Участник уже в пати',
			select: () => store.restoreMember(member),
		},
		{
			label: 'Передать роль Создателя',
			icon: 'arrow-left-right',
			disabledReason: sessionStore.isCreator
				? creatorRecipientReason(member)
				: creatorOnlyReason,
			select: () => {
				transferring.value = member
			},
		},
		{
			label: ownRow ? 'Выйти из партии' : 'Удалить из пати',
			icon: ownRow ? 'log-out' : 'trash-2',
			danger: true,
			disabledReason: removeReason(member),
			select: () => {
				removing.value = member
			},
		},
	]
}

const colorField: FormField = {
	key: 'color',
	type: 'color',
	label: 'Цвет',
}

const displayNameField = {
	key: 'displayName',
	label: 'Отображаемое имя',
	maxLength: memberDisplayNameMaxLength,
} satisfies FormField

const adminField: FormField = {
	key: 'isAdmin',
	label: 'Админ пати',
	type: 'check',
}

const canSetAdmin = (member?: PartyMember) =>
	sessionStore.isCreator &&
	!!member &&
	member.role !== 'creator' &&
	!member.leftDate

const fields = computed<FormField[]>(() => [
	{
		...displayNameField,
		placeholder: editing.value?.login,
	},
	...(canSetAdmin(editing.value) ? [adminField] : []),
	{
		...colorField,
		name: editing.value && membersStore.nameOf(editing.value.login),
		avatarUrl: editing.value?.avatarUrl,
	},
])

const initial = computed<FormValues>(() => ({
	displayName: editing.value?.displayName ?? '',
	isAdmin: editing.value?.role === 'admin',
	color: editing.value?.color ?? '',
}))

const addFields = computed<FormField[]>(() => [
	{
		key: 'login',
		label: 'Логин',
		required: 'логин',
		error: addError.value,
	},
	...(sessionStore.isCreator ? [adminField] : []),
	colorField,
])

/** a new member gets the palette color that the current members use least */
const addInitial = computed<FormValues>(() => ({
	login: '',
	isAdmin: false,
	color: nextMemberColor(current.value.map((m) => m.color)),
}))

const openAdd = () => {
	addError.value = undefined
	isAdding.value = true
}

// the message is about the login that was typed, so a new text takes it away
const onAddChange = (values: FormValues) => {
	if (String(values.login).trim() !== refusedLogin) addError.value = undefined
}

const onAdd = async (values: FormValues) => {
	const login = String(values.login).trim()
	const result = await store.addMember(
		login,
		String(values.color),
		sessionStore.isCreator && values.isAdmin === true,
	)

	refusedLogin = login

	if (result === 'added') {
		isAdding.value = false
	} else if (result === 'not-found') {
		addError.value = `Игрока ${login} нет. Проверь логин: он должен быть зарегистрирован.`
	} else if (result === 'already-member') {
		// the backend refuses a member who left as well
		addError.value = `${login} уже есть в списке. Если он вышел из пати, верни его в таблице.`
	}
}

const onSave = async (values: FormValues) => {
	const member = editing.value

	if (!member || saving.value) return

	saving.value = true

	try {
		await avatarUpload.value

		const isAdmin = values.isAdmin === true
		const ok = await store.updateMember(member, {
			displayName: String(values.displayName).trim() || null,
			...(canSetAdmin(member) &&
				isAdmin !== (member.role === 'admin') && { isAdmin }),
			color: String(values.color),
		})

		if (ok && editingLogin.value === member.login)
			editingLogin.value = undefined
	} finally {
		saving.value = false
	}
}

const uploadAvatar = async (login: Login, file: File) => {
	const error = await avatarFileError(file)

	if (error) {
		if (editingLogin.value === login) avatarError.value = error
		return
	}

	await store.changeMemberAvatar(login, file)
}

const onAvatarFile = async (event: Event) => {
	const input = event.currentTarget as HTMLInputElement
	const file = input.files?.[0]
	const login = editingLogin.value
	input.value = ''

	if (!file || !login || avatarUpload.value || saving.value) return

	avatarError.value = undefined
	avatarUpload.value = uploadAvatar(login, file)

	try {
		await avatarUpload.value
	} finally {
		avatarUpload.value = undefined
	}
}

const onRemove = async () => {
	const member = removing.value
	if (!member || removeReason(member)) return
	if (leaving.value) {
		const season = sessionStore.season
		if (!season) return
		try {
			if (
				await partiesStore.leave({
					id: season.id,
					role: season.role,
					current: true,
				})
			) {
				removing.value = undefined
				await router.replace({ name: RouteName.Parties })
			}
		} catch (error) {
			toastStore.error(error)
		}
	} else {
		removing.value = undefined
		await store.removeMember(member)
	}
}

watch(
	() => sessionStore.season?.role,
	() => store.loadMembers().catch(toastStore.error),
	{ immediate: true },
)
</script>

<template>
	<div class="members">
		<ListHead
			:add-disabled-reason="store.addReason"
			:location="pages['admin-members']"
			:count="rows.length"
			@add="openAdd"
		/>
		<ListBar v-model:query="query">
			<UiChoiceChips
				v-model="filter"
				:options="filters"
				label="Кого показать"
			/>
		</ListBar>

		<div class="table" role="table" aria-label="Участники пати">
			<div class="row row--head" role="row">
				<span role="columnheader">Участник</span>
				<span role="columnheader">{{ displayNameField.label }}</span>
				<span role="columnheader">В пати</span>
				<span role="columnheader">Роль</span>
			</div>

			<UiRowMenu
				:disabled-reason="partiesStore.busy ? 'Выполняется запрос' : undefined"
				v-for="member in rows"
				:key="member.login"
				class="row"
				:class="{ 'row--dead': member.leftDate }"
				role="row"
				label="Действия с участником"
				:items="menuOf(member)"
			>
				<div class="cell user" role="cell">
					<UiUserAvatar
						:name="membersStore.nameOf(member.login)"
						:color="member.color"
						:src="member.avatarUrl"
						:size="28"
					/>
					<span class="user__login">{{ member.login }}</span>
				</div>

				<div class="cell" role="cell">
					<span v-if="member.displayName" class="name">{{
						member.displayName
					}}</span>
					<span v-else class="name name--empty">Показывается логин</span>
				</div>

				<div class="cell dates" role="cell">
					<span>с {{ formatDate(member.joinedDate) }}</span>
					<span v-if="member.leftDate" class="dates__left"
						>вышел {{ formatDate(member.leftDate) }}</span
					>
				</div>

				<div class="cell" role="cell">
					<UiBadge tone="navy">{{ partyRoleLabel[member.role] }}</UiBadge>
				</div>
			</UiRowMenu>

			<div v-if="!rows.length" class="table__empty">
				Таких участников нет. Нажми «Добавить», чтобы добавить игрока в пати.
			</div>
		</div>
	</div>

	<FormDialog
		:location="pages['admin-members'].children.add"
		:open="isAdding"
		:sections="[{ fields: addFields }]"
		:initial="addInitial"
		submit-label="Добавить"
		@close="isAdding = false"
		@change="onAddChange"
		@save="onAdd"
	/>

	<FormDialog
		:location="pages['admin-members'].children.edit"
		:open="!!editing"
		:title="editing?.login ?? ''"
		plain-title
		:sections="[{ fields }]"
		:initial
		@close="editingLogin = undefined"
		@save="onSave"
	>
		<template v-if="editing" #lead>
			<button
				type="button"
				class="avatar-upload"
				:disabled="!!avatarUpload || saving"
				:aria-busy="!!avatarUpload"
				:aria-label="editing.avatarUrl ? 'Заменить аватар' : 'Загрузить аватар'"
				:aria-describedby="avatarError ? 'avatar-upload-error' : undefined"
				@click="avatarInput?.click()"
			>
				<UiUserAvatar
					:name="membersStore.nameOf(editing.login)"
					:color="editing.color"
					:src="editing.avatarUrl"
					:size="36"
				/>
				<span class="avatar-upload__overlay" aria-hidden="true">
					<span v-if="avatarUpload" class="avatar-upload__spinner"></span>
					<UiIcon v-else name="upload" :size="16" />
				</span>
			</button>
			<input
				ref="avatar-input"
				type="file"
				:accept="AVATAR_ACCEPT"
				hidden
				@change="onAvatarFile"
			/>
		</template>
		<template v-if="avatarError" #title-after>
			<span id="avatar-upload-error" class="avatar-upload__error" role="alert">
				{{ avatarError }}
			</span>
		</template>
	</FormDialog>

	<ConfirmDialog
		:location="
			leaving
				? pages['admin-members'].children.leave
				: pages['admin-members'].children.remove
		"
		:open="!!removing"
		:title="
			removing && !leaving
				? `Удалить ${membersStore.nameOf(removing.login)} из пати?`
				: undefined
		"
		:text="
			leaving
				? `Ты выйдешь из партии «${sessionStore.season?.name ?? ''}».`
				: 'Участник выйдет из пати. Его записи в журнале останутся.'
		"
		:ok-label="leaving ? 'Выйти' : undefined"
		cancel-label="Оставить"
		:busy="partiesStore.busy"
		:confirm-disabled="!!removing && !!removeReason(removing)"
		@close="removing = undefined"
		@confirm="onRemove"
	/>

	<TransferCreatorDialog
		v-if="transferring && sessionStore.season"
		:location="pages['admin-members'].children.transferCreator"
		:party-id="sessionStore.season.id"
		:member="transferring"
		@close="transferring = undefined"
	/>
</template>

<style scoped>
.members {
	display: flex;
	flex-direction: column;
	gap: 16px;
}

.avatar-upload {
	position: relative;
	display: inline-flex;
	flex: none;
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
}

.avatar-upload:focus-visible {
	box-shadow: var(--shadow-focus);
}

.avatar-upload:disabled {
	cursor: default;
}

.avatar-upload__overlay {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;
	clip-path: var(--hex-clip);
	background: var(--surface-overlay);
	color: var(--fgg-mist);
	opacity: 0;
}

.avatar-upload:not(:disabled):hover .avatar-upload__overlay,
.avatar-upload:focus-visible .avatar-upload__overlay,
.avatar-upload[aria-busy='true'] .avatar-upload__overlay {
	opacity: 1;
}

.avatar-upload__spinner {
	width: 16px;
	height: 16px;
	border: 2px solid currentColor;
	border-right-color: transparent;
	border-radius: 50%;
	animation: avatar-upload-spin 800ms linear infinite;
}

@keyframes avatar-upload-spin {
	to {
		transform: rotate(360deg);
	}
}

@media (prefers-reduced-motion: reduce) {
	.avatar-upload__spinner {
		animation: none;
	}
}

.avatar-upload__error {
	color: var(--danger);
	font: var(--type-body-sm);
}

.table {
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

/* 60px on the right belong to the «⋯» button */
.row {
	display: grid;
	grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 150px 120px;
	gap: 16px;
	align-items: center;
	min-height: 56px;
	padding: 8px 60px 8px 20px;
	border-top: 1px solid var(--border-subtle);
}

.row--head {
	min-height: 0;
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

.row--dead .cell {
	opacity: 0.55;
}

.cell {
	min-width: 0;
}

.table__empty {
	padding: 16px 20px;
	font: var(--type-body-sm);
	color: var(--text-subtle);
	border-top: 1px solid var(--border-subtle);
}

.user {
	display: flex;
	align-items: center;
	gap: 10px;
}

.user__login {
	overflow: hidden;
	font: 600 15px / 1.45 var(--font-body);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.name {
	font: var(--type-body);
	color: var(--text-strong);
}

.name--empty {
	color: var(--text-subtle);
}

.dates {
	display: flex;
	flex-direction: column;
	gap: 2px;
	font: var(--type-body-sm);
	color: var(--text-body);
}

.dates__left {
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
