type StoredValue = string | number | boolean | object | null | undefined;

function localKey(key: string): string {
	return `preban-user-script:${key}`;
}

export async function gmGetValue<T>(key: string, fallback: T): Promise<T> {
	try {
		if (typeof GM !== "undefined" && GM.getValue) {
			return await GM.getValue(key, fallback);
		}
	} catch {
		// Some mobile userscript managers expose GM partially. Fall back below.
	}

	const raw = localStorage.getItem(localKey(key));
	if (raw == null) {
		return fallback;
	}
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

export async function gmSetValue(
	key: string,
	value: StoredValue,
): Promise<void> {
	try {
		if (typeof GM !== "undefined" && GM.setValue) {
			await GM.setValue(key, value);
			return;
		}
	} catch {
		// Fall back to localStorage below.
	}
	localStorage.setItem(localKey(key), JSON.stringify(value));
}

export async function gmDeleteValue(key: string): Promise<void> {
	try {
		if (typeof GM !== "undefined" && GM.deleteValue) {
			await GM.deleteValue(key);
			return;
		}
	} catch {
		// Fall back to localStorage below.
	}
	localStorage.removeItem(localKey(key));
}
