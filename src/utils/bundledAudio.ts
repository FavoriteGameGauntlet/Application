export const loadBundledMp3Url = async (url: string) => {
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Could not load bundled sound (${response.status})`)
	}

	// WebKitGTK cannot play media directly from Tauri's custom URI scheme.
	const bytes = await response.arrayBuffer()
	return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }))
}
