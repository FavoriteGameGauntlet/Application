export const loadBundledAudio = async (url: string) => {
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Could not load bundled sound (${response.status})`)
	}

	return response.arrayBuffer()
}
