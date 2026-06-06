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
const SLOW_LOAD_RETRY_KEY = "preban_slow_load_retries";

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

function getNavigationDurationMs(): number | null {
	const entry = performance.getEntriesByType("navigation")[0] as
		| PerformanceNavigationTiming
		| undefined;
	if (!entry) {
		return null;
	}
	if (entry.loadEventEnd > 0) {
		return entry.loadEventEnd - entry.startTime;
	}
	if (entry.domContentLoadedEventEnd > 0) {
		return entry.domContentLoadedEventEnd - entry.startTime;
	}
	return performance.now() - entry.startTime;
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

/** 到着後の遅い読み込みを reload。true なら呼び出し元は return */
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
		if (!ok) {
			return true;
		}
	}

	if (
		pending &&
		navigationTargetMatches(window.location.href, pending.targetUrl)
	) {
		await gmDeleteValue(PENDING_NAV_KEY);
	}

	const duration = getNavigationDurationMs();
	if (duration === null || duration < NAVIGATION_SLOW_MS) {
		await gmDeleteValue(SLOW_LOAD_RETRY_KEY);
		return false;
	}

	const retries = await gmGetValue(SLOW_LOAD_RETRY_KEY, 0);
	if (retries >= MAX_NAVIGATION_RETRIES) {
		await gmDeleteValue(SLOW_LOAD_RETRY_KEY);
		controlPanel.warn(
			`画面読み込みが遅い (${Math.round(duration)}ms) がリトライ上限のため続行`,
		);
		return false;
	}

	controlPanel.warn(
		`画面読み込みが遅い (${Math.round(duration)}ms)。リロード (${retries + 1}/${MAX_NAVIGATION_RETRIES})`,
	);
	await gmSetValue(SLOW_LOAD_RETRY_KEY, retries + 1);
	window.location.reload();
	return true;
}

/** Edge 等の「接続されていません」エラー画面か */
export function isOnOfflineErrorPage(): boolean {
	return hasOfflinePageText();
}

export function isBrowserOfflinePage(): boolean {
	return isOnOfflineErrorPage() || !navigator.onLine;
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
