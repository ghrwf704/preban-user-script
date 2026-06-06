import { gmDeleteValue, gmGetValue, gmSetValue } from "../utils/gm-compat";

const PENDING_PROFILE_SYNC_KEY = "preban_pending_profile_sync";
const PENDING_PROFILE_SYNC_SESSION_KEY = "preban_pending_profile_sync";

export async function markPendingProfileSync(): Promise<void> {
	await gmSetValue(PENDING_PROFILE_SYNC_KEY, "1");
	sessionStorage.setItem(PENDING_PROFILE_SYNC_SESSION_KEY, "1");
}

export async function isPendingProfileSync(): Promise<boolean> {
	if ((await gmGetValue(PENDING_PROFILE_SYNC_KEY, "")) === "1") {
		return true;
	}
	return sessionStorage.getItem(PENDING_PROFILE_SYNC_SESSION_KEY) === "1";
}

export async function clearPendingProfileSync(): Promise<void> {
	await gmDeleteValue(PENDING_PROFILE_SYNC_KEY);
	sessionStorage.removeItem(PENDING_PROFILE_SYNC_SESSION_KEY);
}

export async function consumePendingProfileSync(): Promise<boolean> {
	if (!(await isPendingProfileSync())) {
		return false;
	}
	await clearPendingProfileSync();
	return true;
}
