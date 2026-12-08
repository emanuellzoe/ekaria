type Level = "debug" | "info" | "warn" | "error";

function emit(level: Level, scope: string, msg: string, data?: unknown) {
  const line = { t: new Date().toISOString(), level, scope, msg, ...(data ? { data } : {}) };
  (level === "error" ? console.error : console.log)(JSON.stringify(line));
}

export function logger(scope: string) {
  return {
    debug: (m: string, d?: unknown) => emit("debug", scope, m, d),
    info: (m: string, d?: unknown) => emit("info", scope, m, d),
    warn: (m: string, d?: unknown) => emit("warn", scope, m, d),
    error: (m: string, d?: unknown) => emit("error", scope, m, d),
  };
}
