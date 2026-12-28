<script setup lang="ts">
import { compareText } from '../../../utils/alphabetical'
import { computed, onMounted, ref } from 'vue'
import { errorMessage } from '../../../api-facade/errors'
import MemberIdentity from '../../../components/MemberIdentity.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiRowMenu from '../../../components/ui/UiRowMenu.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import { partyInterface } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'

const members = useMembersStore()
const roster = computed(() =>
	[...members.list].sort((a, b) =>
		compareText(a.displayName ?? a.user.login, b.displayName ?? b.user.login),
	),
)
const label = partyInterface.children.startBanner.children.roster.label
const expanded = ref(false)
const failure = ref('')
const state = ref<'loading' | 'ready' | 'failed'>('loading')

const load = async () => {
	state.value = 'loading'
	try {
		await members.load()
		state.value = 'ready'
	} catch (e) {
		failure.value = errorMessage(e)
		state.value = 'failed'
	}
}

onMounted(load)
</script>

<template>
	<section class="roster">
		<UiTableHeader
			class="roster__head"
			as="button"
			:title="label"
			:count="state === 'ready' ? members.list.length : 0"
			count-label="Количество участников"
			:aria-expanded="expanded"
			aria-controls="waiting-roster"
			@click="expanded = !expanded"
		>
			<template #actions>
				<UiIcon class="roster__arrow" name="chevron-down" :size="18" />
			</template>
		</UiTableHeader>
		<div v-show="expanded" id="waiting-roster" class="roster__panel">
			<UiScrollArea
				v-if="state === 'ready' && members.list.length"
				class="roster__rows"
				role="table"
				:aria-label="label"
				tabindex="0"
			>
				<UiRowMenu
					v-for="member in roster"
					:key="member.user.login"
					class="roster__row"
					role="row"
				>
					<MemberIdentity :member role="cell" />
				</UiRowMenu>
			</UiScrollArea>
			<p v-else-if="state !== 'failed'" class="roster__message" role="status">
				{{ state === 'loading' ? 'Загрузка…' : 'В партии пока нет игроков.' }}
			</p>
			<div v-else class="roster__message">
				<span role="status">{{ failure }}</span>
				<UiButton size="sm" variant="outline" type="button" @click="load"
					>Повторить</UiButton
				>
			</div>
		</div>
	</section>
</template>

<style scoped>
.roster {
	display: flex;
	flex-direction: column;
	flex: 0 1 auto;
	min-height: 0;
	width: 100%;
	overflow: hidden;
	text-align: start;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.roster__head {
	width: 100%;
	text-align: start;
	color: var(--text-muted);
	background: var(--surface-sunken);
	cursor: pointer;
}

.roster__head:focus-visible,
.roster__rows:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
}

.roster__head[aria-expanded='true'] .roster__arrow {
	transform: rotate(180deg);
}

.roster__panel {
	display: flex;
	flex-direction: column;
	min-height: 0;
}

.roster__rows {
	max-height: clamp(132px, 34dvh, 296px);
	border-top: 1px solid var(--border-subtle);
}

.roster__row {
	display: flex;
	align-items: center;
	min-height: 64px;
	padding: 12px 60px 12px 20px;
}

.roster__row + .roster__row {
	border-top: 1px solid var(--border-subtle);
}

.roster__message {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	margin: 0;
	padding: 16px 20px;
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
