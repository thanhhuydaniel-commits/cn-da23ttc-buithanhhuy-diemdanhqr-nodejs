let cachedCsrfToken = "";
let onUnauthorizedHandler = null;

export function setCsrfToken(token) {
  cachedCsrfToken = token || "";
}

export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

export async function ensureCsrfToken(forceRefresh = false) {
  if (cachedCsrfToken && !forceRefresh) return cachedCsrfToken;
  const res = await fetch("/api/auth/csrf-token", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Không lấy được mã bảo mật CSRF.");
  }
  const data = await res.json();
  cachedCsrfToken = data.csrfToken || "";
  return cachedCsrfToken;
}

export class ApiError extends Error {
  constructor(message, status, code = null, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request(method, url, { body, headers = {}, raw = false, retryCsrf = true } = {}) {
  const isMutating = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
  const finalHeaders = { ...headers };

  if (isMutating) {
    const token = await ensureCsrfToken(false);
    finalHeaders["x-csrf-token"] = token;
  }

  let finalBody = body;
  if (body !== undefined && !raw) {
    finalHeaders["Content-Type"] = "application/json";
    finalBody = JSON.stringify(body);
  }

  const res = await fetch(url, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: finalHeaders,
    body: finalBody,
  });

  if (res.status === 403 && isMutating && retryCsrf) {
    const text = await res.text();
    if (text.includes("CSRF") || text.includes("EBADCSRFTOKEN")) {
      await ensureCsrfToken(true);
      return request(method, url, { body, headers, raw, retryCsrf: false });
    }
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      // ignore
    }
    throw new ApiError(parsed?.message || "Không có quyền thực hiện thao tác.", 403, parsed?.code, parsed);
  }

  let data = null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  } else {
    const txt = await res.text();
    data = txt ? { message: txt } : null;
  }

  if (res.status === 401 && url !== "/api/auth/login") {
    onUnauthorizedHandler?.({
      url,
      status: 401,
      code: data?.code || null,
      message: data?.message || "",
    });
  }

  if (!res.ok) {
    throw new ApiError(
      data?.message || `Yêu cầu thất bại (${res.status}).`,
      res.status,
      data?.code || null,
      data
    );
  }

  return data;
}

export const api = {
  get: (url) => request("GET", url),
  post: (url, body) => request("POST", url, { body }),
  patch: (url, body) => request("PATCH", url, { body }),
  del: (url, body) => request("DELETE", url, { body }),
  uploadExcel: (url, arrayBuffer, extraHeaders = {}) =>
    request("POST", url, {
      body: arrayBuffer,
      raw: true,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ...extraHeaders,
      },
    }),
};
