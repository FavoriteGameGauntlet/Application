export type InterfaceLocation = {
	label: string
	title?: string
	children?: Record<string, InterfaceLocation>
}

export const locationTitle = (location: InterfaceLocation) =>
	location.title ?? location.label

export type LocationOption = { value: string; label: string }

/** Shared windows can be reached through several blocks of one page. */
export const locationOptions = (root: InterfaceLocation): LocationOption[] => {
	const seen = new Set<InterfaceLocation>([root])
	const options: LocationOption[] = []
	const visit = (location: InterfaceLocation, path: string) => {
		if (seen.has(location)) return
		seen.add(location)
		options.push({ value: path, label: location.label })
		for (const [key, child] of Object.entries(location.children ?? {}))
			visit(child, `${path}.${key}`)
	}
	for (const [key, child] of Object.entries(root.children ?? {}))
		visit(child, key)
	return options
}
