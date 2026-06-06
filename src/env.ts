import * as v from "valibot";

const NonEmptyString = (field: string) =>
	v.pipe(
		v.string(`${field} is required`),
		v.nonEmpty(`${field} cannot be empty`),
	);

const GasEnvSchema = v.object({
	VITE_DATA_SOURCE: v.optional(v.literal("gas"), "gas"),
	VITE_GAS_URL: NonEmptyString("GAS_URL"),
	VITE_TERMINAL_EID: NonEmptyString("TERMINAL_EID"),
	VITE_TERMINAL_EID_LIST: v.optional(v.string()),
	VITE_ITEM_NO: v.optional(v.string()),
	/** @deprecated VITE_ITEM_NO を推奨 */
	VITE_ITEM_URL: v.optional(v.string()),
	VITE_PREBAN_TASK: v.optional(
		v.picklist(["lottery", "profile", "mixed"]),
		"lottery",
	),
	VITE_PRODUCT_KEYWORD: v.optional(v.string(), ""),
	VITE_GMAIL_GAS_URL: v.optional(v.string()),
	VITE_LOGIN_PASSWORD_FALLBACK: v.optional(v.string()),
	VITE_IP_CHANGE_ON_FAILURE: v.optional(v.picklist(["true", "false"]), "false"),
	VITE_IP_CHANGE_SERVER_URL: v.optional(v.string()),
});

export type GasEnv = v.InferOutput<typeof GasEnvSchema>;
export type Env = GasEnv;

export function isGasEnv(env: Env): env is GasEnv {
	return env.VITE_DATA_SOURCE === "gas";
}

export function parseEnv(input: unknown): Env {
	return v.parse(GasEnvSchema, input);
}

/** GAS Web App は googleusercontent 側へリダイレクトされることがある */
const GAS_CONNECT_HOSTS = [
	"script.google.com",
	"script.googleusercontent.com",
	"googleusercontent.com",
] as const;

export function parseConnectHosts(input: Record<string, string>): string[] {
	const hosts = new Set<string>(GAS_CONNECT_HOSTS);
	try {
		const env = parseEnv(input);
		hosts.add(new URL(env.VITE_GAS_URL).hostname);
		if (env.VITE_GMAIL_GAS_URL) {
			hosts.add(new URL(env.VITE_GMAIL_GAS_URL).hostname);
		}
		if (env.VITE_IP_CHANGE_SERVER_URL) {
			hosts.add(new URL(env.VITE_IP_CHANGE_SERVER_URL).hostname);
		}
	} catch {
		// ビルド時 .env 未設定
	}
	return [...hosts];
}
