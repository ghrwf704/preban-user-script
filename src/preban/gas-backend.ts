import * as v from "valibot";
import type { GasEnv } from "../env";
import { controlPanel } from "../utils/control-panel";
import { getSafeErrorMessage } from "../utils/error";
import { buildGasUrl, gasGetJson } from "../utils/gas-request";
import { gmDeleteValue, gmGetValue, gmSetValue } from "../utils/gm-compat";
import { type PrebanAccount, PrebanAccountSchema } from "./types";
import type { MydataProfileFields } from "./utils/form-fill";

const SESSION_KEY = "preban_account";

function digits(value: unknown): string {
	return String(value ?? "").replace(/\D/g, "");
}

function pad2(value: unknown): string {
	const s = digits(value);
	return s ? s.padStart(2, "0").slice(-2) : "";
}

function pad4(value: unknown): string {
	const s = digits(value);
	return s ? s.padStart(4, "0").slice(-4) : "";
}

export class PrebanGasBackend {
	private eid: string;

	constructor(
		private readonly env: GasEnv,
		eid: string,
	) {
		this.eid = eid;
	}

	setEid(eid: string): void {
		this.eid = eid;
	}

	getEid(): string {
		return this.eid;
	}

	private async gasGet(
		params: Record<string, string | undefined>,
		timeoutMs = 15_000,
	): Promise<Record<string, unknown>> {
		const url = buildGasUrl(this.env.VITE_GAS_URL, params);
		try {
			const { status, data } = await gasGetJson(url, timeoutMs);
			controlPanel.info(`GAS GET ${params.mode ?? "?"} ${status}`);
			return data;
		} catch (e) {
			controlPanel.error(
				`GAS通信失敗 (${params.mode ?? "?"}): ${getSafeErrorMessage(e)}`,
			);
			throw e;
		}
	}

	private buildAccount(data: Record<string, unknown>): PrebanAccount {
		const password = String(
			data.pw || this.env.VITE_LOGIN_PASSWORD_FALLBACK || "",
		);
		if (!password) {
			throw new Error("ログインパスワードが設定されていません");
		}
		const cardParts: [string, string, string, string] = [
			pad4(data.card1),
			pad4(data.card2),
			pad4(data.card3),
			pad4(data.card4),
		];
		return v.parse(PrebanAccountSchema, {
			rowNum:
				typeof data.rowNum === "number"
					? data.rowNum
					: Number(data.rowNum) || 0,
			email: String(data.email ?? ""),
			password,
			kanjiSei: String(data.kanjiSei ?? ""),
			kanjiMei: String(data.kanjiMei ?? ""),
			kanaSei: String(data.kanaSei ?? ""),
			kanaMei: String(data.kanaMei ?? ""),
			zip: digits(data.zip),
			prefecture: String(data.prefecture ?? ""),
			city: String(data.city ?? ""),
			address: String(data.address ?? ""),
			building: String(data.building ?? ""),
			phone: digits(data.phone),
			phone2: digits(data.phone2),
			gender: String(data.gender ?? ""),
			cardParts,
			cardNumber: cardParts.join(""),
			cvv: digits(data.cvv),
			expMonth: pad2(data.expMM),
			expYear: pad2(data.expYY),
		});
	}

	async acquireAccount(): Promise<PrebanAccount> {
		const data = await this.gasGet({ mode: "login", eid: this.eid });
		if (data.error) {
			throw new Error(String(data.error));
		}
		if (!data.email) {
			throw new Error("GASからメールアドレスを取得できませんでした");
		}
		const account = this.buildAccount(data);
		await gmSetValue(SESSION_KEY, JSON.stringify(account));
		return account;
	}

	/** 対象アカウントが無い場合は null（バッチ終了判定に使う） */
	async tryAcquireAccount(): Promise<PrebanAccount | null> {
		const data = await this.gasGet({ mode: "login", eid: this.eid });
		if (data.error || !data.email) {
			return null;
		}
		const account = this.buildAccount(data);
		await gmSetValue(SESSION_KEY, JSON.stringify(account));
		return account;
	}

	async getStoredAccount(): Promise<PrebanAccount | null> {
		const raw = await gmGetValue(SESSION_KEY, "");
		if (!raw) {
			return null;
		}
		return v.parse(PrebanAccountSchema, JSON.parse(raw));
	}

	async clearAccount(): Promise<void> {
		await gmDeleteValue(SESSION_KEY);
	}

	async reportComplete(email: string): Promise<void> {
		await this.gasGet({ mode: "end", email, eid: this.eid });
		await this.clearAccount();
	}

	async reportStatus(email: string, status: string): Promise<void> {
		await this.gasGet({ mode: "status", email, status, eid: this.eid });
		await this.clearAccount();
	}

	async syncProfile(email: string, fields: MydataProfileFields): Promise<void> {
		const data = await this.gasGet(
			{
				mode: "sync_profile",
				email,
				eid: this.eid,
				kanjiSei: fields.kanjiSei || undefined,
				kanjiMei: fields.kanjiMei || undefined,
				kanaSei: fields.kanaSei || undefined,
				kanaMei: fields.kanaMei || undefined,
				birthYear: fields.birthYear || undefined,
				birthMonth: fields.birthMonth || undefined,
				birthDay: fields.birthDay || undefined,
				gender: fields.gender || undefined,
				zip: fields.zip || undefined,
				prefecture: fields.prefecture || undefined,
				city: fields.city || undefined,
				address: fields.address || undefined,
				phone: fields.phone || undefined,
			},
			60_000,
		);
		if (data.error) {
			throw new Error(String(data.error));
		}
		controlPanel.info(`GASへプロフィール反映: ${email}`);
	}
}

export async function getPrebanAccount(): Promise<PrebanAccount | null> {
	const raw = await gmGetValue(SESSION_KEY, "");
	if (!raw) {
		return null;
	}
	return v.parse(PrebanAccountSchema, JSON.parse(raw));
}
