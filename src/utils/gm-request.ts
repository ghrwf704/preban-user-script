import { type BaseIssue, type BaseSchema, parse } from "valibot";
import { ApiError, NetworkError, TimeoutError } from "./error";

export type GmRequestOptions = {
	method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
	data?: string | FormData | Blob;
	headers?: Record<string, string>;
	timeout?: number;
};

const DEFAULT_TIMEOUT_MS = 5000;

type GmXmlHttpRequest = (details: {
	url: string;
	method: string;
	headers?: Record<string, string>;
	data?: string | FormData | Blob;
	timeout?: number;
	onload: (response: {
		status: number;
		statusText: string;
		responseText: string;
	}) => void;
	onerror: (error: { statusText?: string }) => void;
	onabort: () => void;
	ontimeout: () => void;
}) => void;

declare const GM_xmlhttpRequest: GmXmlHttpRequest | undefined;

function getXmlHttpRequest(): GmXmlHttpRequest | null {
	if (typeof GM !== "undefined" && GM.xmlHttpRequest) {
		return GM.xmlHttpRequest.bind(GM) as GmXmlHttpRequest;
	}
	if (typeof GM_xmlhttpRequest !== "undefined") {
		return GM_xmlhttpRequest;
	}
	return null;
}

export function gmRequest(
	url: string,
	options: GmRequestOptions = {},
): Promise<{ status: number; body: string }> {
	const {
		method = "GET",
		data,
		headers,
		timeout = DEFAULT_TIMEOUT_MS,
	} = options;
	const xhr = getXmlHttpRequest();
	if (xhr) {
		return new Promise((resolve, reject) => {
			xhr({
				url,
				method,
				headers,
				data,
				timeout,
				onload: (response) => {
					if (response.status >= 200 && response.status < 300) {
						resolve({ status: response.status, body: response.responseText });
					} else {
						reject(new ApiError(response.status, response.statusText));
					}
				},
				onerror: (error) => {
					reject(new NetworkError(error.statusText || "Request failed"));
				},
				onabort: () => {
					reject(new NetworkError("Request aborted"));
				},
				ontimeout: () => {
					reject(new TimeoutError());
				},
			});
		});
	}

	return new Promise((resolve, reject) => {
		const controller = new AbortController();
		const timer = window.setTimeout(() => {
			controller.abort();
			reject(new TimeoutError());
		}, timeout);
		fetch(url, {
			method,
			headers,
			body: data as BodyInit | undefined,
			signal: controller.signal,
			credentials: "omit",
		})
			.then(async (response) => {
				window.clearTimeout(timer);
				const body = await response.text();
				if (response.ok) {
					resolve({ status: response.status, body });
				} else {
					reject(new ApiError(response.status, response.statusText));
				}
			})
			.catch((error) => {
				window.clearTimeout(timer);
				if (error instanceof TimeoutError) {
					reject(error);
					return;
				}
				reject(
					new NetworkError(
						error instanceof Error ? error.message : "Request failed",
					),
				);
			});
	});
}

export async function gmRequestJson<T>(
	url: string,
	method: GmRequestOptions["method"],
	schema: BaseSchema<unknown, T, BaseIssue<unknown>>,
	options: Omit<GmRequestOptions, "method"> = {},
): Promise<{ status: number; data: T }> {
	const { status, body } = await gmRequest(url, {
		...options,
		method,
		headers: {
			...options.headers,
			...(options.data ? { "Content-Type": "application/json" } : {}),
			Accept: "application/json",
		},
	});
	return { status, data: parse(schema, JSON.parse(body)) };
}
