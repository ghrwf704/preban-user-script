import { type GasEnv, isGasEnv, parseEnv } from "../env";
import { controlPanel } from "../utils/control-panel";
import { getSafeErrorMessage } from "../utils/error";
import {
	handleNavigationRecovery,
	isBrowserOfflinePage,
	navigateReplace,
	navigateWhenOnline,
	resolveOfflineRecoveryUrl,
	waitForNetworkOnline,
} from "../utils/network";
import { SCRIPT_VERSION } from "../version";
import { PrebanGasBackend } from "./gas-backend";
import {
	isConfirmLotteryPath,
	isLotteryFlowPath,
	navigateToItemUrl,
	PREBAN_LOGIN_URL,
	resolveItemUrl,
	shouldRedirectToItemPage,
} from "./helpers";
import { isLotteryBatchActive, startLotteryFlow } from "./lottery-batch";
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
	{ pattern: /^\/campaign_conf/, handler: handlePrebanConfirm },
	{ pattern: /^\/campaign\//, handler: handlePrebanCampaign },
];

function findHandler(path: string): RouteHandler | undefined {
	if (isConfirmLotteryPath(path)) {
		return handlePrebanConfirm;
	}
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

function shouldRedirectToMydata(
	path: string,
	env: GasEnv,
	lotteryActive: boolean,
): boolean {
	if (lotteryActive) {
		return false;
	}
	if (!shouldNavigateToMydataAfterLogin(env)) {
		return false;
	}
	if (isLotteryFlowPath(path)) {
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
			onLotteryStart: resolveItemUrl(env)
				? () => startLotteryFlow(env)
				: undefined,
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
				const returnUrl = await resolveOfflineRecoveryUrl(PREBAN_LOGIN_URL);
				controlPanel.info(`オフライン復帰後の遷移先: ${returnUrl}`);
				await navigateReplace(returnUrl);
			}
			return;
		}

		if (!controlPanel.enabled) {
			controlPanel.warn("自動処理が無効になっています");
			return;
		}
		if (isLotteryTask(env) && !resolveItemUrl(env)) {
			controlPanel.error("VITE_ITEM_NO が未設定です");
			return;
		}

		controlPanel.info(`プレバンタスク: ${getPrebanTask(env)}`);
		const backend = new PrebanGasBackend(env, terminalEid);
		const ctx: PrebanContext = { env, backend };

		if (isPaymentHost()) {
			await handlePrebanPayment(ctx);
			return;
		}

		const path = window.location.pathname;
		const lotteryBatchActive = await isLotteryBatchActive();
		const pendingSync = await isPendingProfileSync();
		const profileBatchActive = await isProfileFetchBatchActive();
		const itemUrl = resolveItemUrl(env);
		const storedAccountEarly = await backend.getStoredAccount();

		const handler = findHandler(path);
		if (handler) {
			controlPanel.info(`プレバンルート: ${path}`);
			await handler(ctx);
			return;
		}

		if (
			storedAccountEarly &&
			(isLotteryTask(env) || lotteryBatchActive) &&
			path.startsWith("/campaign_conf") &&
			hasCardEntryForm()
		) {
			controlPanel.info("応募確認画面のクレカ入力を検出");
			await handlePrebanPayment(ctx);
			return;
		}

		const storedAccount =
			storedAccountEarly ?? (await backend.getStoredAccount());
		const batchActive = profileBatchActive;

		if (
			storedAccount &&
			!isLotteryTask(env) &&
			!lotteryBatchActive &&
			(pendingSync || batchActive) &&
			!isLotteryFlowPath(path) &&
			!path.startsWith("/mydata") &&
			!path.startsWith("/mydata_check") &&
			!path.startsWith("/mychg_pre")
		) {
			controlPanel.warn(`登録情報同期のためリダイレクト (${path})`);
			await navigateWhenOnline("https://p-bandai.jp/mydata/");
			return;
		}
		const lotteryActive = isLotteryTask(env) || lotteryBatchActive;
		if (storedAccount && shouldRedirectToMydata(path, env, lotteryActive)) {
			controlPanel.warn(`登録情報へリダイレクト (${path})`);
			await navigateWhenOnline("https://p-bandai.jp/mydata/");
			return;
		}
		if (
			storedAccount &&
			itemUrl &&
			shouldRedirectToItemPage(path, lotteryBatchActive, isLotteryTask(env), {
				pendingSync,
				profileBatchActive: batchActive,
			})
		) {
			controlPanel.info(`迷子復帰: 商品ページへ遷移 ${itemUrl}`);
			await navigateToItemUrl(itemUrl);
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
