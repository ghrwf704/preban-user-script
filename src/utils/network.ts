import { controlPanel } from "./control-panel";
import { gmDeleteValue, gmGetValue, gmSetValue } from "./gm-compat";
import { sleep } from "./time";

const OFFLINE_MARKERS = [
	"ERR_INTERNET_DISCONNECTED",
	"接続されていません",
	"ネットワーク接続をご確認",
] as const;

/** offon 後は約5秒待機してから続行。未復帰時の追加待機上限 */
export const DEFAULT_ONLINE_TIMEOUT_MS = 5_000;
const ONLINE_POLL_MS = 300;

/** 画面遷移・読み込みがこの時間を超えたらリトライ */
export const NAVIGATION_SLOW_MS = 5_000;
const MAX_NAVIGATION_RETRIES = 2;

const PENDING_NAV_KEY = "preban_pending_navigation";

type PendingNavigation = {
	targetUrl: string;
	startedAt: number;
	attempt: number;
};

function hasOfflinePageText(): boolean {
	const text = document.body?.innerText ?? "";
	return OFFLINE_MARKERS.some((marker) => text.includes(marker));
}

function navigationTargetMatches(current: string, target: string): boolean {
	try {
		const currentUrl = new URL(current);
		const targetUrl = new URL(target);
		return (
			currentUrl.origin === targetUrl.origin &&
			currentUrl.pathname === targetUrl.pathname
		);
	} catch {
		return current.startsWith(target) || target.startsWith(current);
	}
}

async function waitForNavigationTarget(
	targetUrl: string,
	timeoutMs: number,
): Promise<boolean> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (navigationTargetMatches(window.location.href, targetUrl)) {
			return true;
		}
		await sleep(ONLINE_POLL_MS);
	}
	return navigationTargetMatches(window.location.href, targetUrl);
}

/**
 * replace 後に最大5秒待ち、着かなければリトライ。
 * 遷移が止まっても同一ページ上でポーリングが動く（unload 前）。
 */
export async function navigateReplace(url: string): Promise<boolean> {
	if (navigationTargetMatches(window.location.href, url)) {
		await gmDeleteValue(PENDING_NAV_KEY);
		return true;
	}

	for (let attempt = 0; attempt <= MAX_NAVIGATION_RETRIES; attempt++) {
		await gmSetValue(PENDING_NAV_KEY, {
			targetUrl: url,
			startedAt: Date.now(),
			attempt,
		} satisfies PendingNavigation);

		if (attempt === 0) {
			controlPanel.info(`画面遷移: ${url}`);
		} else {
			controlPanel.warn(
				`画面遷移リトライ (${attempt}/${MAX_NAVIGATION_RETRIES}): ${url}`,
			);
		}

		window.location.replace(url);

		if (await waitForNavigationTarget(url, NAVIGATION_SLOW_MS)) {
			await gmDeleteValue(PENDING_NAV_KEY);
			return true;
		}

		if (attempt >= MAX_NAVIGATION_RETRIES) {
			await gmDeleteValue(PENDING_NAV_KEY);
			controlPanel.error(
				`画面遷移が ${NAVIGATION_SLOW_MS}ms 以内に完了しませんでした（リトライ上限）`,
			);
			return false;
		}

		controlPanel.warn(`画面遷移が ${NAVIGATION_SLOW_MS}ms 超過。再試行します`);
	}

	return false;
}

/** 未完了の画面遷移を再試行。true なら呼び出し元は return */
export async function handleNavigationRecovery(): Promise<boolean> {
	if (isBrowserOfflinePage()) {
		return false;
	}

	const pending = await gmGetValue<PendingNavigation | undefined>(
		PENDING_NAV_KEY,
		undefined,
	);

	if (
		pending &&
		!navigationTargetMatches(window.location.href, pending.targetUrl)
	) {
		const ok = await navigateReplace(pending.targetUrl);
		return !ok;
	}

	if (
		pending &&
		navigationTargetMatches(window.location.href, pending.targetUrl)
	) {
		await gmDeleteValue(PENDING_NAV_KEY);
	}

	return false;
}

/** Edge 等の「接続されていません」エラー画面か */
export function isOnOfflineErrorPage(): boolean {
	return hasOfflinePageText();
}

export function isBrowserOfflinePage(): boolean {
	return isOnOfflineErrorPage() || !navigator.onLine;
}

/** オフライン画面から戻る先。エラー画面の href は使わない */
export async function resolveOfflineRecoveryUrl(
	fallbackUrl: string,
): Promise<string> {
	const pending = await gmGetValue<PendingNavigation | undefined>(
		PENDING_NAV_KEY,
		undefined,
	);
	if (pending?.targetUrl && !pending.targetUrl.startsWith("chrome-error:")) {
		return pending.targetUrl;
	}
	if (
		!isOnOfflineErrorPage() &&
		window.location.hostname.includes("p-bandai.jp")
	) {
		return window.location.href;
	}
	return fallbackUrl;
}

export async function waitForNetworkOnline(
	timeoutMs = DEFAULT_ONLINE_TIMEOUT_MS,
): Promise<boolean> {
	if (navigator.onLine) {
		return true;
	}

	controlPanel.warn("ネットワーク復帰を待機しています（機内モード OFF 後）");
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		await sleep(ONLINE_POLL_MS);
		if (navigator.onLine) {
			controlPanel.info("ネットワークが復帰しました");
			return true;
		}
	}

	controlPanel.error("ネットワーク復帰の待機がタイムアウトしました");
	return false;
}

export async function navigateWhenOnline(url: string): Promise<boolean> {
	if (!(await waitForNetworkOnline())) {
		return false;
	}
	return await navigateReplace(url);
}
