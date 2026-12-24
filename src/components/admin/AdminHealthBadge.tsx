"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";

type HealthState =
  | { status: "loading" }
  | { status: "ok"; latencyMs: number; checkedAt: number }
  | { status: "down"; checkedAt: number };

const POLL_MS = 60_000;

/**
 * Admin TopHeader üçün sistem sağlamlıq indikatoru.
 * /api/health-i hər 60 saniyədə bir yoxlayır — DB bağlantısı
 * zəifləndikdə (məs. Neon timeout) paneldə dərhal görünür.
 */
export function AdminHealthBadge() {
  const [state, setState] = useState<HealthState>({ status: "loading" });
  const [open, setOpen] = useState(false);

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as
        | { status?: string; db?: string; latencyMs?: number }
        | null;
      if (res.ok && body?.status === "ok" && body?.db === "up") {
        setState({
          status: "ok",
          latencyMs: body.latencyMs ?? 0,
          checkedAt: Date.now(),
        });
      } else {
        setState({ status: "down", checkedAt: Date.now() });
      }
    } catch {
      setState({ status: "down", checkedAt: Date.now() });
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(check, 0);
    const id = setInterval(check, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  const dot =
    state.status === "ok"
      ? "bg-emerald-500"
      : state.status === "down"
        ? "bg-rose-500 animate-pulse"
        : "bg-slate-300 animate-pulse";

  const label =
    state.status === "ok"
      ? `Sistem sağlam · DB ${state.latencyMs}ms`
      : state.status === "down"
        ? "Sistem sağlam deyil — DB bağlantısı problemi"
        : "Sistem yoxlanılır…";

  return (
    <div className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={label}
        aria-expanded={open}
        className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
      >
        <span className="relative flex h-2 w-2">
          {state.status === "ok" && (
            <span className={`absolute inline-flex h-full w-full rounded-full ${dot} opacity-60 animate-ping`} />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${dot}`} />
        </span>
        <Activity className="w-3.5 h-3.5" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Bağla"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
              <p className="text-xs font-bold text-slate-800">
                {state.status === "ok"
                  ? "Sistem işləkdir"
                  : state.status === "down"
                    ? "Problem aşkarlandı"
                    : "Yoxlanılır…"}
              </p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{label}</p>
            {state.status !== "loading" && (
              <p className="mt-1 text-[10px] text-slate-400">
                Son yoxlama: {new Date(state.checkedAt).toLocaleTimeString("az-AZ")}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setState({ status: "loading" });
                void check();
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
            >
              <RefreshCw className="h-3 w-3" /> Yenidən yoxla
            </button>
          </div>
        </>
      )}
    </div>
  );
}
