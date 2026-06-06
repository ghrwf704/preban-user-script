export class ApiError extends Error {
	constructor(
		public readonly status: number,
		public readonly statusText: string,
	) {
		super(`HTTP ${status}: ${statusText}`);
		this.name = "ApiError";
	}
}

export class NetworkError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "NetworkError";
	}
}

export class TimeoutError extends Error {
	constructor() {
		super("Request timeout");
		this.name = "TimeoutError";
	}
}

function hasMessage(value: unknown): value is { message: string } {
	return (
		typeof value === "object" &&
		value !== null &&
		"message" in value &&
		typeof (value as { message: unknown }).message === "string"
	);
}

/**
 * 未知のエラーから安全にメッセージ文字列を取得する
 *
 * @param error - 取得元のエラー（任意の型）
 * @param fallbackMessage - エラーメッセージが取得できない場合の fallback メッセージ（デフォルト: "Unknown error"）
 * @returns 取得したエラーメッセージ、または fallback メッセージ
 */
export function getSafeErrorMessage(
	error: unknown,
	fallbackMessage = "Unknown error",
): string {
	if (error instanceof Error) {
		return error.message || fallbackMessage;
	}

	if (typeof error === "string") {
		return error;
	}

	if (hasMessage(error)) {
		return error.message;
	}

	return fallbackMessage;
}
