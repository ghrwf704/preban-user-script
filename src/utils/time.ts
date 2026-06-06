export const DEFAULT_WAIT_MIN_MS = 400;
export const DEFAULT_WAIT_MAX_MS = 800;

export function randomInt(min: number, max: number): number {
	if (min > max) {
		throw new Error("min must be less than or equal to max");
	}
	const minInt = Math.ceil(min);
	const maxInt = Math.floor(max);
	return Math.floor(Math.random() * (maxInt - minInt + 1)) + minInt;
}

export function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitRandom(
	min = DEFAULT_WAIT_MIN_MS,
	max = DEFAULT_WAIT_MAX_MS,
): Promise<void> {
	await sleep(randomInt(min, max));
}
