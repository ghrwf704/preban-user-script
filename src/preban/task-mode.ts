import type { GasEnv } from "../env";

export const prebanTasks = ["lottery", "profile", "mixed"] as const;
export type PrebanTask = (typeof prebanTasks)[number];

export function getPrebanTask(env: GasEnv): PrebanTask {
	const raw = env.VITE_PREBAN_TASK ?? "lottery";
	if (raw === "profile" || raw === "mixed") {
		return raw;
	}
	return "lottery";
}

export function isLotteryTask(env: GasEnv): boolean {
	const task = getPrebanTask(env);
	return task === "lottery" || task === "mixed";
}

export function shouldNavigateToMydataAfterLogin(env: GasEnv): boolean {
	return getPrebanTask(env) === "profile";
}

export function shouldSyncProfileFromSite(env: GasEnv): boolean {
	const task = getPrebanTask(env);
	return task === "lottery" || task === "mixed";
}
