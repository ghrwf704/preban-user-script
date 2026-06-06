import type { GasEnv } from "../env";
import { gmGetValue, gmSetValue } from "../utils/gm-compat";
import { PREBAN_LOGIN_URL } from "./helpers";

/** ポケモンスクリプトと同じキー（PCマクロ連携で流用） */
export const TERMINAL_EID_STORAGE_KEY = "saved_config";

/**
 * Google検索 `?q=update:シリアル` から端末IDを自動取得する。
 * ポケモン連携.uws が各端末のブラウザで開くURLと同じ形式。
 */
export async function tryCaptureTerminalEidFromGoogle(): Promise<boolean> {
	if (!window.location.hostname.includes("google")) {
		return false;
	}
	const query = new URLSearchParams(window.location.search).get("q");
	if (!query?.includes("update:")) {
		return false;
	}
	const newEid = query.replace("update:", "").trim();
	if (!newEid) {
		return false;
	}
	await gmSetValue(TERMINAL_EID_STORAGE_KEY, newEid);
	window.location.replace(PREBAN_LOGIN_URL);
	return true;
}

export async function resolveTerminalEid(env: GasEnv): Promise<string> {
	const stored = await gmGetValue<string>(TERMINAL_EID_STORAGE_KEY, "");
	if (stored) {
		return stored;
	}
	return env.VITE_TERMINAL_EID;
}
