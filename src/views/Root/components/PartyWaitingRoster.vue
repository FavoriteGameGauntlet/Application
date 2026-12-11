<script setup lang="ts">
import { onMounted, ref } from 'vue'
import MemberIdentity from '../../../components/MemberIdentity.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiTableCount from '../../../components/ui/UiTableCount.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import { partyInterface } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'

const members = useMembersStore()
const label = partyInterface.children.startBanner.children.roster.label
const expanded = ref(false)
const state = ref<'loading' | 'ready' | 'failed'>('loading')

const load = async () => {
	state.value = 'loading'
	try {
		await members.load()
		state.value = 'ready'
	} catch {
		state.value = 'failed'
	}
}

onMounted(load)
</script>

<template>
	<section class="roster">
		<button
			class="roster__head"
			type="button"
			:aria-expanded="expanded"
			aria-controls="waiting-roster"
			@click="expanded = !expanded"
		>
			<span>
				<span>{{ label }}</span>
				<UiTableCount
					:value="state === 'ready' ? members.list.length : 0"
					label="Количество участников"
				/>
			</span>
			<UiIcon class="roster__arrow" name="chevron-down" :size="18" />
		</button>
		<div v-show="expanded" id="waiting-roster" class="roster__panel">
			<UiScrollArea
				v-if="state === 'ready' && members.list.length"
				class="roster__rows"
				role="table"
				:aria-label="label"
				tabindex="0"
			>
				<div
					v-for="member in members.list"
					:key="member.user.login"
					class="roster__row"
					role="row"
				>
					<MemberIdentity :member role="cell" />
				</div>
			</UiScrollArea>
			<p v-else-if="state !== 'failed'" class="roster__message" role="status">
				{{ state === 'loading' ? 'Загрузка…' : 'В пати пока нет игроков.' }}
			</p>
			<div v-else class="roster__message">
				<span role="status">Не удалось загрузить участников</span>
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
	display: flex;
	flex: none;
	width: 100%;
	text-align: start;
	align-items: center;
	gap: 12px;
	height: var(--table-title-height);
	padding: 12px 20px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
	cursor: pointer;
}

.roster__head:focus-visible,
.roster__rows:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
}

.roster__arrow {
	margin-inline-start: auto;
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
	padding: 12px 20px;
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
