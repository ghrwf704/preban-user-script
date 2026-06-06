import type { GasEnv } from "../env";
import { controlPanel } from "../utils/control-panel";
import { gmDeleteValue, gmGetValue, gmSetValue } from "../utils/gm-compat";
import { navigateWhenOnline, waitForNetworkOnline } from "../utils/network";
import {
	isLotteryFlowPath,
	navigateToItemUrl,
	PREBAN_LOGIN_URL,
	resolveItemUrl,
} from "./helpers";
import { clearLoginSubmitted } from "./login-attempt";
import { clearPendingProfileSync } from "./profile-sync";

const BATCH_KEY = "preban_lottery_batch";
const BATCH_SESSION_KEY = "preban_lottery_batch";
const ACCOUNT_KEY = "preban_account";

export async function isLotteryBatchActive(): Promise<boolean> {
	if ((await gmGetValue(BATCH_KEY, "")) === "1") {
		return true;
	}
	return sessionStorage.getItem(BATCH_SESSION_KEY) === "1";
}

export async function stopLotteryBatch(): Promise<void> {
	await gmDeleteValue(BATCH_KEY);
	sessionStorage.removeItem(BATCH_SESSION_KEY);
}

export async function startLotteryFlow(env: GasEnv): Promise<void> {
	const itemUrl = resolveItemUrl(env);
	if (!itemUrl) {
		controlPanel.error("VITE_ITEM_NO が未設定です（ビルド時 .env を確認）");
		return;
	}

	await controlPanel.setEnabled(true);
	await gmSetValue(BATCH_KEY, "1");
	sessionStorage.setItem(BATCH_SESSION_KEY, "1");
	await clearPendingProfileSync();
	await gmDeleteValue(ACCOUNT_KEY);
	clearLoginSubmitted();
	controlPanel.info("抽選応募を開始します");

	if (document.querySelector(".status-login")) {
		if (isLotteryFlowPath(window.location.pathname)) {
			controlPanel.info("抽選フロー途中のため開始時遷移をスキップ");
			return;
		}
		await navigateToItemUrl(itemUrl);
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
