"use client";

import { useEffect, useRef } from "react";

type Frame<T> = { type: "snapshot"; sequence: number; checkedAt: number; data: T } | { type: "unavailable" | "reconnect" };

// Each connection starts with a full snapshot. The server checks the lease/session for every frame.
export function useQueueLive<T>(url: string | null, receive: (value: T) => void, stale: () => void, headers?: Record<string, string>) {
  const handlers = useRef({ receive, stale });
  useEffect(() => { handlers.current = { receive, stale }; }, [receive, stale]);
  const stableHeaders = JSON.stringify(headers ?? {});
  useEffect(() => {
    if (!url) return;
    let active = true;
    let connection: AbortController | undefined;
    let timer: number | undefined;
    let generation = 0;
    let checkedAt = 0;
    const requestHeaders = { "X-OCAIS-Request": "1", ...JSON.parse(stableHeaders) as Record<string, string> };
    const cancel = () => {
      generation++;
      connection?.abort();
      window.clearTimeout(timer);
    };
    async function open() {
      cancel();
      if (!active || !navigator.onLine) return;
      const attempt = generation;
      connection = new AbortController();
      const signal = connection.signal;
      const current = () => active && generation === attempt && !signal.aborted;
      let sequence = 0;
      let retry = 10000;
      let reader: ReadableStreamDefaultReader<string> | undefined;
      let watchdog: number | undefined;
      try {
        const response = await fetch(url! + (url!.includes("?") ? "&" : "?") + "live=1", {
          cache: "no-store", headers: requestHeaders, signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
        });
        if (!response.ok || !response.body) throw new Error("unavailable");
        reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        while (current()) {
          const chunk = await Promise.race([reader.read(), new Promise<never>((_, reject) => {
            watchdog = window.setTimeout(() => reject(new Error("snapshot timeout")), 10000);
          })]);
          window.clearTimeout(watchdog);
          if (chunk.done) break;
          buffer += chunk.value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!current()) break;
            const frame = JSON.parse(line) as Frame<T>;
            if (frame.type === "unavailable") throw new Error("unavailable");
            if (frame.type === "reconnect") { retry = 0; break; }
            if (frame.type === "snapshot" && frame.sequence > sequence && frame.checkedAt >= checkedAt) {
              sequence = frame.sequence;
              checkedAt = frame.checkedAt;
              handlers.current.receive(frame.data);
            }
          }
        }
      } catch {
        if (current()) handlers.current.stale();
      } finally {
        window.clearTimeout(watchdog);
        if (reader) void reader.cancel().catch(() => {});
      }
      if (!current()) return;
      if (retry) {
        try {
          const result = await fetch(url!, { cache: "no-store", headers: requestHeaders, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
          if (result.ok && current()) {
            const data = await result.json() as T;
            if (current()) handlers.current.receive(data);
          }
          else if (current()) handlers.current.stale();
        } catch { if (current()) handlers.current.stale(); }
      }
      if (current()) timer = window.setTimeout(() => void open(), retry);
    }
    const disconnect = () => { cancel(); handlers.current.stale(); };
    void open();
    window.addEventListener("online", open);
    window.addEventListener("offline", disconnect);
    return () => { active = false; cancel(); window.removeEventListener("online", open); window.removeEventListener("offline", disconnect); };
  }, [url, stableHeaders]);
}
