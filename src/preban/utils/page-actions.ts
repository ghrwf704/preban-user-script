import type { GasEnv } from "../../env";
import { controlPanel } from "../../utils/control-panel";
import { fillInputElement, humanClick } from "../../utils/dom";
import type { PrebanGasBackend } from "../gas-backend";
import { handlePrebanStatus } from "../helpers";

const CLICKABLE_SELECTOR =
	"a, button, input[type='button'], input[type='submit'], label";

export function isVisible(el: HTMLElement): boolean {
	const style = window.getComputedStyle(el);
	const rect = el.getBoundingClientRect();
	return (
		style.display !== "none" &&
		style.visibility !== "hidden" &&
		rect.width > 0 &&
		rect.height > 0
	);
}

function elementText(el: HTMLElement): string {
	return (el.textContent || (el as HTMLInputElement).value || "").trim();
}

export function findClickableByText(text: string): HTMLElement | null {
	const nodes = Array.from(
		document.querySelectorAll<HTMLElement>(CLICKABLE_SELECTOR),
	);
	return (
		nodes.find((el) => isVisible(el) && elementText(el).includes(text)) ?? null
	);
}

export function findClickableByTexts(
	texts: readonly string[],
): HTMLElement | null {
	for (const text of texts) {
		const el = findClickableByText(text);
		if (el) {
			return el;
		}
	}
	return null;
}

export async function reportPageStatusIfNeeded(
	env: GasEnv,
	backend: PrebanGasBackend,
	email: string,
): Promise<boolean> {
	return handlePrebanStatus(env, backend, email);
}

export function findLotteryRadioLabel(): HTMLLabelElement | null {
	const labels = Array.from(
		document.querySelectorAll<HTMLLabelElement>("label.pb24-lottery-radio"),
	);
	const byClass = labels.find(
		(label) => isVisible(label) && elementText(label).includes("【抽選販売】"),
	);
	if (byClass) {
		return byClass;
	}
	return (
		labels.find(
			(label) => isVisible(label) && elementText(label).includes("抽選販売"),
		) ?? null
	);
}

export async function selectLotteryProduct(): Promise<boolean> {
	const label = findLotteryRadioLabel();
	if (!label) {
		return false;
	}
	const radio = label.querySelector<HTMLInputElement>('input[type="radio"]');
	if (radio && !radio.checked) {
		await humanClick(label);
		radio.checked = true;
		radio.dispatchEvent(new Event("change", { bubbles: true }));
		radio.dispatchEvent(new Event("input", { bubbles: true }));
	}
	return true;
}

export function hasCaptchaImage(): boolean {
	return document.querySelector('img[src*="captcha"]') !== null;
}

export function findCaptchaInput(): HTMLInputElement | null {
	const selectors = [
		'input[name*="captcha" i]',
		'input[id*="captcha" i]',
		'input[placeholder*="認証" i]',
	];
	for (const selector of selectors) {
		const input = document.querySelector<HTMLInputElement>(selector);
		if (input && isVisible(input) && !input.disabled) {
			return input;
		}
	}
	return null;
}

const CARD_NUMBER_SELECTORS = [
	'input[name*="cardno" i]',
	'input[name*="card_no" i]',
	'input[name*="credit" i][name*="no" i]',
	'input[autocomplete="cc-number"]',
	'input[name*="ccno" i]',
];

const CARD_MONTH_SELECTORS = [
	'input[name*="month" i]',
	'input[name*="expire" i][name*="m" i]',
	'input[autocomplete="cc-exp-month"]',
	'select[name*="month" i]',
];

const CARD_YEAR_SELECTORS = [
	'input[name*="year" i]',
	'input[name*="expire" i][name*="y" i]',
	'input[autocomplete="cc-exp-year"]',
	'select[name*="year" i]',
];

const CARD_CVV_SELECTORS = [
	'input[name*="security" i]',
	'input[name*="cvv" i]',
	'input[name*="cvc" i]',
	'input[autocomplete="cc-csc"]',
];

function queryVisibleInput(
	selectors: readonly string[],
): HTMLInputElement | HTMLSelectElement | null {
	for (const selector of selectors) {
		const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(
			selector,
		);
		if (el && isVisible(el) && !("disabled" in el && el.disabled)) {
			return el;
		}
	}
	return null;
}

function setFieldValue(
	el: HTMLInputElement | HTMLSelectElement,
	value: string,
): void {
	if (el instanceof HTMLSelectElement) {
		const option = Array.from(el.options).find(
			(opt) => opt.value === value || opt.text.includes(value),
		);
		if (option) {
			el.value = option.value;
			el.dispatchEvent(new Event("change", { bubbles: true }));
		}
		return;
	}
	fillInputElement(el, value);
}

export function hasCardEntryForm(): boolean {
	if (queryVisibleInput(CARD_NUMBER_SELECTORS)) {
		return true;
	}
	const text = document.body.innerText;
	return (
		text.includes("カード番号") ||
		text.includes("クレジットカード") ||
		text.includes("セキュリティコード")
	);
}

export function fillCardForm(options: {
	cardNumber: string;
	expMonth: string;
	expYear: string;
	cvv: string;
}): boolean {
	const numberInput = queryVisibleInput(CARD_NUMBER_SELECTORS);
	if (!numberInput || numberInput instanceof HTMLSelectElement) {
		controlPanel.warn("カード番号入力欄が見つかりません");
		return false;
	}
	setFieldValue(numberInput, options.cardNumber);

	const monthInput = queryVisibleInput(CARD_MONTH_SELECTORS);
	if (monthInput) {
		setFieldValue(monthInput, options.expMonth);
	}

	const yearInput = queryVisibleInput(CARD_YEAR_SELECTORS);
	if (yearInput) {
		const year =
			options.expYear.length === 4
				? options.expYear.slice(-2)
				: options.expYear;
		setFieldValue(yearInput, year);
	}

	const cvvInput = queryVisibleInput(CARD_CVV_SELECTORS);
	if (cvvInput && !(cvvInput instanceof HTMLSelectElement)) {
		setFieldValue(cvvInput, options.cvv);
	}

	return true;
}

export async function clickRegisterButton(): Promise<boolean> {
	const btn =
		document.querySelector<HTMLElement>("#btnSubmit") ??
		findClickableByTexts(["登録", "申し込む", "確定"]);
	if (!btn) {
		return false;
	}
	controlPanel.info("登録ボタンをクリック");
	await humanClick(btn);
	return true;
}

export async function clickConfirmButton(): Promise<boolean> {
	const btn = findClickableByTexts(["内容確認へ", "内容確認", "確認"]);
	if (!btn) {
		return false;
	}
	controlPanel.info(`${elementText(btn).slice(0, 12)} をクリック`);
	await humanClick(btn);
	return true;
}
