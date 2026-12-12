<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../api-facade/api'
import type { PartyMember } from '../api-facade/contracts'
import type { InterfaceLocation } from '../interface/locations'
import { usePartiesStore } from '../stores/partiesStore'
import { useToastStore } from '../stores/toastStore'
import { creatorRecipientReason } from '../utils/partyRole'
import ConfirmDialog from './ConfirmDialog.vue'
import UiButton from './ui/UiButton.vue'
import UiPicker from './ui/UiPicker.vue'

const { partyId, member } = defineProps<{
	location: InterfaceLocation
	partyId: number
	member?: PartyMember
}>()
const emit = defineEmits<{ close: [] }>()
const parties = usePartiesStore()
const toast = useToastStore()
const members = ref<PartyMember[]>([])
const login = ref('')
const loading = ref(false)
const failed = ref(false)
const recipient = computed(
	() =>
		member ??
		members.value.find((candidate) => candidate.login === login.value),
)
const options = computed(() =>
	members.value.map(({ login, displayName }) => ({
		value: login,
		label: displayName ?? login,
		hint: displayName && displayName !== login ? login : undefined,
	})),
)

async function loadMembers() {
	loading.value = true
	failed.value = false
	try {
		const roster = await api.admin.members.list(partyId)
		members.value = roster.filter(
			(candidate) => !creatorRecipientReason(candidate),
		)
	} catch (error) {
		failed.value = true
		toast.error(error)
	} finally {
		loading.value = false
	}
}

async function transfer() {
	const selected = recipient.value
	if (!selected || creatorRecipientReason(selected)) return

	try {
		if (await parties.transferCreator(partyId, selected.login)) {
			toast.show(
				'Роль Создателя передана',
				selected.displayName ?? selected.login,
			)
			emit('close')
		}
	} catch (error) {
		toast.error(error)
	}
}

onMounted(() => {
	if (!member) void loadMembers()
})
</script>

<template>
	<ConfirmDialog
		:location
		open
		:text="
			member
				? `${member.displayName ?? member.login} получит роль Создателя. Ты станешь админом.`
				: 'После передачи ты станешь админом.'
		"
		ok-label="Передать роль"
		:busy="parties.busy"
		:confirm-disabled="!recipient || !!creatorRecipientReason(recipient)"
		@close="emit('close')"
		@confirm="transfer"
	>
		<template v-if="!member" #details>
			<div class="recipient">
				<UiPicker
					v-if="options.length"
					v-model="login"
					label="Кому передать роль"
					:options
					:disabled="parties.busy"
					show-selected-hint
				/>
				<p v-else-if="loading" role="status">Загружаем участников…</p>
				<template v-else-if="failed">
					<p role="status">Не удалось загрузить участников</p>
					<UiButton variant="outline" size="sm" @click="loadMembers"
						>Повторить загрузку</UiButton
					>
				</template>
				<p v-else role="status">В партии пока нет других участников</p>
			</div>
		</template>
	</ConfirmDialog>
</template>

<style scoped>
.recipient {
	display: grid;
	justify-items: start;
	gap: var(--space-2);
	margin-top: var(--space-4);
}

.recipient p {
	margin: 0;
}

.recipient > .ui-picker-field {
	width: 100%;
}
</style>
