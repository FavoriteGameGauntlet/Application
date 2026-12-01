import { version } from '../../package.json'

const userAgent = navigator.userAgent

export const applicationInfo = {
	version,
	platform: /Windows/i.test(userAgent)
		? 'Windows'
		: /Macintosh|Mac OS X/i.test(userAgent)
			? 'macOS'
			: /Linux/i.test(userAgent)
				? 'Linux'
				: navigator.platform.slice(0, 256),
}
