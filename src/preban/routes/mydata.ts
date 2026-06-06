import { controlPanel } from "../../utils/control-panel";
import { humanClickWithFollowUp, humanScroll } from "../../utils/dom";
import { getSafeErrorMessage } from "../../utils/error";
import { navigateWhenOnline } from "../../utils/network";
import { randomInt, waitRandom } from "../../utils/time";
import { getPrebanAccount } from "../gas-backend";
import {
	handlePrebanStatus,
	navigateToItemUrl,
	navigateToLogout,
	resolveItemUrl,
} from "../helpers";
import { isLotteryBatchActive } from "../lottery-batch";
import type { PrebanContext } from "../main";
import {
	isProfileFetchBatchActive,
	stopProfileFetchBatch,
} from "../profile-fetch-batch";
import {
	clearPendingProfileSync,
	consumePendingProfileSync,
} from "../profile-sync";
import { isLotteryTask } from "../task-mode";
import {
	dumpMydataStructure,
	dumpMydataValues,
	dumpNameRowsHtml,
	readMydataProfile,
} from "../utils/form-fill";

export const MYDATA_URL = "https://p-bandai.jp/mydata/";

export async function navigateToMydata(): Promise<void> {
	await navigateWhenOnline(MYDATA_URL);
}

function findNextButton(): HTMLElement | null {
	const nodes = Array.from(
		document.querySelectorAll<HTMLElement>(
			'button, input[type="submit"], a[href]',
		),
	);
	return (
		nodes.find((el) => {
			const label =
				el.textContent?.trim() ||
				(el instanceof HTMLInputElement ? el.value : "");
			return label.includes("次へ") || label.includes("同意して");
		}) ?? null
	);
}

function checkBox(cb: HTMLInputElement): void {
	if (!cb.checked) {
		cb.click();
		cb.dispatchEvent(new Event("change", { bubbles: true }));
	}
}

async function dismissTermsModal(): Promise<boolean> {
	const agree = document.querySelector<HTMLInputElement>(
		'input[name="pbTermsModal-agree"], input[id="pbTermsModal-agree"]',
	);
	const slides = Array.from(
		document.querySelectorAll<HTMLInputElement>(
			'input[name^="pbTermsModal-slide"], input[id^="pbTermsModal-slide"]',
		),
	);
	if (!agree && slides.length === 0) {
		return false;
	}
	controlPanel.info("規約モーダル(pbTermsModal)を検出しました");
	for (const slide of slides) {
		checkBox(slide);
	}
	if (agree) {
		checkBox(agree);
	}
	await waitRandom(300, 600);
	const nextBtn = findNextButton();
	if (nextBtn) {
		controlPanel.info("規約に同意して進みます");
		await humanClickWithFollowUp(nextBtn, 100, 250, 500, 900);
	}
	const flag = document.querySelector<HTMLInputElement>(
		'input[name="pbTermsModal-flag"], input[id="pbTermsModal-flag"]',
	);
	if (flag?.checked) {
		flag.click();
		flag.dispatchEvent(new Event("change", { bubbles: true }));
	}
	return true;
}

async function syncProfileFromSite(
	ctx: PrebanContext,
	email: string,
): Promise<boolean> {
	const profile = readMydataProfile();
	if (!profile) {
		controlPanel.warn("登録情報を読み取れませんでした");
		controlPanel.warn(`[診断] ${dumpMydataStructure()}`);
		return false;
	}
	for (let attempt = 1; attempt <= 2; attempt++) {
		try {
			await ctx.backend.syncProfile(email, profile);
			controlPanel.success(
				`シート更新: ${profile.kanjiSei}${profile.kanjiMei} / ${profile.prefecture}${profile.city} / ${profile.phone || "-"}`,
			);
			return true;
		} catch (e) {
			controlPanel.warn(
				`GAS同期リトライ (${attempt}/2): ${getSafeErrorMessage(e)}`,
			);
			if (attempt < 2) {
				await waitRandom(2000, 3000);
			}
		}
	}
	controlPanel.error(
		"GAS同期に失敗しました。通信状況を確認して再実行してください",
	);
	return false;
}

export async function handlePrebanMydata(ctx: PrebanContext): Promise<void> {
	if (await dismissTermsModal()) {
		await waitRandom(600, 1000);
	}

	const lotteryBatchActive = await isLotteryBatchActive();
	if (lotteryBatchActive || isLotteryTask(ctx.env)) {
		await clearPendingProfileSync();
		const itemUrl = resolveItemUrl(ctx.env);
		if (itemUrl) {
			controlPanel.info("抽選中のため登録情報取得をスキップ");
			await navigateToItemUrl(itemUrl);
		}
		return;
	}

	const batchActiveEarly = await isProfileFetchBatchActive();
	let account = await getPrebanAccount();
	if (!account) {
		account = await ctx.backend.tryAcquireAccount();
	}
	if (!account) {
		if (batchActiveEarly) {
			await stopProfileFetchBatch();
			await controlPanel.setEnabled(false);
			controlPanel.success("対象アカウントをすべて処理しました（取得終了）");
		} else {
			controlPanel.warn("対象アカウントが取得できませんでした");
		}
		return;
	}
	if (await handlePrebanStatus(ctx.env, ctx.backend, account.email)) {
		return;
	}

	const batchActive = batchActiveEarly;
	controlPanel.info("登録情報ページ");
	controlPanel.info(
		`[診断] origin=${window.location.origin} batchActive=${batchActive} account=${account.email}`,
	);
	controlPanel.info(`[診断] 構造 ${dumpMydataStructure()}`);
	controlPanel.info(`[診断] 値 ${dumpMydataValues()}`);
	controlPanel.info(`[診断] 名前HTML ${dumpNameRowsHtml()}`);
	await humanScroll(window, randomInt(200, 450));
	await waitRandom();

	const pendingSync = await consumePendingProfileSync();
	controlPanel.info(
		`[診断] pendingSync=${pendingSync} batchActive=${batchActive}`,
	);
	if (pendingSync || batchActive) {
		const synced = await syncProfileFromSite(ctx, account.email);
		if (!synced) {
			return;
		}
		if (batchActive) {
			await ctx.backend.reportStatus(account.email, "プロフィール取得");
			controlPanel.info("次の対象アカウントへ（ログアウト）");
			await navigateToLogout();
			return;
		}
		controlPanel.success(`登録情報を同期しました: ${account.email}`);
		return;
	}

	controlPanel.warn(
		"登録情報の同期フラグがありません（batch/pendingSync=false）。登録情報取得ボタンから再実行してください",
	);
	controlPanel.info("登録情報ページを確認しました");
}
