import { controlPanel } from "../../utils/control-panel";
import { waitRandom } from "../../utils/time";
import { getPrebanAccount } from "../gas-backend";
import type { PrebanContext } from "../main";
import {
	clickConfirmButton,
	clickRegisterButton,
	fillCardForm,
	findCaptchaInput,
	hasCaptchaImage,
	hasCardEntryForm,
	reportPageStatusIfNeeded,
	scrollToRegisterButton,
} from "../utils/page-actions";

export async function handlePrebanConfirm(ctx: PrebanContext): Promise<void> {
	controlPanel.info(`応募内容確認: ${window.location.pathname}`);
	await scrollToRegisterButton();
	await waitRandom();

	const account = await getPrebanAccount();
	if (!account) {
		controlPanel.warn("アカウント情報がないため確認画面を処理できません");
		return;
	}
	if (await reportPageStatusIfNeeded(ctx.env, ctx.backend, account.email)) {
		controlPanel.warn("ページ文言検知のため確認画面処理を中断");
		return;
	}

	if (hasCardEntryForm()) {
		controlPanel.info("クレカ入力欄を検出しました");
		if (
			fillCardForm({
				cardNumber: account.cardNumber,
				expMonth: account.expMonth,
				expYear: account.expYear,
				cvv: account.cvv,
			})
		) {
			await waitRandom(500, 1000);
			if (await clickConfirmButton()) {
				await waitRandom(1000, 1500);
			}
		}
	}

	if (hasCaptchaImage() || findCaptchaInput()) {
		controlPanel.warn(
			"画像認証を検出しました。自動入力は未対応のため手動で入力してください",
		);
		return;
	}

	if (!(await clickRegisterButton())) {
		controlPanel.warn("登録ボタンが見つかりません");
	}
}
