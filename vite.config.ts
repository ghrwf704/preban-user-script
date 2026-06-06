import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import monkey from "vite-plugin-monkey";
import { parseConnectHosts } from "./src/env";

const pkg = JSON.parse(readFileSync("./package.json", "utf-8"));

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "");
	const connect = parseConnectHosts(env);

	return {
		plugins: [
			monkey({
				entry: "src/main.ts",
				userscript: {
					name: `入力補助_ver${pkg.version}`,
					version: pkg.version,
					description: "Premium Bandai automation",
					match: [
						"*://p-bandai.jp/*",
						"*://www.p-bandai.jp/*",
						"*://*.p-bandai.jp/*",
						"*://*.sps-system.com/*",
						"https://fep.sps-system.com/*",
						"*://www.google.com/*",
						"*://www.google.co.jp/*",
					],
					"run-at": "document-end",
					grant: [
						"GM.xmlHttpRequest",
						"GM_xmlhttpRequest",
						"GM.getValue",
						"GM.setValue",
						"GM.deleteValue",
					],
					connect,
					author: "@hogepiyo",
				},
			}),
		],
	};
});
