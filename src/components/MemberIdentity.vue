<script setup lang="ts">
import { computed } from 'vue'
import type { Member } from '../api-facade/contracts'
import UiUserAvatar from './ui/UiUserAvatar.vue'

const { member } = defineProps<{
	wrap?: boolean
	member: Pick<Member, 'displayName' | 'user'>
}>()
const name = computed(() => member.displayName ?? member.user.login)
</script>

<template>
	<span class="user" :class="{ wrap }">
		<UiUserAvatar
			title=""
			:name
			:color="member.user.color"
			:src="member.user.avatarUrl"
			:size="28"
		/>
		<span class="user__text">
			<span class="user__line">
				<span class="user__name" data-card-label>{{ name }}</span>
				<slot />
			</span>
			<span v-if="member.displayName" class="user__login">{{
				member.user.login
			}}</span>
		</span>
	</span>
</template>

<style scoped>
.user {
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;
}

.user__text {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.user__line {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.user__name {
	overflow: hidden;
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.user__login {
	overflow: hidden;
	font: var(--type-caption);
	color: var(--text-muted);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.wrap .user__name,
.wrap .user__login {
	white-space: normal;
	overflow-wrap: anywhere;
}
</style>
