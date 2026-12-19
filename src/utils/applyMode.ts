import type { ApplyMode } from '../api-facade/contracts'

/** the names of the modes, as the segment of a section header and the facts of a row show them */
export const applyModeLabels: Record<ApplyMode, string> = {
	all: 'Все',
	any: 'Несколько',
	one: 'Одно',
}

/** the options of the segment that sets the mode in an admin form */
export const applyModeOptions = (
	Object.keys(applyModeLabels) as ApplyMode[]
).map((value) => ({ value, label: applyModeLabels[value] }))

/** the user picks the entries to apply, not all of them are applied */
export const picksEntries = (mode: ApplyMode | undefined) =>
	mode !== undefined && mode !== 'all'

/** how many entries the user may pick: one, or any number from one up */
export const pickLimit = (mode: ApplyMode | undefined) =>
	mode === 'one' ? 1 : undefined

export const noActionChoice = { value: 'none', label: 'Без действий' }

export const pickedEntryIds = (values: string[]) =>
	values.filter((id) => id !== noActionChoice.value).map(Number)

/** the picked entries are enough for a use in this mode */
export const isPickComplete = (
	mode: ApplyMode | undefined,
	picked: number[],
	optional = false,
) =>
	(optional && picked.length === 0) ||
	!picksEntries(mode) ||
	(mode === 'one' ? picked.length === 1 : picked.length > 0)

/** how a side of an exchange applies its listed resources */
export const applyModeFacts: Record<ApplyMode, string> = {
	all: 'Все перечисленные ресурсы',
	any: 'Один или несколько вариантов',
	one: 'Один вариант на выбор',
}
