"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export async function receptionPost<T>(command: object): Promise<T> {
  if (!navigator.onLine) throw new Error("offline");
  const response = await fetch("/api/reception", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function useReception<T>() {
  const [offline, setOffline] = useState(false);
  const [view, setView] = useState<T>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const retry = useRef(new Map<string, string>());
  const refresh = useCallback(async () => {
    try {
      const data = await receptionPost<T>({ action: "read" });
      setView(data);
      setError("");
    } catch (failure) {
      setView(undefined);
      setError((failure as Error).message);
    }
  }, []);
  useEffect(() => {
    const sync = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) void refresh();
      else setView(undefined);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [refresh]);

  async function run<R>(action: string, values: object) {
    if (lock.current || !navigator.onLine) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const command = { action, ...values };
    const payload = JSON.stringify(command);
    const request = retry.current.get(payload) ?? crypto.randomUUID();
    retry.current.set(payload, request);
    try {
      const data = await receptionPost<R>({ ...command, request });
      retry.current.delete(payload);
      return data;
    } catch (failure) {
      const message = (failure as Error).message;
      if (message === "401" || message === "403") retry.current.delete(payload);
      setError(message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { view, offline, error, busy, refresh, run };
}
