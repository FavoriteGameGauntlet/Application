<script setup lang="ts">
import AvatarPreview from './AvatarPreview.vue'
import { computed, ref } from 'vue'
import type { Member } from '../api-facade/contracts'
import UiUserAvatar from './ui/UiUserAvatar.vue'

const { member, preview } = defineProps<{
	preview?: boolean
	member: Pick<Member, 'displayName' | 'user'>
}>()
const failedSrc = ref<string>()
const previewSrc = computed(() =>
	preview && member.user.avatarUrl !== failedSrc.value
		? member.user.avatarUrl
		: undefined,
)
const name = computed(() => member.displayName ?? member.user.login)
</script>

<template>
	<span class="user" :class="{ preview }">
		<span v-if="previewSrc" class="user__preview">
			<AvatarPreview
				:src="previewSrc"
				:name
				@error="failedSrc = previewSrc ?? undefined"
			/>
		</span>
		<UiUserAvatar
			v-else
			title=""
			:name
			:color="member.user.color"
			:src="preview ? null : member.user.avatarUrl"
			:size="28"
		/>
		<span class="user__text">
			<span class="user__line">
				<span class="user__name" data-card-label>{{ name }}</span>
				<slot />
			</span>
			<span v-if="!preview && member.displayName" class="user__login">{{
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
.preview {
	flex-direction: column;
	gap: var(--space-3);
}
.user__preview {
	width: 100%;
}
.user__preview img {
	border-radius: var(--radius-md);
}
.preview .user__text {
	max-width: 100%;
}
.preview .user__line {
	flex-direction: column;
}
.preview .user__name {
	font: 700 21px/1.25 var(--font-body);
	text-wrap: balance;
	white-space: normal;
	overflow-wrap: anywhere;
}
</style>
