import { controlPanel } from "../../utils/control-panel";
import { humanScroll } from "../../utils/dom";
import { randomInt, waitRandom } from "../../utils/time";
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
} from "../utils/page-actions";

export async function handlePrebanPayment(ctx: PrebanContext): Promise<void> {
	const account = await getPrebanAccount();
	if (!account) {
		controlPanel.warn("アカウント情報がないため決済画面を処理できません");
		return;
	}
	if (await reportPageStatusIfNeeded(ctx.env, ctx.backend, account.email)) {
		return;
	}

	controlPanel.info("クレカ決済画面");
	await humanScroll(window, randomInt(200, 500));
	await waitRandom();

	if (!hasCardEntryForm()) {
		controlPanel.warn("カード入力フォームが見つかりません");
		return;
	}

	if (
		!fillCardForm({
			cardNumber: account.cardNumber,
			expMonth: account.expMonth,
			expYear: account.expYear,
			cvv: account.cvv,
		})
	) {
		return;
	}
	await waitRandom(500, 1000);

	if (hasCaptchaImage() || findCaptchaInput()) {
		controlPanel.warn(
			"画像認証を検出しました。自動入力は未対応のため手動で入力してください",
		);
		return;
	}

	if (await clickConfirmButton()) {
		await waitRandom(1000, 1500);
	}

	if (!(await clickRegisterButton())) {
		controlPanel.warn("決済画面の登録ボタンが見つかりません");
	}
}
