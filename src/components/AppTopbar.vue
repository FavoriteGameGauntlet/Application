<script setup lang="ts">
import { useRouter } from 'vue-router'
import TopbarControls from './TopbarControls.vue'
import UiBadge from './ui/UiBadge.vue'
import UiIconButton from './ui/UiIconButton.vue'
import { RouteName } from '../router/routeNames'
import { useMiniModeStore } from '../stores/miniModeStore'
import { useSessionStore } from '../stores/sessionStore'
import { partyInterface } from '../interface/application'
import { partyRoleLabel } from '../utils/partyRole'

import AppLogo from './AppLogo.vue'
defineProps<{ inParty?: boolean; admin?: boolean }>()
const router = useRouter()
const miniModeStore = useMiniModeStore()
const sessionStore = useSessionStore()
</script>

<template>
	<header class="topbar">
		<AppLogo v-if="!inParty || admin" :height="32" home-link />
		<button
			v-if="inParty"
			class="season"
			type="button"
			title="Сменить пати"
			@click="router.push({ name: RouteName.Parties })"
		>
			<span>{{ sessionStore.season?.name }}</span>
		</button>

		<UiBadge v-if="inParty && sessionStore.season" tone="navy">{{
			partyRoleLabel[sessionStore.season.role]
		}}</UiBadge>

		<div class="topbar__spacer"></div>
		<slot />

		<UiIconButton
			v-if="inParty && sessionStore.season?.access.canRead !== false"
			icon="minimize-2"
			:label="partyInterface.children.miniTimer.label"
			@click="miniModeStore.toggle()"
		/>

		<TopbarControls :in-party />
	</header>
</template>

<style scoped>
.topbar {
	position: relative;
	z-index: 10;
	display: flex;
	flex: none;
	align-items: center;
	gap: 12px;
	height: var(--topbar-h);
	padding: 0 24px;
	background: var(--surface-card);
	border-bottom: 1px solid var(--border-subtle);
}

.topbar__spacer {
	flex: 1;
}

.season {
	display: flex;
	align-items: center;
	min-width: 0;
	height: 40px;
	padding: 0 10px;
	margin-left: -10px;
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
	background: transparent;
	border-radius: var(--radius-sm);
	cursor: pointer;
	transition: background 120ms ease-out;
}

.season span {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.season:hover {
	background: var(--surface-sunken);
}

.season:active {
	transform: translateY(1px);
}
</style>
