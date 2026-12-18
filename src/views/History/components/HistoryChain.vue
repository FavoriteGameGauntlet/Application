<script setup lang="ts">
import UiChange from '../../../components/ui/UiChange.vue'
import {
	useResourceCard,
	historyCard,
} from '../../../composables/useResourceCard'
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { JournalEntry } from '../../../api-facade/contracts'
import HistoryChainList from './HistoryChainList.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import { interfacePages } from '../../../interface/application'
import { useJournalStore } from '../../../stores/journalStore'
import { useManualStore } from '../../../stores/manualStore'
import { useMembersStore } from '../../../stores/membersStore'
import { useToastStore } from '../../../stores/toastStore'
import { formatHistoryMoment } from '../../../utils/calendar'
import { historyDetails, historyEventTitle } from '../../../utils/historyEvent'

const { previewLabel, trigger } = useResourceCard()

const { entry } = defineProps<{ entry: JournalEntry }>()
const emit = defineEmits<{ close: []; select: [entry: JournalEntry] }>()
const location = interfacePages.history.children.chain
const journal = useJournalStore()
const manual = useManualStore()
const members = useMembersStore()
const toast = useToastStore()
const chain = ref<JournalEntry[]>([])
const pending = ref(false)
const failed = ref(false)
const attempt = ref(0)
const details = computed(() => historyDetails(entry, members.nameOf))
const parent = computed(() =>
	chain.value.find((e) => e.id === entry.parent?.eventId),
)
const linkLabel = computed(() =>
	entry.parent?.kind === 'correction' ? 'Исправляет' : 'Причина',
)
const origin = ref(entry.id)
watch(
	() => entry.id,
	(id) => {
		if (!chain.value.some((e) => e.id === id)) origin.value = id
	},
)
watch(
	[origin, attempt, () => journal.revision],
	async ([id], _, onCleanup) => {
		let active = true
		onCleanup(() => {
			active = false
		})
		pending.value = true
		failed.value = false
		chain.value = []
		try {
			const events = await journal.chain(id)
			if (active) chain.value = events
		} catch (e) {
			if (active) {
				failed.value = true
				toast.error(e)
			}
		} finally {
			if (active) pending.value = false
		}
	},
	{ immediate: true },
)

let request = 0
watch(
	() => entry.id,
	() => {
		request++
	},
	{ flush: 'sync' },
)
onScopeDispose(() => {
	request++
})
const openParent = async () => {
	const id = entry.parent?.eventId
	if (id == null) return
	if (parent.value) {
		emit('select', parent.value)
		return
	}
	const own = ++request
	try {
		const target = await journal.get(id)
		if (own === request) emit('select', target)
	} catch (e) {
		if (own === request) toast.error(e)
	}
}
</script>
<template>
	<UiScrollArea
		class="chain"
		role="region"
		:aria-label="location.label"
		@keydown.esc.stop="emit('close')"
	>
		<header class="chain__head">
			<h2>{{ location.label }}</h2>
			<button
				class="close"
				type="button"
				aria-label="Закрыть цепочку"
				@click="emit('close')"
			>
				<UiIcon name="x" :size="18" />
			</button>
		</header>
		<div v-if="pending" class="chain__status" role="status">
			Загрузка цепочки…
		</div>
		<div v-else-if="failed" class="chain__status" role="status">
			Не удалось загрузить цепочку
			<UiButton size="sm" variant="outline" @click="attempt++"
				>Повторить</UiButton
			>
		</div>
		<HistoryChainList
			v-else
			:events="chain"
			:selected="entry.id"
			@select="emit('select', $event)"
		/>
		<section class="details">
			<h3>{{ location.children.details.label }}</h3>
			<dl>
				<dt>Время</dt>
				<dd>
					<time :datetime="entry.createdDate">{{
						formatHistoryMoment(entry.createdDate)
					}}</time>
				</dd>
				<template v-for="fact in details" :key="fact.label"
					><dt>{{ fact.label }}</dt>
					<dd v-bind="trigger(fact.resource)">
						<UiChange
							v-if="fact.change && typeof fact.value === 'number'"
							:change="fact.value"
						/><template v-else>{{ fact.value }}</template>
					</dd></template
				>
			</dl>
			<UiButton
				full-width
				variant="outline"
				type="button"
				:disabled="entry.parent?.eventId == null"
				@click="openParent"
				v-bind="previewLabel(parent && historyCard(parent))"
			>
				<span v-if="!entry.parent">Нет причины</span>
				<template v-else-if="entry.parent.eventId != null">
					<span class="relation__label">{{ linkLabel }}</span>
					<span
						class="relation__event"
						data-card-label
						:title="parent && historyEventTitle(parent)"
						>{{ parent ? historyEventTitle(parent) : 'Открыть событие' }}</span
					>
				</template>
				<span v-else class="relation__hidden">{{
					entry.parent.kind === 'correction'
						? 'Исправляемое событие скрыто'
						: 'Причина скрыта'
				}}</span>
			</UiButton>
			<UiButton
				v-if="manual.canAccess"
				full-width
				variant="outline"
				icon="pencil"
				@click="manual.startFix(entry)"
				>Исправить</UiButton
			>
		</section>
	</UiScrollArea>
</template>
<style scoped>
.chain {
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	min-width: 0;
}
.chain__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: var(--space-4) var(--space-5);
	border-bottom: 1px solid var(--border-subtle);
}
h2,
h3 {
	margin: 0;
	font: var(--type-h4);
	color: var(--text-strong);
}
.close {
	background: none;
	color: var(--text-muted);
	border: 0;
	cursor: pointer;
	padding: var(--space-2);
}
.close:hover {
	background: var(--surface-sunken);
}
.details,
.chain__status {
	display: grid;
	justify-items: start;
	gap: var(--space-3);
	padding: var(--space-4) var(--space-5);
	font: var(--type-body-sm);
}
.details {
	grid-template-columns: minmax(0, 1fr);
	border-top: 1px solid var(--border-subtle);
}
dl {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	gap: var(--space-2) var(--space-3);
	width: 100%;
	margin: 0;
}
dt {
	color: var(--text-muted);
}
dd {
	margin: 0;
	text-align: right;
	overflow-wrap: anywhere;
}
.relation__label {
	color: var(--text-muted);
}
.relation__hidden {
	white-space: normal;
}
.relation__event {
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>
