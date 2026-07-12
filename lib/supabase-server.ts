type QueryValue = string | number | boolean;

function credentials() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase server credentials are unavailable");
  return { url, key };
}

export async function supabaseRequest<T>(
  path: string,
  options: RequestInit & { query?: Record<string, QueryValue> } = {},
): Promise<T> {
  const { url, key } = credentials();
  const target = new URL(`/rest/v1/${path}`, url);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    target.searchParams.set(name, String(value));
  }
  const response = await fetch(target, {
    ...options,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      prefer: "return=representation",
      ...options.headers,
    },
  });
  const body = await response.text();
  if (!response.ok) {
    let message = body;
    try { message = JSON.parse(body).message ?? body; } catch {}
    throw new Error(`Supabase ${response.status}: ${message}`);
  }
  return (body ? JSON.parse(body) : null) as T;
}
