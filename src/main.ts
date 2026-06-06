import { prebanMain } from "./preban/main";
import { tryCaptureTerminalEidFromGoogle } from "./preban/terminal-eid";
import { controlPanel } from "./utils/control-panel";
import { isPrebanSite } from "./utils/site";

async function main() {
	if (window.self !== window.top) {
		return;
	}

	if (await tryCaptureTerminalEidFromGoogle()) {
		return;
	}

	if (isPrebanSite()) {
		await prebanMain();
		return;
	}

	await controlPanel.init();
	controlPanel.warn("このスクリプトはプレバン専用です");
}

main().catch(console.error);
