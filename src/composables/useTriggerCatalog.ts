import { computed, ref, shallowRef } from 'vue'
import { api } from '../api-facade/api'
import type {
	CatalogEntry,
	GameTrigger,
	EffectTrigger,
	WheelCatalogGroup,
} from '../api-facade/contracts'
import type { OptionGroup } from '../components/ui/UiOptionList.vue'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { useRewardsStore } from '../stores/rewardsStore'
import { useToastStore } from '../stores/toastStore'
import { triggerEventText } from '../utils/perkTrigger'
import {
	gameEndStateLabels,
	triggerIcon,
	subjectKind,
	subjectLabels,
	triggerSubject,
} from '../utils/eventTrigger'
import {
	cancellationPicker,
	cancellationHint,
} from '../utils/triggerCancellation'

export type TriggerCatalog = ReturnType<typeof useTriggerCatalog>
export function useTriggerCatalog() {
	const store = useAdminCatalogStore()
	const rewards = useRewardsStore()
	const perks = shallowRef<CatalogEntry[]>([])
	const effects = shallowRef<CatalogEntry[]>([])
	const wheels = shallowRef<WheelCatalogGroup[]>([])
	const loading = ref(false)
	const failed = ref(false)
	const wheelsLoading = ref(false)
	const wheelsFailed = ref(false)
	let loadedWheel = false
	async function loadWheels() {
		if (loadedWheel || wheelsLoading.value) return
		wheelsLoading.value = true
		wheelsFailed.value = false
		try {
			const [changes, games] = await Promise.all([
				api.wheel.catalog('changes'),
				api.wheel.catalog('games'),
			])
			wheels.value = [...changes, ...games]
			loadedWheel = true
		} catch (e) {
			wheelsFailed.value = true
			useToastStore().error(e)
		} finally {
			wheelsLoading.value = false
		}
	}
	async function load(owner: 'perk' | 'reward' | 'effect') {
		loading.value = true
		failed.value = false
		try {
			const [abilities, plans] = await Promise.all([
				owner === 'effect' ? api.resources.catalogEntries('perks') : [],
				owner === 'reward' ? api.resources.catalogEntries('effects') : [],
				store.loadTargets(),
				owner === 'reward' ? undefined : rewards.load(),
			])
			perks.value = abilities
			effects.value = plans
		} catch (e) {
			failed.value = true
			useToastStore().error(e)
		} finally {
			loading.value = false
		}
	}
	const subjects = computed(() => ({
		point: store.targets.points,
		item: store.targets.item,
		effect: store.targets.effect,
		perk: store.targets.perk,
		exchange: store.exchangeOptions,
		wheel: wheels.value.flatMap((g) => g.entries),
	}))
	function nameOf(t: GameTrigger): string | undefined {
		const kind = subjectKind(t.eventKind)
		const id = triggerSubject(t)
		if (!kind || !id) return
		if (kind === 'reward') {
			const rule = rewards.list.find((r) => r.id === id)
			if (rule)
				return triggerEventText(
					rule.trigger,
					subjectKind(rule.trigger.eventKind) !== 'reward'
						? nameOf(rule.trigger)
						: undefined,
				)
		} else return subjects.value[kind].find((entry) => entry.id === id)?.name
	}
	function available(t: GameTrigger) {
		const kind = subjectKind(t.eventKind)
		const id = triggerSubject(t)
		if (!kind || id == null) return true
		if (kind === 'wheel') {
			return (
				wheelsLoading.value ||
				wheels.value.some(
					(g) =>
						(!t.wheelGroupId || t.wheelGroupId === g.id) &&
						g.entries.some((e) => e.id === id),
				)
			)
		}
		const items = kind === 'reward' ? rewards.list : subjects.value[kind]
		return items.some((e) => e.id === id)
	}
	function filter(t: GameTrigger) {
		const kind = subjectKind(t.eventKind)
		if (!kind) {
			if (t.eventKind !== 'game_ended') return
			return {
				label: 'Исход игры',
				value: t.gameEndState ?? '',
				groups: [
					{
						options: [
							{ label: 'Любой исход', value: '' },
							...Object.entries(gameEndStateLabels).map(([value, label]) => ({
								value,
								label,
							})),
						],
					},
				],
			}
		}
		const [label, any] = subjectLabels[kind]
		const groups: OptionGroup[] = [{ options: [{ value: '', label: any }] }]
		if (kind === 'wheel') {
			for (const group of wheels.value) {
				if (t.wheelGroupId && t.wheelGroupId !== group.id) continue
				groups.push({
					title: group.name,
					options: group.entries.map((r) => ({
						value: String(r.id),
						label: r.name,
						hint: group.name,
					})),
				})
			}
		} else if (kind === 'reward') {
			groups.push({
				options: rewards.list.map((r) => ({
					value: String(r.id),
					icon: triggerIcon(r.trigger.eventKind),
					label: triggerEventText(r.trigger, nameOf(r.trigger)),
					hint: r.entries.map((e) => e.name).join(', '),
				})),
			})
		} else {
			groups.push({
				options: subjects.value[kind].map(({ id, name }) => ({
					value: String(id),
					label: name,
					resource:
						kind === 'exchange'
							? undefined
							: { kind: kind === 'point' ? 'points' : kind, id },
				})),
			})
		}
		return { label, groups, value: String(triggerSubject(t) ?? '') }
	}
	function args(t: EffectTrigger) {
		return [t, rewards.list, perks.value, store.targets.points, nameOf] as const
	}
	return {
		load,
		loadWheels,
		loading,
		failed,
		wheelsLoading,
		wheelsFailed,
		filter,
		available,
		nameOf,
		effects,
		perks,
		shared: (id: number) =>
			store.targets.points.some((p) => p.id === id && p.isShared),
		picker: (t: EffectTrigger) => cancellationPicker(...args(t)),
		hint: (t: EffectTrigger) => cancellationHint(...args(t)),
	}
}
