import type { GasEnv } from "../env";
import { controlPanel } from "./control-panel";
import { getSafeErrorMessage } from "./error";
import { gmSetValue } from "./gm-compat";
import { gmRequest } from "./gm-request";
import { sleep } from "./time";

const NEED_IP_CHANGE_KEY = "need_ip_change";
const LOGIN_IP_CHANGE_WAIT_MS = 5000;

/** ログイン前のIP変更（offon を投げっぱなし → 5秒待機 → ログイン続行） */
export async function requestIpChangeBeforeLogin(
	env: GasEnv,
	eid: string,
): Promise<boolean> {
	if (env.VITE_IP_CHANGE_ON_FAILURE !== "true") {
		return true;
	}
	await gmSetValue(NEED_IP_CHANGE_KEY, {
		reason: "login",
		at: Date.now(),
		eid,
	});

	const serverUrl = env.VITE_IP_CHANGE_SERVER_URL;
	if (!serverUrl) {
		controlPanel.warn(
			"IP変更を要求しました（need_ip_change）。VITE_IP_CHANGE_SERVER_URL が未設定です。",
		);
		return true;
	}

	const url = new URL(serverUrl);
	url.searchParams.set("eid", eid);
	url.searchParams.set("status", "offon");
	void gmRequest(url.toString(), { method: "GET", timeout: 8000 }).catch(
		(e) => {
			controlPanel.error(`IP変更要求に失敗: ${getSafeErrorMessage(e)}`);
		},
	);
	controlPanel.warn("PCへIP変更を要求しました（offon / login）");
	await sleep(LOGIN_IP_CHANGE_WAIT_MS);
	return true;
}
