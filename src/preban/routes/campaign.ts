import { controlPanel } from "../../utils/control-panel";
import { humanScroll } from "../../utils/dom";
import { randomInt, waitRandom } from "../../utils/time";
import { getPrebanAccount } from "../gas-backend";
import type { PrebanContext } from "../main";
import {
	clickConfirmButton,
	reportPageStatusIfNeeded,
	selectLotteryProduct,
} from "../utils/page-actions";

export async function handlePrebanCampaign(ctx: PrebanContext): Promise<void> {
	const account = await getPrebanAccount();
	if (
		account &&
		(await reportPageStatusIfNeeded(ctx.env, ctx.backend, account.email))
	) {
		return;
	}

	controlPanel.info("抽選応募画面");
	await humanScroll(window, randomInt(200, 500));
	await waitRandom();

	if (await selectLotteryProduct()) {
		controlPanel.info("抽選商品を選択しました");
		await waitRandom(1500, 2500);
	} else {
		controlPanel.warn("抽選ラジオボタンが見つかりません（単一商品の可能性）");
	}

	if (!(await clickConfirmButton())) {
		controlPanel.warn("内容確認ボタンが見つかりません");
	}
}
