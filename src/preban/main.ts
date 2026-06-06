import { type GasEnv, isGasEnv, parseEnv } from "../env";
import { controlPanel } from "../utils/control-panel";
import { getSafeErrorMessage } from "../utils/error";
import {
	handleNavigationRecovery,
	isBrowserOfflinePage,
	navigateReplace,
	navigateWhenOnline,
	waitForNetworkOnline,
} from "../utils/network";
import { SCRIPT_VERSION } from "../version";
import { PrebanGasBackend } from "./gas-backend";
import { navigateToItemUrl, PREBAN_LOGIN_URL } from "./helpers";
import {
	isProfileFetchBatchActive,
	startProfileFetchBatch,
} from "./profile-fetch-batch";
import { isPendingProfileSync } from "./profile-sync";
import { handlePrebanCampaign } from "./routes/campaign";
import { handlePrebanComplete } from "./routes/complete";
import { handlePrebanConfirm } from "./routes/confirm";
import { handlePrebanItem } from "./routes/item";
import { handlePrebanLogin } from "./routes/login";
import { handlePrebanLogout } from "./routes/logout";
import { handlePrebanMydata } from "./routes/mydata";
import { handlePrebanPayment } from "./routes/payment";
import {
	getPrebanTask,
	isLotteryTask,
	shouldNavigateToMydataAfterLogin,
} from "./task-mode";
import { resolveTerminalEid } from "./terminal-eid";
import { hasCardEntryForm } from "./utils/page-actions";

export type PrebanContext = {
	env: GasEnv;
	backend: PrebanGasBackend;
};

type RouteHandler = (ctx: PrebanContext) => Promise<void>;

const PREBAN_ROUTES: Record<string, RouteHandler> = {
	"/logout": handlePrebanLogout,
	"/logout/": handlePrebanLogout,
	"/login/": handlePrebanLogin,
};

const PREBAN_DYNAMIC: { pattern: RegExp; handler: RouteHandler }[] = [
	{ pattern: /^\/mydata\/?/, handler: handlePrebanMydata },
	{ pattern: /^\/mydata_check\/?/, handler: handlePrebanMydata },
	{ pattern: /^\/mychg_pre\/mydata\/?/, handler: handlePrebanMydata },
	{ pattern: /^\/item\//, handler: handlePrebanItem },
	{ pattern: /^\/campaign\//, handler: handlePrebanCampaign },
	{ pattern: /^\/campaign_conf_lot\/?/, handler: handlePrebanConfirm },
];

function findHandler(path: string): RouteHandler | undefined {
	return (
		PREBAN_ROUTES[path] ??
		PREBAN_DYNAMIC.find((r) => r.pattern.test(path))?.handler
	);
}

function isPaymentHost(): boolean {
	return window.location.hostname.includes("sps-system.com");
}

function isLogoutPath(path: string): boolean {
	return path === "/logout" || path === "/logout/" || /\/logout\/?$/.test(path);
}

function shouldRedirectToItem(
	path: string,
	env: GasEnv,
	batchActive: boolean,
): boolean {
	if (batchActive || !isLotteryTask(env)) {
		return false;
	}
	if (
		path.startsWith("/item/") ||
		path.startsWith("/campaign") ||
		path.startsWith("/mydata") ||
		path.startsWith("/mydata_check") ||
		path.startsWith("/mychg_pre") ||
		isLogoutPath(path) ||
		path === "/login/"
	) {
		return false;
	}
	return true;
}

function shouldRedirectToMydata(path: string, env: GasEnv): boolean {
	if (!shouldNavigateToMydataAfterLogin(env)) {
		return false;
	}
	if (
		path.startsWith("/mydata") ||
		path.startsWith("/mydata_check") ||
		path.startsWith("/mychg_pre") ||
		isLogoutPath(path) ||
		path === "/login/"
	) {
		return false;
	}
	return true;
}

export async function prebanMain(): Promise<void> {
	try {
		const env = parseEnv(import.meta.env);
		if (!isGasEnv(env)) {
			await controlPanel.init();
			controlPanel.error("プレバンは GAS モードのみ対応しています");
			return;
		}

		const terminalEid = await resolveTerminalEid(env);
		controlPanel.setTerminalEid(terminalEid);
		await controlPanel.init({
			prebanTask: getPrebanTask(env),
			scriptVersion: SCRIPT_VERSION,
			onProfileFetch: startProfileFetchBatch,
		});
		controlPanel.updateTerminalEid(terminalEid, SCRIPT_VERSION);
		controlPanel.info(`スクリプト v${SCRIPT_VERSION}`);

		if (await handleNavigationRecovery()) {
			return;
		}

		if (isBrowserOfflinePage()) {
			controlPanel.warn(
				"オフライン画面を検知しました。ネットワーク復帰後に再読み込みします",
			);
			if (await waitForNetworkOnline()) {
				const returnUrl = /\/login\/?$/.test(window.location.pathname)
					? PREBAN_LOGIN_URL
					: window.location.href;
				await navigateReplace(returnUrl);
			}
			return;
		}

		if (!controlPanel.enabled) {
			controlPanel.warn("自動処理が無効になっています");
			return;
		}
		if (isLotteryTask(env) && !env.VITE_ITEM_URL) {
			controlPanel.error("VITE_ITEM_URL が未設定です");
			return;
		}

		controlPanel.info(`プレバンタスク: ${getPrebanTask(env)}`);
		const backend = new PrebanGasBackend(env, terminalEid);
		const ctx: PrebanContext = { env, backend };

		if (isPaymentHost()) {
			await handlePrebanPayment(ctx);
			return;
		}

		const storedForCard = await backend.getStoredAccount();
		if (storedForCard && isLotteryTask(env) && hasCardEntryForm()) {
			controlPanel.info("プレバン上のクレカ入力を検出");
			await handlePrebanPayment(ctx);
			return;
		}

		const path = window.location.pathname;
		const handler = findHandler(path);
		if (handler) {
			controlPanel.info(`プレバンルート: ${path}`);
			await handler(ctx);
			return;
		}

		const storedAccount = await backend.getStoredAccount();
		const pendingSync = await isPendingProfileSync();
		const batchActive = await isProfileFetchBatchActive();

		if (
			storedAccount &&
			(pendingSync || batchActive) &&
			!path.startsWith("/mydata") &&
			!path.startsWith("/mydata_check") &&
			!path.startsWith("/mychg_pre")
		) {
			await navigateWhenOnline("https://p-bandai.jp/mydata/");
			return;
		}
		if (storedAccount && shouldRedirectToMydata(path, env)) {
			await navigateWhenOnline("https://p-bandai.jp/mydata/");
			return;
		}
		if (
			storedAccount &&
			shouldRedirectToItem(path, env, batchActive) &&
			env.VITE_ITEM_URL
		) {
			await navigateToItemUrl(env.VITE_ITEM_URL);
			return;
		}

		await handlePrebanComplete(ctx);
	} catch (e) {
		try {
			await controlPanel.init();
		} catch {
			// ignore panel init failure and still attempt logging
		}
		controlPanel.error(`予期せぬエラー: ${getSafeErrorMessage(e)}`);
	}
}
