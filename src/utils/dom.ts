import { randomInt, sleep, waitRandom } from "./time";

function queryElement<T extends Element>(
	el: Element | Document,
	selector: string,
	errorMessage: string,
): T {
	const element = el.querySelector<T>(selector);
	if (!element) {
		throw new Error(errorMessage);
	}
	return element;
}

export function click(el: Element | Document, selector: string): void {
	const element = queryElement<HTMLElement>(
		el,
		selector,
		`セレクターに一致する要素が見つかりません: ${selector}`,
	);
	element.click();
}

export function fillInput(
	el: Element | Document,
	selector: string,
	value: string,
): void {
	const input = queryElement<HTMLInputElement>(
		el,
		selector,
		`セレクターに一致する入力要素が見つかりません: ${selector}`,
	);
	fillInputElement(input, value);
}

export function fillInputElement(input: HTMLInputElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event("input", { bubbles: true }));
	input.dispatchEvent(new Event("change", { bubbles: true }));
}

const FORM_SUBMITTER_SELECTORS =
	"#btnLogin, button[type='submit'], input[type='submit']";

/**
 * パスワード欄で Enter を押したときと同じくフォームを送信する。
 * dispatchEvent の KeyboardEvent だけではブラウザの既定送信が走らないため requestSubmit を使う。
 */
export function submitInputFormWithEnter(input: HTMLInputElement): boolean {
	input.focus();
	const form = input.form;
	if (!form) {
		return false;
	}
	const submitter = form.querySelector<HTMLButtonElement | HTMLInputElement>(
		FORM_SUBMITTER_SELECTORS,
	);
	form.requestSubmit(submitter ?? undefined);
	return true;
}

export function selectOption(
	el: Element | Document,
	selector: string,
	value: string,
): void {
	const select = queryElement<HTMLSelectElement>(
		el,
		selector,
		`セレクターに一致するセレクト要素が見つかりません: ${selector}`,
	);
	select.value = value;
	select.dispatchEvent(new Event("change", { bubbles: true }));
}

export async function scrollIntoView(
	el: Element | Document,
	selector: string,
): Promise<void> {
	const element = queryElement<HTMLElement>(
		el,
		selector,
		`セレクターに一致する要素が見つかりません: ${selector}`,
	);
	await new Promise<void>((resolve) => {
		requestAnimationFrame(() => {
			element.scrollIntoView({ behavior: "smooth", block: "center" });
			resolve();
		});
	});
}

/**
 * 対象要素までスクロールしてからクリックする
 */
export async function humanClick(el: HTMLElement): Promise<void> {
	el.scrollIntoView({ behavior: "smooth", block: "center" });
	await sleep(randomInt(800, 1200));
	el.click();
	await waitRandom(1000, 1500);
}

/**
 * クリック後に短距離スクロールと待機を入れて遷移を安定させる
 */
export async function humanClickWithFollowUp(
	el: HTMLElement,
	scrollMin = 200,
	scrollMax = 500,
	waitMin = 1000,
	waitMax = 1500,
): Promise<void> {
	await humanClick(el);
	await humanScroll(window, randomInt(scrollMin, scrollMax));
	await waitRandom(waitMin, waitMax);
}

/**
 * 人間がスクロールしたようにページを少しずつスクロールする
 */
export async function humanScroll(
	target: Element | Window = window,
	distance?: number,
): Promise<void> {
	const scrollable =
		target instanceof Window ? document.documentElement : target;
	const totalDistance =
		distance ?? scrollable.scrollHeight - scrollable.clientHeight;

	if (totalDistance <= 0) {
		return;
	}

	let scrolled = 0;
	while (scrolled < totalDistance) {
		const step = randomInt(30, 120);
		const remaining = totalDistance - scrolled;
		const amount = Math.min(step, remaining);

		if (target instanceof Window) {
			target.scrollBy({ top: amount, behavior: "smooth" });
		} else {
			(target as Element).scrollBy({ top: amount, behavior: "smooth" });
		}

		scrolled += amount;
		await sleep(randomInt(50, 200));
	}
}
