<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import { useEditorTarget } from '../../composables/useEditorDraft'
import { usePageState } from '../../composables/usePageState'
import { useAdminRows } from './components/useAdminRows'
import { choices } from '../../components/filterOptions'
import { column } from './components/sort'
import UiPicker from '../../components/ui/UiPicker.vue'
import AdminList from './components/AdminList.vue'
import { memberDisplayNameMaxLength } from '../../constants/nameLimits'
import { interfacePages as pages } from '../../interface/application'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Login, PartyMember } from '../../api-facade/contracts'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import TransferCreatorDialog from '../../components/TransferCreatorDialog.vue'
import type { FormField, FormValues } from '../../components/formDialog'
import FormDialog from '../../components/FormDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import MemberIdentity from '../../components/MemberIdentity.vue'
import UiIcon from '../../components/ui/UiIcon.vue'
import type { RowMenuItems } from '../../components/ui/UiRowMenu.vue'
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

const { previewPlayer, trigger } = useResourceCard()
const store = useAdminSettingsStore()
const partiesStore = usePartiesStore()
const sessionStore = useSessionStore()
const membersStore = useMembersStore()
const router = useRouter()
const toastStore = useToastStore()

const editor = useEditorTarget<{ login?: Login }>()
const editingLogin = computed({
	get: () => editor.value?.login,
	set: (login: Login | undefined) => {
		editor.value = login ? { login } : undefined
	},
})
const editing = computed(() =>
	store.members.find((member) => member.login === editingLogin.value),
)
const avatarInput = useTemplateRef<HTMLInputElement>('avatar-input')
const avatarError = ref<string>()
const avatarUpload = shallowRef<Promise<void>>()
const saving = usePageState('saving', false)
const removing = ref<PartyMember>()
const leaving = computed(() => removing.value?.login === sessionStore.login)
const transferring = ref<PartyMember>()
const isAdding = computed({
	get: () => !!editor.value && !editor.value.login,
	set: (adding: boolean) => {
		editor.value = adding ? {} : undefined
	},
})
/** the refusal of the last «Добавить», for the login that was typed */
const addError = ref<string>()
let refusedLogin = ''

const query = usePageState('query', '')
const role = usePageState('role', '')
const membership = usePageState('membership', '')
function clearFilters() {
	role.value = ''
	membership.value = ''
}
const roles = choices(
	['admins', 'Все с правами админа'],
	['creator', 'Создатель'],
	['admin', 'Админ'],
	['user', 'Игрок'],
)
const states = choices(['here', 'В партии'], ['left', 'Вышли'])
const matchesRole = (m: PartyMember, r: string) =>
	!r || (r === 'admins' ? hasPartyAdminRights(m.role) : m.role === r)
const matchesState = (m: PartyMember, state: string) =>
	!state || (state === 'left' ? !!m.leftDate : !m.leftDate)
const inFilter = (m: PartyMember) =>
	matchesRole(m, role.value) && matchesState(m, membership.value)
const col = column<PartyMember>
const columns = [
	col('Участник', (m) => m.displayName || m.login),
	col('Роль', (m) => partyRoleLabel[m.role]),
	col('Участие', (m) => Number(!!m.leftDate)),
	col('Вступил', (m) => m.joinedDate, true),
	col('Вышел', (m) => m.leftDate, true),
]
const current = computed(() => store.members.filter((m) => !m.leftDate))

/** those who left stay in the list so that an admin can bring them back */
const rows = computed(() => {
	const q = query.value.trim().toLowerCase()

	return store.members.filter(
		(m) =>
			inFilter(m) &&
			(!q ||
				m.login.toLowerCase().includes(q) ||
				m.displayName?.toLowerCase().includes(q)),
	)
})

function removeReason(member: PartyMember) {
	if (member.login === sessionStore.login)
		return leavePartyReason(sessionStore.season?.role ?? member.role)
	if (member.leftDate) return 'Участник выбыл из партии'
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
				? 'Участник выбыл из партии'
				: sessionStore.readOnlyReason,
			select: () => {
				avatarError.value = undefined
				editingLogin.value = member.login
			},
		},
		{
			label: 'Вернуть в партию',
			icon: 'rotate-ccw',
			disabledReason: member.leftDate
				? store.addReason
				: 'Участник уже в партии',
			select: () => store.restoreMember(member),
		},
		{
			label: 'Передать роль создателя',
			icon: 'arrow-left-right',
			disabledReason: sessionStore.isCreator
				? creatorRecipientReason(member)
				: creatorOnlyReason,
			select: () => {
				transferring.value = member
			},
		},
		{
			label: ownRow ? 'Выйти из партии' : 'Удалить из партии',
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
	label: 'Админ партии',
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
	if (saving.value || sessionStore.isReadOnly) return
	saving.value = true
	try {
		const login = String(values.login).trim()
		const result = await store.addMember(
			login,
			String(values.color),
			sessionStore.isCreator && values.isAdmin === true,
		)

		refusedLogin = login

		if (result === 'added') {
			savedId.value = login
			isAdding.value = false
		} else if (result === 'not-found') {
			addError.value = `Игрока ${login} нет. Проверь логин: он должен быть зарегистрирован.`
		} else if (result === 'already-member') {
			// the backend refuses a member who left as well
			addError.value = `${login} уже есть в списке. Если он вышел из партии, верни его в списке.`
		}
	} finally {
		saving.value = false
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

		if (ok && editingLogin.value === member.login) {
			savedId.value = member.login
			editingLogin.value = undefined
		}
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

const { loadingRows, failedRows, loadRows } = useAdminRows(() =>
	store.loadMembers(),
)
watch(() => sessionStore.season?.role, loadRows, { immediate: true })
const savedId = usePageState<number | string>('saved')
</script>

<template>
	<AdminList
		:editor-id="editingLogin"
		:identify="(m) => m.login"
		:name="(m) => m.displayName || m.login"
		:preview-source="(m) => ({ kind: 'player', login: m.login })"
		:summary="(m) => (m.leftDate ? 'Вышел' : partyRoleLabel[m.role])"
		:menu="menuOf"
		:disabled-reason="partiesStore.busy ? 'Выполняется запрос' : undefined"
		@clear="clearFilters"
		motif="members"
		:rows="rows"
		v-model:query="query"
		:add-disabled-reason="store.addReason"
		:location="pages['admin-members']"
		@add="openAdd"
		:filters="[role, membership]"
		:columns="columns"
		title="Участники"
		empty="Таких участников нет."
		:busy="loadingRows"
		:error="failedRows ? 'Не удалось загрузить участников.' : undefined"
		@retry="loadRows"
	>
		<template #fields>
			<UiPicker v-model="role" :active="!!role" label="Роль" :options="roles" />
			<UiPicker
				v-model="membership"
				:active="!!membership"
				label="Участие"
				:options="states"
			/>
		</template>
		<template #heading="{ row: member }">
			<MemberIdentity
				v-bind="trigger({ kind: 'player', login: member.login })"
				:member="{ user: member, displayName: member.displayName }"
			/>
		</template>
		<template #default="{ row: member }">
			<h3>Роль</h3>
			<UiBadge>{{ partyRoleLabel[member.role] }}</UiBadge>
			<h3>Участие</h3>
			<UiBadge dot :tone="member.leftDate ? 'neutral' : 'success'">{{
				member.leftDate ? 'Вышел' : 'В партии'
			}}</UiBadge>
			<h3>Вступил</h3>
			{{ formatDate(member.joinedDate) }}
			<template v-if="member.leftDate">
				<h3>Вышел</h3>
				{{ formatDate(member.leftDate) }}</template
			>
		</template>
		<template #editor v-if="editing || isAdding">
			<FormDialog
				inline
				:busy="saving"
				:location="pages['admin-members'].children.add"
				v-if="isAdding"
				:open="isAdding"
				:sections="[{ fields: addFields }]"
				:initial="addInitial"
				submit-label="Добавить"
				@close="isAdding = false"
				@change="onAddChange"
				@save="onAdd"
			/>

			<FormDialog
				inline
				:busy="saving"
				:location="pages['admin-members'].children.edit"
				v-if="editing"
				:open="!!editing"
				:title="editing.login"
				:title-resource="{ kind: 'player', login: editing.login }"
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
						v-bind="previewPlayer(editing.login)"
						:disabled="!!avatarUpload || saving"
						:aria-busy="!!avatarUpload"
						:aria-label="
							editing.avatarUrl ? 'Заменить аватар' : 'Загрузить аватар'
						"
						:aria-describedby="avatarError ? 'avatar-upload-error' : undefined"
						@click="avatarInput?.click()"
					>
						<UiUserAvatar
							title=""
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
					<span
						id="avatar-upload-error"
						class="avatar-upload__error"
						role="alert"
					>
						{{ avatarError }}
					</span>
				</template>
			</FormDialog>
		</template>
	</AdminList>
	<ConfirmDialog
		:location="
			leaving
				? pages['admin-members'].children.leave
				: pages['admin-members'].children.remove
		"
		:open="!!removing"
		:title-resource="
			removing && !leaving
				? { kind: 'player', login: removing.login }
				: undefined
		"
		:title="
			removing && !leaving
				? `Удалить ${membersStore.nameOf(removing.login)} из партии?`
				: undefined
		"
		:text="
			leaving
				? `Ты выйдешь из партии «${sessionStore.season?.name ?? ''}».`
				: 'Участник выйдет из партии. Его записи в журнале останутся.'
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
</style>
