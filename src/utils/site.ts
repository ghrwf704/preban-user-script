export function isPrebanSite(): boolean {
	const host = window.location.hostname;
	return host.includes("p-bandai.jp") || host.includes("sps-system.com");
}
