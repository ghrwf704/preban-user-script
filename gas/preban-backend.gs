/**
 * プレバン抽選応募 — GAS バックエンド
 * EIDは使用しない。空き行（STATUS空欄）をランダムに返す。
 * 取得時に STATUS=処理中 + X列に取得時刻(ms)を記録。
 * 処理中でも5分超過した行は再取得可能（クラッシュ端末の自動解放）。
 *
 * login 選出条件:
 * - A列(EMAIL)・B列(PW) にデータあり
 * - C列〜P列のいずれか1列以上にデータあり
 */

const COL = {
	EMAIL: 1,
	PW: 2,
	KANJI_SEI: 3,
	KANJI_MEI: 4,
	KANA_SEI: 5,
	KANA_MEI: 6,
	BIRTH_Y: 7,
	BIRTH_M: 8,
	BIRTH_D: 9,
	GENDER: 10,
	ZIP: 11,
	PREF: 12,
	CITY: 13,
	ADDRESS: 14,
	PHONE: 15,
	STATUS: 16,
	CARD1: 17,
	CARD2: 18,
	CARD3: 19,
	CARD4: 20,
	CVV: 21,
	EXP_MM: 22,
	EXP_YY: 23,
	LOCK_AT: 24, // 旧EID列を「処理中の取得時刻(ms)」として再利用
};

const SHEET_NAME = "プレバン";
const STATUS_DONE = "登録済み";
const STATUS_PROCESSING = "処理中";
const LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5分

function doGet(e) {
	const mode = (e.parameter.mode || "").trim();
	const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
	if (!sheet) {
		return json({ error: SHEET_NAME + " シートがありません" });
	}

	if (mode === "login") {
		return handleLogin(sheet, e.parameter.eid || "");
	}
	if (mode === "end") {
		return handleEnd(sheet, e.parameter.email || "", e.parameter.eid || "");
	}
	if (mode === "ban") {
		return handleBan(sheet, e.parameter.email || "", e.parameter.eid || "");
	}
	if (mode === "status") {
		return handleStatus(
			sheet,
			e.parameter.email || "",
			e.parameter.status || "",
			e.parameter.eid || "",
		);
	}
	if (mode === "sync_profile") {
		return handleSyncProfile(sheet, e.parameter);
	}

	return json({ error: "unknown mode: " + mode });
}

/** C列〜P列のいずれかに非空データがあるか */
function hasDataInColumnsCtoP(row) {
	for (let col = COL.KANJI_SEI; col <= COL.STATUS; col++) {
		if (trim(row[col - 1]) !== "") {
			return true;
		}
	}
	return false;
}

/** login 候補行: A・B必須 + C〜Pのどれか1つ以上 */
function isEligibleLoginRow(row) {
	if (!trim(row[COL.EMAIL - 1]) || !trim(row[COL.PW - 1])) {
		return false;
	}
	return hasDataInColumnsCtoP(row);
}

function handleLogin(sheet, eid) {
	const lock = LockService.getScriptLock();
	try {
		lock.waitLock(10000);
	} catch (e) {
		return json({ error: "ロック取得に失敗しました。再試行してください" });
	}

	try {
		const lastRow = sheet.getLastRow();
		if (lastRow < 2) {
			return json({ error: "データ行がありません" });
		}

		const n = lastRow - 1;
		const display = sheet.getRange(2, 1, n, COL.LOCK_AT).getDisplayValues();
		const lockVals = sheet.getRange(2, COL.LOCK_AT, n, 1).getValues();
		const now = Date.now();

		// 空き行（STATUS空欄）または 処理中だが5分超過した行を集める
		const candidates = [];
		for (let i = 0; i < display.length; i++) {
			const row = display[i];
			const status = trim(row[COL.STATUS - 1]);

			if (!isEligibleLoginRow(row)) {
				continue;
			}

			if (status === "") {
				candidates.push(i);
			} else if (status === STATUS_PROCESSING) {
				const lockAt = Number(lockVals[i][0]) || 0;
				if (now - lockAt > LOCK_TIMEOUT_MS) {
					candidates.push(i); // 期限切れ → 再取得可
				}
			}
		}

		if (candidates.length === 0) {
			return json({ error: "未処理のアカウントがありません" });
		}

		// ランダムで1件選び、即座に「処理中」+取得時刻で確保
		const pick = candidates[Math.floor(Math.random() * candidates.length)];
		const row = display[pick];
		const rowNum = pick + 2;
		sheet.getRange(rowNum, COL.STATUS).setValue(STATUS_PROCESSING);
		sheet.getRange(rowNum, COL.LOCK_AT).setValue(now);
		SpreadsheetApp.flush();

		return json({
			email: trim(row[COL.EMAIL - 1]),
			pw: trim(row[COL.PW - 1]),
			rowNum: rowNum,
			kanjiSei: trim(row[COL.KANJI_SEI - 1]),
			kanjiMei: trim(row[COL.KANJI_MEI - 1]),
			kanaSei: trim(row[COL.KANA_SEI - 1]),
			kanaMei: trim(row[COL.KANA_MEI - 1]),
			zip: trim(row[COL.ZIP - 1]).replace(/\D/g, ""),
			prefecture: trim(row[COL.PREF - 1]),
			city: trim(row[COL.CITY - 1]),
			address: trim(row[COL.ADDRESS - 1]),
			phone: normalizePhone(row[COL.PHONE - 1]),
			gender: trim(row[COL.GENDER - 1]),
			card1: pad4(row[COL.CARD1 - 1]),
			card2: pad4(row[COL.CARD2 - 1]),
			card3: pad4(row[COL.CARD3 - 1]),
			card4: pad4(row[COL.CARD4 - 1]),
			cvv: trim(row[COL.CVV - 1]),
			expMM: pad2(row[COL.EXP_MM - 1]),
			expYY: pad2(row[COL.EXP_YY - 1]),
		});
	} finally {
		lock.releaseLock();
	}
}

function handleEnd(sheet, email, eid) {
	const rowNum = findRowByEmail(sheet, email);
	if (!rowNum) {
		return json({ error: "email not found" });
	}
	sheet.getRange(rowNum, COL.STATUS).setValue(STATUS_DONE);
	sheet.getRange(rowNum, COL.LOCK_AT).clearContent();
	return json({ ok: true, status: STATUS_DONE });
}

function handleBan(sheet, email, eid) {
	return handleStatus(sheet, email, "BAN", eid);
}

function handleStatus(sheet, email, status, eid) {
	if (!email || !status) {
		return json({ error: "email と status が必要です" });
	}
	const rowNum = findRowByEmail(sheet, email);
	if (!rowNum) {
		return json({ error: "email not found" });
	}
	sheet.getRange(rowNum, COL.STATUS).setValue(status);
	sheet.getRange(rowNum, COL.LOCK_AT).clearContent();
	return json({ ok: true, status: status });
}

function handleSyncProfile(sheet, p) {
	const email = trim(p.email || "");
	if (!email) {
		return json({ error: "email が必要です" });
	}
	const rowNum = findRowByEmail(sheet, email);
	if (!rowNum) {
		return json({ error: "email not found" });
	}
	if (p.kanjiSei) sheet.getRange(rowNum, COL.KANJI_SEI).setValue(trim(p.kanjiSei));
	if (p.kanjiMei) sheet.getRange(rowNum, COL.KANJI_MEI).setValue(trim(p.kanjiMei));
	if (p.kanaSei) sheet.getRange(rowNum, COL.KANA_SEI).setValue(trim(p.kanaSei));
	if (p.kanaMei) sheet.getRange(rowNum, COL.KANA_MEI).setValue(trim(p.kanaMei));
	if (p.birthYear) sheet.getRange(rowNum, COL.BIRTH_Y).setValue(trim(p.birthYear));
	if (p.birthMonth) sheet.getRange(rowNum, COL.BIRTH_M).setValue(pad2(p.birthMonth));
	if (p.birthDay) sheet.getRange(rowNum, COL.BIRTH_D).setValue(pad2(p.birthDay));
	if (p.gender) sheet.getRange(rowNum, COL.GENDER).setValue(trim(p.gender));
	if (p.zip) sheet.getRange(rowNum, COL.ZIP).setValue(trim(p.zip).replace(/\D/g, ""));
	if (p.prefecture) sheet.getRange(rowNum, COL.PREF).setValue(trim(p.prefecture));
	if (p.city) sheet.getRange(rowNum, COL.CITY).setValue(trim(p.city));
	if (p.address) sheet.getRange(rowNum, COL.ADDRESS).setValue(trim(p.address));
	if (p.phone) sheet.getRange(rowNum, COL.PHONE).setValue(normalizePhone(p.phone));
	return json({ ok: true });
}

function findRowByEmail(sheet, email) {
	const lastRow = sheet.getLastRow();
	if (lastRow < 2) return 0;

	const emails = sheet.getRange(2, COL.EMAIL, lastRow - 1, 1).getDisplayValues();
	for (let i = 0; i < emails.length; i++) {
		if (trim(emails[i][0]) === trim(email)) {
			return i + 2;
		}
	}
	return 0;
}

function pad4(v) {
	const s = trim(v).replace(/\D/g, "");
	if (s.length === 0) return "";
	return s.padStart(4, "0").slice(-4);
}

function pad2(v) {
	const s = trim(v).replace(/\D/g, "");
	if (s.length === 0) return "";
	return s.padStart(2, "0").slice(-2);
}

function normalizePhone(v) {
	const s = trim(v).replace(/\D/g, "");
	return s;
}

function trim(v) {
	return String(v == null ? "" : v).trim();
}

function json(obj) {
	return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
		ContentService.MimeType.JSON,
	);
}
