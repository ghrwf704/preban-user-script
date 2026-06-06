import { controlPanel } from "../../utils/control-panel";
import { humanClick, humanScroll } from "../../utils/dom";
import { randomInt, waitRandom } from "../../utils/time";
import { getPrebanAccount } from "../gas-backend";
import type { PrebanContext } from "../main";
import {
	findClickableByText,
	reportPageStatusIfNeeded,
} from "../utils/page-actions";

export async function handlePrebanItem(ctx: PrebanContext): Promise<void> {
	const account = await getPrebanAccount();
	if (
		account &&
		(await reportPageStatusIfNeeded(ctx.env, ctx.backend, account.email))
	) {
		return;
	}

	await humanScroll(window, randomInt(200, 500));
	await waitRandom();

	const btn = findClickableByText("抽選販売に申し込む");
	if (!btn) {
		if (document.body.innerText.includes("受付終了")) {
			controlPanel.warn("受付終了のため抽選申込をスキップします");
			if (account) {
				await ctx.backend.reportStatus(account.email, "受付終了");
			}
			return;
		}
		controlPanel.error("抽選申込ボタンが見つかりません");
		return;
	}
	controlPanel.info("商品ページ: 抽選販売に申し込む");
	await humanClick(btn);
}
