const LOGIN_FAILURE_TEXT =
	"ログインID(メールアドレス)またはパスワードが正しくありません";
const LOGIN_SUBMITTED_KEY = "preban_login_submitted";

export function hasLoginFailureMessage(): boolean {
	return document.body.innerText.includes(LOGIN_FAILURE_TEXT);
}

export function getLoginSubmittedEmail(): string | null {
	return sessionStorage.getItem(LOGIN_SUBMITTED_KEY);
}

export function markLoginSubmitted(email: string): void {
	sessionStorage.setItem(LOGIN_SUBMITTED_KEY, email);
}

export function clearLoginSubmitted(): void {
	sessionStorage.removeItem(LOGIN_SUBMITTED_KEY);
}

/** 自分が送信した直後のログイン失敗か */
export function isLoginFailureAfterSubmit(email: string): boolean {
	return hasLoginFailureMessage() && getLoginSubmittedEmail() === email;
}
