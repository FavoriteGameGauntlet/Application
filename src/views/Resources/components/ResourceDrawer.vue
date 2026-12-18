<script setup lang="ts">
import UiChange from '../../../components/ui/UiChange.vue'
import { useResourceCard } from '../../../composables/useResourceCard'
import { onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import CatalogEntryDrawer from '../../../components/CatalogEntryDrawer.vue'
import CatalogEntryCard from '../../../components/CatalogEntryCard.vue'
import JournalSourceLabel from '../../../components/JournalSourceLabel.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiUserAvatar from '../../../components/ui/UiUserAvatar.vue'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
import { resourceInterface } from '../../../interface/application'
import { useMembersStore } from '../../../stores/membersStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { formatMoment } from '../../../utils/format'
import ItemSelection from './ItemSelection.vue'
import type { ResourceRow } from './resourceRows'

const { trigger } = useResourceCard()

defineProps<{
	user: string
	row: ResourceRow
	commands: RowMenuItems[number][]
}>()
const emit = defineEmits<{ close: [] }>()
const itemId = defineModel<number>()
const members = useMembersStore()
const store = useResourcesStore()
const owner = useTemplateRef('owner')
function onKeydown(event: KeyboardEvent) {
	if (
		event.key !== 'Escape' ||
		event.defaultPrevented ||
		event.isComposing ||
		document.querySelector('[aria-modal="true"]')
	)
		return
	event.preventDefault()
	emit('close')
}
onMounted(() => {
	owner.value?.focus({ preventScroll: true })
	window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>
<template>
	<CatalogEntryDrawer
		@keydown.esc="onKeydown"
		:location="
			resourceInterface[row.kind === 'pending' ? 'effects' : row.kind].children
				.card
		"
		@close="emit('close')"
	>
		<template #toolbar>
			<UiUserAvatar
				:name="members.nameOf(user)"
				:color="members.colorOf(user)"
				:src="members.avatarOf(user)"
				:size="28"
			/>
			<span class="owner" ref="owner" tabindex="-1">{{
				members.nameOf(user)
			}}</span>
		</template>
		<CatalogEntryCard
			drawer
			v-if="row.entry"
			:view="row.kind === 'pending' ? 'effects' : row.kind"
			:entry="row.entry"
		/>
		<div v-else class="fallback">
			<strong>{{ row.name }}</strong>
			<span v-if="row.description">{{ row.description }}</span>
			<template v-if="row.kind === 'pending'">
				<div
					class="fact"
					v-bind="trigger(line.resource)"
					v-for="(line, i) in row.lines"
					:key="i"
				>
					<span>{{ line.recipient }}</span>
					<UiChange preview="passive" :change="line" />
				</div>
				<span v-if="row.change.isManualChange">Ручное изменение</span>
			</template>
		</div>
		<div class="detail">
			<template v-if="row.kind === 'items'">
				<span class="caption">Осталось применений</span>
				<ItemSelection v-model="itemId" :copies="row.copies" />
			</template>
			<div
				v-else-if="row.kind === 'perks' && row.perk.usesMax !== undefined"
				class="fact"
			>
				<span>Осталось применений</span>
				<UiCounter
					label="Осталось применений"
					show-meter
					:max="row.perk.usesMax"
					:value="row.perk.usesLeft ?? 0"
				/>
			</div>
			<template v-else-if="row.kind === 'effects'">
				<div class="fact">
					<span>Источник</span>
					<JournalSourceLabel
						v-if="row.effect.source"
						:source="row.effect.source"
					/><span v-else>{{
						row.effect.sourceUnavailable ? 'Скрыт' : '—'
					}}</span>
				</div>
				<div v-if="row.effect.remainingTime !== null" class="fact">
					<span>Осталось времени</span
					><b>{{ store.effectTimeLeft(user, row.effect) }}</b>
				</div>
			</template>
			<div v-else-if="row.kind === 'pending'" class="fact">
				<span>Завершён</span><b>{{ formatMoment(row.change.completedDate) }}</b>
			</div>
		</div>
		<template v-if="commands.length" #footer>
			<footer>
				<UiButton
					v-for="action in commands"
					:key="action.label"
					:variant="action.danger ? 'outline' : 'primary'"
					:class="{ danger: action.danger }"
					:title="action.disabledReason"
					:disabled="!!action.disabledReason"
					@click="action.select()"
					>{{ action.label }}</UiButton
				>
			</footer>
		</template>
	</CatalogEntryDrawer>
</template>
<style scoped>
.owner,
.detail,
.fallback {
	font: var(--type-body-sm);
	overflow-wrap: anywhere;
}
.owner {
	font-weight: var(--fw-semibold);
}
.fallback,
.detail {
	display: grid;
	gap: var(--space-2);
	padding: 0 var(--space-6) var(--space-6);
}
.fallback {
	padding-top: var(--space-6);
}
.fallback strong {
	font: var(--type-h3);
}
.fact,
footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-3);
}
.fact > span:first-child {
	color: var(--text-muted);
}
.caption {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	margin-bottom: var(--space-1);
}
footer {
	padding: var(--space-4) var(--space-5);
	border-top: 1px solid var(--border-subtle);
	flex-wrap: wrap;
}
footer .danger {
	color: var(--danger-text);
	border-color: var(--danger);
}
</style>
