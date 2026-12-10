import { defineStore } from 'pinia'
import { useParametersStore } from './parametersStore'
import { useSessionStore } from './sessionStore'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type { Login, PartyMember } from '../api-facade/contracts'
import type { HttpErrorResponse } from '../api-facade/http'
import { StoreName } from '../enums/storeName'
import { useMembersStore } from './membersStore'
import { useToastStore } from './toastStore'

const codeOf = (e: unknown) => (e as Partial<HttpErrorResponse>).body?.code

export const useAdminSettingsStore = defineStore(
	StoreName.AdminSettings,
	() => {
		const members = ref<PartyMember[]>([])
		let membersLoadId = 0

		const addReason = computed(() => {
			const limit = useParametersStore().number('PartyMaximumMembers')
			return (
				useSessionStore().readOnlyReason ??
				(limit !== undefined &&
				members.value.filter((m) => !m.leftDate).length >= limit
					? 'Достигнут лимит участников партии'
					: undefined)
			)
		})
		const departureNote = async (login: Login) => {
			if (!useSessionStore().isAdmin) return ''
			await Promise.all([loadMembers(), useParametersStore().load()])
			const active = members.value.filter((m) => !m.leftDate)
			const others = active.filter((m) => m.login !== login)
			if (
				!active.find((m) => m.login === login)?.isAdmin ||
				others.some((m) => m.isAdmin)
			)
				return ''
			if (
				!others.length ||
				!useParametersStore().isOn('AdminSuccessionEnabled')
			)
				return 'В пати не останется администратора.'
			const next = others.reduce((a, b) =>
				Date.parse(a.joinedDate) <= Date.parse(b.joinedDate) ? a : b,
			)
			return `Админом станет ${useMembersStore().nameOf(next.login)}.`
		}
		const loadMembers = async () => {
			const id = ++membersLoadId
			const loaded = await api.admin.members.list()

			if (id === membersLoadId) members.value = loaded
		}

		/**
		 * The two refusals the admin can fix by retyping the login are returned for
		 * the field to show; any other failure is a toast here.
		 */
		const addMember = async (
			login: Login,
			color: string,
		): Promise<'added' | 'not-found' | 'already-member' | 'failed'> => {
			if (addReason.value) return 'failed'
			const toast = useToastStore()

			try {
				await api.admin.members.add(login, color)
				toast.show('Игрок добавлен', login)
				await loadMembers()
				return 'added'
			} catch (e) {
				const code = codeOf(e)

				if (code === 'USER_LOGIN_NOT_FOUND') return 'not-found'
				if (code === 'MEMBER_ALREADY_EXISTS') return 'already-member'

				toast.error(e)
				return 'failed'
			}
		}

		const updateMember = async (
			member: PartyMember,
			input: { displayName: string | null; isAdmin: boolean; color: string },
		) => {
			const toast = useToastStore()

			try {
				await api.admin.members.update(member.login, input)
				await Promise.all([loadMembers(), useMembersStore().load()])
				// after the reload, so a renamed member is named by the new name
				toast.show('Сохранено', useMembersStore().nameOf(member.login))
				return true
			} catch (e) {
				if (codeOf(e) === 'OWN_ADMIN_RIGHTS_REVOKE') {
					toast.show(
						'Нельзя снять админа',
						'Права админа с себя снять нельзя.',
						'danger',
					)
				} else {
					toast.error(e)
				}

				return false
			}
		}

		const removeMember = async (member: PartyMember) => {
			const toast = useToastStore()

			try {
				await api.admin.members.remove(member.login)
				toast.show(
					'Удалён из пати',
					useMembersStore().nameOf(member.login),
					'info',
				)
				await Promise.all([loadMembers(), useMembersStore().load()])
			} catch (e) {
				toast.error(e)
			}
		}

		const changeMemberAvatar = async (login: Login, file: File) => {
			const toast = useToastStore()

			try {
				await api.admin.members.changeAvatar(login, file)
				await Promise.all([loadMembers(), useMembersStore().load()])
				toast.show('Аватар обновлён', useMembersStore().nameOf(login))
			} catch (e) {
				toast.error(e)
			}
		}

		const restoreMember = async (member: PartyMember) => {
			if (addReason.value) return
			const toast = useToastStore()

			try {
				await api.admin.members.restore(member.login)
				toast.show(
					'Игрок вернулся в пати',
					useMembersStore().nameOf(member.login),
				)
				await Promise.all([loadMembers(), useMembersStore().load()])
			} catch (e) {
				toast.error(e)
			}
		}

		return {
			addReason,
			departureNote,
			members,
			loadMembers,
			addMember,
			updateMember,
			changeMemberAvatar,
			removeMember,
			restoreMember,
		}
	},
)
