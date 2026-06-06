import { controlPanel } from "../utils/control-panel";
import { gmDeleteValue, gmGetValue, gmSetValue } from "../utils/gm-compat";
import { navigateWhenOnline, waitForNetworkOnline } from "../utils/network";
import { PREBAN_LOGIN_URL } from "./helpers";
import { clearLoginSubmitted } from "./login-attempt";
import { markPendingProfileSync } from "./profile-sync";
import { MYDATA_URL } from "./routes/mydata";

const BATCH_KEY = "preban_profile_fetch_batch";
const BATCH_SESSION_KEY = "preban_profile_fetch_batch";
const ACCOUNT_KEY = "preban_account";

export async function isProfileFetchBatchActive(): Promise<boolean> {
	if ((await gmGetValue(BATCH_KEY, "")) === "1") {
		return true;
	}
	return sessionStorage.getItem(BATCH_SESSION_KEY) === "1";
}

export async function stopProfileFetchBatch(): Promise<void> {
	await gmDeleteValue(BATCH_KEY);
	sessionStorage.removeItem(BATCH_SESSION_KEY);
}

export async function startProfileFetchBatch(): Promise<void> {
	await gmSetValue(BATCH_KEY, "1");
	sessionStorage.setItem(BATCH_SESSION_KEY, "1");
	await markPendingProfileSync();
	await gmDeleteValue(ACCOUNT_KEY);
	clearLoginSubmitted();
	controlPanel.info("登録情報取得を開始します");
	const readBack = await gmGetValue(BATCH_KEY, "MISSING");
	const gmKind = typeof GM !== "undefined" ? "GM" : "localStorage";
	controlPanel.info(
		`[診断] batch開始 origin=${window.location.origin} store=${gmKind} readBack=${readBack}`,
	);

	if (document.querySelector(".status-login")) {
		await navigateWhenOnline(MYDATA_URL);
		return;
	}
	const onLoginPage = /\/login\/?$/.test(window.location.pathname);
	if (onLoginPage) {
		if (await waitForNetworkOnline()) {
			window.location.reload();
		}
		return;
	}
	await navigateWhenOnline(PREBAN_LOGIN_URL);
}
