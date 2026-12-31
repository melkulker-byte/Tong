export class ApiError extends Error {
	constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
	const raw = body instanceof ArrayBuffer;
	let r: Response;
	try {
		r = await fetch('/api' + path, { method, body: raw ? body : body === undefined ? null : JSON.stringify(body), headers: raw || body === undefined ? {} : { 'content-type': 'application/json' } });
	} catch {
		throw new ApiError(0, 'You’re offline. Check your connection and try again.');
	}
	const data = await r.json().catch(() => null);
	if (!r.ok) throw new ApiError(r.status, data?.message ?? 'Tong isn’t answering. Try again in a moment.');
	return data as T;
}
