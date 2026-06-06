import { gmRequest } from "./gm-request";

export async function gasGetJson(
	url: string,
	timeoutMs = 15_000,
): Promise<{ status: number; data: Record<string, unknown> }> {
	const { status, body } = await gmRequest(url, {
		method: "GET",
		timeout: timeoutMs,
	});
	const data = JSON.parse(body) as Record<string, unknown>;
	return { status, data };
}

export function buildGasUrl(
	baseUrl: string,
	params: Record<string, string | undefined>,
): string {
	const url = new URL(baseUrl);
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== "") {
			url.searchParams.set(key, value);
		}
	}
	url.searchParams.set("v", Date.now().toString());
	return url.toString();
}
