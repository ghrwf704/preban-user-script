import { controlPanel } from "../../utils/control-panel";
import { waitRandom } from "../../utils/time";
import { navigateToLogin } from "../helpers";
import type { PrebanContext } from "../main";

export async function handlePrebanLogout(_ctx: PrebanContext): Promise<void> {
	controlPanel.info("ログアウト画面を処理します");
	await waitRandom();
	const text = document.body.innerText;
	if (text.includes("ログアウト完了") || text.includes("ゲストさん")) {
		controlPanel.info("ログアウト済み: ログインページへ移動");
		await navigateToLogin();
		return;
	}
	const loginLink =
		document.querySelector<HTMLAnchorElement>('a[href="/login/"]');
	if (loginLink) {
		loginLink.click();
		return;
	}
	await navigateToLogin();
}
