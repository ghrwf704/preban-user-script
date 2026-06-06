import { controlPanel } from "../../utils/control-panel";
import { humanScroll } from "../../utils/dom";
import { randomInt } from "../../utils/time";
import { getPrebanAccount } from "../gas-backend";
import { navigateToLogout } from "../helpers";
import type { PrebanContext } from "../main";

export async function handlePrebanComplete(ctx: PrebanContext): Promise<void> {
	const account = await getPrebanAccount();
	const text = document.body.innerText;
	if (
		!account ||
		(!text.includes("応募完了") &&
			!text.includes("ご応募を受付") &&
			!text.includes("手続きが完了"))
	) {
		return;
	}
	await humanScroll(window, randomInt(200, 500));
	await ctx.backend.reportComplete(account.email);
	controlPanel.success(`応募受付完了: ${account.email}（次アカウントへ継続）`);
	await navigateToLogout();
}
