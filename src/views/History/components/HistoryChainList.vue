<script setup lang="ts">
import {
	useResourceCard,
	historyCard,
} from '../../../composables/useResourceCard'
import { computed, ref, useId, useTemplateRef, watchPostEffect } from 'vue'
import type { JournalEntry } from '../../../api-facade/contracts'
import HistoryEventSummary from '../../../components/HistoryEventSummary.vue'
import { useMembersStore } from '../../../stores/membersStore'
import { dayOf, formatHistoryDay, timeOf } from '../../../utils/calendar'
import { otherParticipant } from '../../../utils/historyEvent'

const { previewLabel, previewPlayer } = useResourceCard()

const { events, selected } = defineProps<{
	events: JournalEntry[]
	selected: number
}>()
const emit = defineEmits<{ select: [event: JournalEntry] }>()
const members = useMembersStore()
const list = useTemplateRef<HTMLOListElement>('list')
const buttons = useTemplateRef<HTMLButtonElement[]>('buttons')
const arrow = useId()
const spacing = 15

const layout = computed(() => {
	const lastChild = new Map<number, number>()
	for (const event of events) {
		const parent = event.parent?.eventId
		if (parent != null) lastChild.set(parent, event.id)
	}

	// A parent's lane stays clear until its last child can continue along it.
	const lanes = new Map<number, number>()
	const occupied = new Set<number>()
	let previousDay = ''
	let maxLane = 0
	const rows = events.map((event) => {
		const parent = event.parent?.eventId
		if (parent != null && lastChild.get(parent) === event.id) {
			const lane = lanes.get(parent)
			if (lane !== undefined) occupied.delete(lane)
		}
		let lane = parent != null ? (lanes.get(parent) ?? 0) : 0
		if (occupied.has(lane)) {
			lane = 0
			while (occupied.has(lane)) lane++
		}
		lanes.set(event.id, lane)
		if (lastChild.has(event.id)) occupied.add(lane)
		maxLane = Math.max(maxLane, lane)
		const day = dayOf(event.createdDate)
		const dayLabel = day !== previousDay ? formatHistoryDay(day) : undefined
		previousDay = day
		return { event, lane, dayLabel, participant: otherParticipant(event) }
	})
	const width = Math.max(48, (maxLane + 2) * spacing)
	const left = (width - maxLane * spacing) / 2
	return { rows, width, left }
})

const centers = ref(new Map<number, number>())
watchPostEffect((onCleanup) => {
	const elements = buttons.value ?? []
	if (!list.value || !elements.length) return
	const measure = () => {
		centers.value = new Map(
			elements.map((button) => [
				Number(button.dataset.event),
				button.offsetTop + button.offsetHeight / 2,
			]),
		)
	}
	measure()
	const observer = new ResizeObserver(measure)
	observer.observe(list.value)
	for (const button of elements) observer.observe(button)
	onCleanup(() => observer.disconnect())
})

const drawing = computed(() => {
	const { rows, left } = layout.value
	const nodes = new Map<
		number,
		{ id: number; x: number; y: number; radius: number }
	>()
	for (const { event, lane } of rows) {
		const y = centers.value.get(event.id)
		if (y !== undefined)
			nodes.set(event.id, {
				id: event.id,
				x: left + lane * spacing,
				y,
				radius: event.id === selected ? 6.5 : 5,
			})
	}
	const edges = rows.flatMap(({ event }) => {
		const parentId = event.parent?.eventId
		const from = parentId != null ? nodes.get(parentId) : undefined
		const to = nodes.get(event.id)
		if (!from || !to) return []
		const end = to.y - to.radius - 2
		const turn = Math.min(20, (end - from.y) / 2)
		const path =
			from.x === to.x
				? `M${from.x} ${from.y} V${end}`
				: `M${from.x} ${from.y} V${end - turn * 2} C${from.x} ${end - turn}, ${to.x} ${end - turn}, ${to.x} ${end}`
		return [
			{ id: event.id, correction: event.parent?.kind === 'correction', path },
		]
	})
	return { nodes: [...nodes.values()], edges }
})
</script>
<template>
	<div class="chain-list">
		<ol ref="list" class="rows" :style="{ '--rail': layout.width + 'px' }">
			<li
				v-for="{ event, dayLabel, participant } in layout.rows"
				:key="event.id"
			>
				<h3 v-if="dayLabel" class="day">{{ dayLabel }}</h3>
				<button
					ref="buttons"
					type="button"
					class="step"
					v-bind="previewLabel(historyCard(event))"
					:data-event="event.id"
					:aria-pressed="event.id === selected"
					@click="emit('select', event)"
				>
					<span class="meta">
						<time class="badge" :datetime="event.createdDate">{{
							timeOf(event.createdDate)
						}}</time>
						<span class="badge"
							><span>Инициатор</span
							><strong v-bind="previewPlayer(event.actorLogin)">{{
								members.nameOf(event.actorLogin)
							}}</strong></span
						>
						<span v-if="participant" class="badge"
							><span>Участник</span
							><strong v-bind="previewPlayer(participant)">{{
								members.nameOf(participant)
							}}</strong></span
						>
					</span>
					<HistoryEventSummary :entry="event" :show-affected="false" />
				</button>
			</li>
		</ol>
		<svg class="graph" aria-hidden="true" :width="layout.width">
			<defs>
				<marker
					:id="arrow"
					markerUnits="userSpaceOnUse"
					markerWidth="8"
					markerHeight="8"
					refX="6"
					refY="4"
					orient="auto"
				>
					<path
						d="m1 1 5 3-5 3"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
					/>
				</marker>
			</defs>
			<path
				v-for="edge in drawing.edges"
				:key="edge.id"
				:d="edge.path"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				:stroke-dasharray="edge.correction ? '4 3' : undefined"
				:marker-end="`url(#${arrow})`"
			/>
			<polygon
				v-for="node in drawing.nodes"
				:key="node.id"
				points="0,-1 0.866,-0.5 0.866,0.5 0,1 -0.866,0.5 -0.866,-0.5"
				:transform="`translate(${node.x} ${node.y}) scale(${node.radius})`"
				vector-effect="non-scaling-stroke"
				stroke-linejoin="round"
				:class="{ active: node.id === selected }"
				stroke="currentColor"
				stroke-width="1.5"
			/>
		</svg>
	</div>
</template>
<style scoped>
.chain-list {
	position: relative;
	margin: var(--space-2) var(--space-3);
	overflow-x: auto;
}
.rows {
	position: relative;
	padding: 0 0 0 var(--rail);
	margin: 0;
	list-style: none;
	min-width: calc(var(--rail) + 10rem);
}
.day {
	margin: 0;
	padding: var(--space-3) var(--space-2) var(--space-1);
	text-transform: uppercase;
	font: var(--type-label);
	color: var(--text-muted);
	letter-spacing: var(--tracking-label);
}
.step {
	display: grid;
	gap: var(--space-1);
	width: 100%;
	min-width: 0;
	padding: var(--space-2);
	text-align: left;
	background: transparent;
	color: var(--text-body);
	border: 1px solid transparent;
	border-radius: var(--radius-sm);
	cursor: pointer;
}
.step:hover {
	background: var(--surface-sunken);
}
.step:focus-visible {
	outline: 2px solid var(--focus-ring);
	outline-offset: -2px;
	box-shadow: none;
}
.meta,
.badge {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: var(--space-1);
}
.meta {
	font: var(--type-caption);
	color: var(--text-muted);
	min-width: 0;
}
.badge {
	max-width: 100%;
	min-width: 0;
	padding: 2px 6px;
	border-radius: var(--radius-xs);
	background: var(--surface-sunken);
	row-gap: 0;
}
.badge strong {
	color: var(--text-body);
	font-weight: var(--fw-semibold);
	overflow-wrap: anywhere;
	min-width: 0;
}
time.badge {
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
}
.graph {
	position: absolute;
	inset: 0 auto auto 0;
	height: 100%;
	color: var(--text-muted);
	pointer-events: none;
}
.graph polygon {
	fill: var(--surface-card);
}
.graph polygon.active {
	color: var(--amber-800);
	fill: var(--accent);
}
[data-theme='dark'] .graph polygon.active {
	color: var(--accent);
}
</style>
