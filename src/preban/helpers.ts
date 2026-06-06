import type { GasEnv } from "../env";
import { controlPanel } from "../utils/control-panel";
import { navigateWhenOnline } from "../utils/network";
import type { PrebanGasBackend } from "./gas-backend";

export const PREBAN_LOGIN_URL = "https://p-bandai.jp/login/";
export const PREBAN_LOGOUT_URL = "https://p-bandai.jp/logout/";

const STATUS_RULES = [
	{ includes: "応募完了", label: "登録済み", success: true },
	{ includes: "ご応募を受付", label: "登録済み", success: true },
	{ includes: "手続きが完了", label: "登録済み", success: true },
	{ includes: "申込済み", label: "登録済み", success: true },
	{
		includes:
			"大変申し訳ございませんが、お客様はご応募できない会員状態となっております",
		label: "応募不可",
		success: false,
	},
	{ includes: "受付終了", label: "受付終了", success: false },
	{
		includes: "ログインID(メールアドレス)またはパスワードが正しくありません",
		label: "ログイン失敗",
		success: false,
	},
	{
		includes: "お客様はログインいただけない",
		label: "ログイン不可",
		success: false,
	},
	{
		includes: "不正なアクセスです",
		label: "不正なアクセス",
		success: false,
	},
	{
		includes: "不正なエラー",
		label: "不正なエラー",
		success: false,
	},
	{
		includes: "現在ご利用いただけない",
		label: "利用不可",
		success: false,
	},
	{
		includes: "ログインをしていただけない状態",
		label: "ログイン不可",
		success: false,
	},
] as const;

export type HandlePrebanStatusOptions = {
	/** ログイン試行前は true（前回のエラー文言で即停止しない） */
	skipLoginFailure?: boolean;
};

export async function handlePrebanStatus(
	_env: GasEnv,
	backend: PrebanGasBackend,
	email: string,
	options?: HandlePrebanStatusOptions,
): Promise<boolean> {
	const text = document.body.innerText;
	const rule = STATUS_RULES.find((r) => {
		if (options?.skipLoginFailure && r.label === "ログイン失敗") {
			return false;
		}
		return text.includes(r.includes);
	});
	if (!rule) {
		return false;
	}
	if (rule.success) {
		await backend.reportComplete(email);
		controlPanel.success(`応募完了: ${email}`);
	} else {
		await backend.reportStatus(email, rule.label);
		controlPanel.error(`エラー検知: ${rule.label}`);
		if (rule.label === "ログイン失敗") {
			await controlPanel.setEnabled(false);
			controlPanel.warn(
				"ログイン失敗を検知したため停止しました。手動で確認してください",
			);
			return true;
		}
	}
	await navigateWhenOnline(PREBAN_LOGOUT_URL);
	return true;
}

export async function navigateToLogout(): Promise<void> {
	await navigateWhenOnline(PREBAN_LOGOUT_URL);
}

export async function navigateToLogin(): Promise<void> {
	await navigateWhenOnline(PREBAN_LOGIN_URL);
}

export async function navigateToItemUrl(itemUrl: string): Promise<void> {
	await navigateWhenOnline(itemUrl);
}
