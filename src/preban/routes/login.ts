import { controlPanel } from "../../utils/control-panel";
import {
	fillInputElement,
	humanScroll,
	submitInputFormWithEnter,
} from "../../utils/dom";
import { requestIpChangeBeforeLogin } from "../../utils/ip-change";
import { isOnOfflineErrorPage, navigateReplace } from "../../utils/network";
import { randomInt, waitRandom } from "../../utils/time";
import {
	handlePrebanStatus,
	isLotteryFlowPath,
	navigateToItemUrl,
	navigateToLogout,
	PREBAN_LOGIN_URL,
	resolveItemUrl,
} from "../helpers";
import {
	clearLoginSubmitted,
	hasLoginFailureMessage,
	isLoginFailureAfterSubmit,
	markLoginSubmitted,
} from "../login-attempt";
import { isLotteryBatchActive, stopLotteryBatch } from "../lottery-batch";
import type { PrebanContext } from "../main";
import {
	isProfileFetchBatchActive,
	stopProfileFetchBatch,
} from "../profile-fetch-batch";
import {
	clearPendingProfileSync,
	markPendingProfileSync,
} from "../profile-sync";
import { isLotteryTask, shouldNavigateToMydataAfterLogin } from "../task-mode";
import { navigateToMydata } from "./mydata";

const SELECTORS = {
	email: [
		"#login_id",
		'input[name="login_id"]',
		'input[name="loginId"]',
		'input[name="mail"]',
		'input[type="email"]',
		'input[placeholder*="ログインID"]',
		'input[placeholder*="メール"]',
	],
	password: [
		"#password",
		'input[name="password"]',
		'input[type="password"]',
		'input[placeholder*="パスワード"]',
	],
} as const;

function isVisible(el: HTMLElement): boolean {
	const style = window.getComputedStyle(el);
	const rect = el.getBoundingClientRect();
	return (
		style.display !== "none" &&
		style.visibility !== "hidden" &&
		rect.width > 0 &&
		rect.height > 0
	);
}

function queryVisibleInput(
	selectors: readonly string[],
): HTMLInputElement | null {
	for (const selector of selectors) {
		const inputs = Array.from(
			document.querySelectorAll<HTMLInputElement>(selector),
		);
		const input = inputs.find((el) => isVisible(el) && !el.disabled);
		if (input) {
			return input;
		}
	}
	return null;
}

function getLoginInput(
	selectors: readonly string[],
	label: string,
): HTMLInputElement {
	const input = queryVisibleInput(selectors);
	if (!input) {
		throw new Error(`${label}入力欄が見つかりません`);
	}
	input.setAttribute("autocomplete", "off");
	input.setAttribute("autocorrect", "off");
	input.setAttribute("autocapitalize", "off");
	input.setAttribute("data-lpignore", "true");
	input.setAttribute("data-1p-ignore", "true");
	return input;
}

function submitLoginForm(passwordInput: HTMLInputElement): boolean {
	controlPanel.info("パスワード欄からEnter相当でログイン送信");
	return submitInputFormWithEnter(passwordInput);
}

async function handleLoginFailure(
	ctx: PrebanContext,
	email: string,
	batchActive: boolean,
): Promise<void> {
	await ctx.backend.reportStatus(email, "ログイン失敗");
	controlPanel.error("エラー検知: ログイン失敗");
	clearLoginSubmitted();
	if (batchActive) {
		controlPanel.warn("ログイン失敗のため次のアカウントへ（ログアウト）");
		await navigateToLogout();
		return;
	}
	await controlPanel.setEnabled(false);
	controlPanel.warn(
		"ログイン失敗を検知したため停止しました。手動で確認してください",
	);
}

export async function handlePrebanLogin(ctx: PrebanContext): Promise<void> {
	controlPanel.info("プレバン ログイン処理を開始します");
	const batchActive = await isProfileFetchBatchActive();
	const lotteryBatchActive = await isLotteryBatchActive();
	if (lotteryBatchActive) {
		await clearPendingProfileSync();
	}
	controlPanel.info(
		`[診断] login origin=${window.location.origin} loggedIn=${!!document.querySelector(".status-login")} batchActive=${batchActive} lotteryBatch=${lotteryBatchActive}`,
	);
	const existing = await ctx.backend.getStoredAccount();
	const account = existing ?? (await ctx.backend.tryAcquireAccount());
	if (!account) {
		if (batchActive) {
			await stopProfileFetchBatch();
			await controlPanel.setEnabled(false);
			controlPanel.success("対象アカウントをすべて処理しました（取得終了）");
		} else if (lotteryBatchActive) {
			await stopLotteryBatch();
			await controlPanel.setEnabled(false);
			controlPanel.success("抽選応募: 対象アカウントをすべて処理しました");
		} else {
			controlPanel.warn("対象アカウントが取得できませんでした");
		}
		return;
	}

	if (document.querySelector(".status-login")) {
		clearLoginSubmitted();
		controlPanel.info("ログイン済み");
		const itemUrl = resolveItemUrl(ctx.env);
		if (
			itemUrl &&
			(lotteryBatchActive || isLotteryTask(ctx.env)) &&
			!isLotteryFlowPath(window.location.pathname)
		) {
			controlPanel.info(`ログイン済み → 商品ページへ: ${itemUrl}`);
			await navigateToItemUrl(itemUrl);
			return;
		}
		if (batchActive || shouldNavigateToMydataAfterLogin(ctx.env)) {
			await markPendingProfileSync();
			await navigateToMydata();
		}
		return;
	}

	if (isLoginFailureAfterSubmit(account.email)) {
		await handleLoginFailure(ctx, account.email, batchActive);
		return;
	}

	if (hasLoginFailureMessage()) {
		controlPanel.warn("前回のエラー表示があります。再ログインを試みます");
	}

	if (
		await handlePrebanStatus(ctx.env, ctx.backend, account.email, {
			skipLoginFailure: true,
		})
	) {
		return;
	}

	const emailInput = getLoginInput(SELECTORS.email, "ログインID");
	const passwordInput = getLoginInput(SELECTORS.password, "パスワード");
	passwordInput.setAttribute("autocomplete", "new-password");

	if (emailInput.value.trim() === account.email && passwordInput.value) {
		controlPanel.warn("入力欄に既存の値があります。クリアして再入力します");
	}

	controlPanel.info(`ログイン: ${account.email}`);
	if (isOnOfflineErrorPage()) {
		controlPanel.warn("オフライン画面のためログインページへ戻します");
		await navigateReplace(PREBAN_LOGIN_URL);
		return;
	}
	await requestIpChangeBeforeLogin(ctx.env, ctx.backend.getEid());
	if (isOnOfflineErrorPage()) {
		controlPanel.warn("オフライン画面のためログインページを再読み込みします");
		await navigateReplace(PREBAN_LOGIN_URL);
		return;
	}

	await humanScroll(window, randomInt(400, 500));
	fillInputElement(emailInput, account.email);
	fillInputElement(passwordInput, account.password);

	if (
		!lotteryBatchActive &&
		!isLotteryTask(ctx.env) &&
		(batchActive || shouldNavigateToMydataAfterLogin(ctx.env))
	) {
		await markPendingProfileSync();
	}

	if (!emailInput.value.trim() || !passwordInput.value) {
		controlPanel.error("空のログイン情報を検知したため送信しません");
		await controlPanel.setEnabled(false);
		return;
	}

	await waitRandom();
	if (isOnOfflineErrorPage()) {
		controlPanel.warn("送信前にオフライン画面を検知。ログインページへ戻します");
		await navigateReplace(PREBAN_LOGIN_URL);
		return;
	}
	markLoginSubmitted(account.email);
	if (!submitLoginForm(passwordInput)) {
		controlPanel.error("ログインフォームが見つかりません");
		clearLoginSubmitted();
		await controlPanel.setEnabled(false);
		return;
	}
	controlPanel.info("ログイン送信完了");
}
