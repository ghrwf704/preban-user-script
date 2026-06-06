export type MydataProfileFields = {
	kanjiSei: string;
	kanjiMei: string;
	kanaSei: string;
	kanaMei: string;
	birthYear: string;
	birthMonth: string;
	birthDay: string;
	gender: string;
	zip: string;
	prefecture: string;
	city: string;
	address: string;
	phone: string;
};

const SELECTORS = {
	familyName: 'input[name="family_name"]',
	givenName: 'input[name="given_name"]',
	familyNameKana: 'input[name="family_name_kana"]',
	givenNameKana: 'input[name="given_name_kana"]',
	zip: 'input[name="own_zip_code"]',
	prefecture: 'select[name="own_addr1"]',
	city: 'input[name="own_addr2"]',
	address: 'input[name="own_addr3"]',
	tel1: 'input[name="tel1"]',
	tel2: 'input[name="tel2"]',
	birthYear: 'select[name="birth_year"]',
	birthMonth: 'select[name="birth_month"]',
	birthDay: 'select[name="birth_day"]',
	sex: 'select[name="sex"]',
	confirmBtn: 'input[name="confirmation"]',
} as const;

const PLACEHOLDERS = new Set([
	"姓",
	"名",
	"せい",
	"めい",
	"市区町村",
	"以下住所",
	"番地",
	"電話番号",
]);

function clean(value: string, maxLength = 80): string {
	const normalized = value.replace(/\s+/g, " ").trim();
	if (!normalized || normalized.length > maxLength) {
		return "";
	}
	return PLACEHOLDERS.has(normalized.replace(/\s/g, "")) ? "" : normalized;
}

function digits(value: string): string {
	return value.replace(/\D/g, "");
}

function inputValue(selector: string): string {
	const input = document.querySelector<HTMLInputElement>(selector);
	return clean(input?.value ?? "", 80);
}

function selectLabel(selector: string): string {
	const select = document.querySelector<HTMLSelectElement>(selector);
	if (!select || select.selectedIndex < 0) {
		return "";
	}
	const text = select.options[select.selectedIndex]?.text ?? "";
	if (text.includes("選択")) {
		return "";
	}
	return clean(text, 30);
}

const NAME_LABELS = new Set(["姓", "名", "せい", "めい", "氏", "名前"]);

function givenFromTextNodes(familySelector: string): string {
	const familyInput = document.querySelector<HTMLInputElement>(familySelector);
	const td =
		familyInput?.closest("td") ??
		familyInput?.closest("tr")?.querySelector("td") ??
		null;
	if (!td) {
		return "";
	}
	const texts = Array.from(td.childNodes)
		.filter((n) => n.nodeType === Node.TEXT_NODE)
		.map((n) => n.textContent?.trim() ?? "")
		.filter((t) => t.length > 0 && !NAME_LABELS.has(t));
	return clean(texts.join(""), 30);
}

function readNamePair(
	familySelector: string,
	givenSelector: string,
): { family: string; given: string } {
	const family = inputValue(familySelector);
	let given = inputValue(givenSelector);
	if (!given && family) {
		const row = document
			.querySelector<HTMLInputElement>(familySelector)
			?.closest("tr");
		const inputs =
			row?.querySelectorAll<HTMLInputElement>('input[type="text"]');
		if (inputs && inputs.length >= 2) {
			given = clean(inputs[1]?.value ?? "", 30);
		}
		if (!given) {
			given = givenFromTextNodes(familySelector);
		}
	}
	return { family, given };
}

function parseBirthDate(raw: string): {
	birthYear: string;
	birthMonth: string;
	birthDay: string;
} {
	const match = raw.match(/(\d{4})\D*(\d{1,2})\D*(\d{1,2})/);
	if (!match) {
		return { birthYear: "", birthMonth: "", birthDay: "" };
	}
	return {
		birthYear: match[1],
		birthMonth: match[2].padStart(2, "0"),
		birthDay: match[3].padStart(2, "0"),
	};
}

function tableField(labelIncludes: string): string {
	for (const row of document.querySelectorAll("tr")) {
		const label =
			row.querySelector("th")?.textContent?.replace(/\s/g, "") ?? "";
		if (label.includes(labelIncludes.replace(/\s/g, ""))) {
			return row.querySelector("td")?.textContent?.trim() ?? "";
		}
	}
	return "";
}

export function hasEditableMydataForm(): boolean {
	return (
		document.querySelector(SELECTORS.familyName) !== null ||
		document.querySelector(SELECTORS.confirmBtn) !== null
	);
}

export function isReadOnlyMydataView(): boolean {
	return document.querySelector('input[name="allset"]#BTN2') !== null;
}

export function dumpNameRowsHtml(): string {
	const parts: string[] = [];
	for (const row of document.querySelectorAll("tr")) {
		const th = row.querySelector("th")?.textContent?.replace(/\s/g, "") ?? "";
		if (!th.includes("お名前")) {
			continue;
		}
		const td = row.querySelector("td");
		if (!td) {
			continue;
		}
		const fields = Array.from(
			td.querySelectorAll<HTMLInputElement>("input, select"),
		).map(
			(el) =>
				`<${el.tagName.toLowerCase()} name=${el.name || "?"} val=${el.value || "∅"}>`,
		);
		const texts = Array.from(td.childNodes)
			.filter((n) => n.nodeType === Node.TEXT_NODE)
			.map((n) => n.textContent?.trim())
			.filter(Boolean);
		parts.push(`${th}: ${fields.join("")} text=[${texts.join("|")}]`);
	}
	return parts.join(" || ");
}

export function dumpMydataValues(): string {
	const raw = (sel: string) =>
		document.querySelector<HTMLInputElement>(sel)?.value ?? "∅";
	const sel = (sel: string) => {
		const el = document.querySelector<HTMLSelectElement>(sel);
		return el ? (el.options[el.selectedIndex]?.text ?? "∅") : "∅";
	};
	return [
		`family=${raw(SELECTORS.familyName)}`,
		`given=${raw(SELECTORS.givenName)}`,
		`kana姓=${raw(SELECTORS.familyNameKana)}`,
		`kana名=${raw(SELECTORS.givenNameKana)}`,
		`zip=${raw(SELECTORS.zip)}`,
		`pref=${sel(SELECTORS.prefecture)}`,
		`city=${raw(SELECTORS.city)}`,
		`addr=${raw(SELECTORS.address)}`,
		`tel1=${raw(SELECTORS.tel1)}`,
		`tel2=${raw(SELECTORS.tel2)}`,
		`sex=${sel(SELECTORS.sex)}`,
		`生年月日(table)=${tableField("生年月日")}`,
	].join(" ");
}

export function dumpMydataStructure(): string {
	const inputs = Array.from(
		document.querySelectorAll<HTMLInputElement>("input"),
	)
		.filter((el) => el.type !== "hidden")
		.map((el) => `${el.name || el.id || "?"}:${el.type}`);
	const selects = Array.from(
		document.querySelectorAll<HTMLSelectElement>("select"),
	).map((el) => el.name || el.id || "?");
	const ths = Array.from(document.querySelectorAll("th"))
		.map((el) => el.textContent?.replace(/\s/g, "") ?? "")
		.filter(Boolean);
	return `inputs=[${inputs.join(",")}] selects=[${selects.join(",")}] th=[${ths.join(",")}]`;
}

export function readMydataProfile(): MydataProfileFields | null {
	const kanji = readNamePair(SELECTORS.familyName, SELECTORS.givenName);
	const kana = readNamePair(SELECTORS.familyNameKana, SELECTORS.givenNameKana);
	const tableBirth = parseBirthDate(tableField("生年月日"));
	const birth = tableBirth.birthYear
		? tableBirth
		: {
				birthYear: selectLabel(SELECTORS.birthYear),
				birthMonth: selectLabel(SELECTORS.birthMonth),
				birthDay: selectLabel(SELECTORS.birthDay),
			};
	const phone = digits(
		`${document.querySelector<HTMLInputElement>(SELECTORS.tel1)?.value ?? ""}${document.querySelector<HTMLInputElement>(SELECTORS.tel2)?.value ?? ""}`,
	);
	const profile = {
		kanjiSei: clean(kanji.family, 20),
		kanjiMei: clean(kanji.given, 20),
		kanaSei: clean(kana.family, 30),
		kanaMei: clean(kana.given, 30),
		birthYear: digits(birth.birthYear),
		birthMonth: digits(birth.birthMonth),
		birthDay: digits(birth.birthDay),
		gender: selectLabel(SELECTORS.sex) || clean(tableField("性別"), 10),
		zip: digits(inputValue(SELECTORS.zip)),
		prefecture: selectLabel(SELECTORS.prefecture),
		city: clean(inputValue(SELECTORS.city), 60),
		address: clean(inputValue(SELECTORS.address), 80),
		phone: phone.length >= 10 && phone.length <= 11 ? phone : "",
	};
	return Object.values(profile).some(Boolean) ? profile : null;
}
