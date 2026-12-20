import { BarChart3, Info, Wallet, ShoppingCart, Percent, Target, TrendingUp, DollarSign, Users, Hash, ArrowUpRight, Sparkles, Scale, Zap } from "lucide-react";
import { useState, useMemo, useEffect, useRef } from "react";
import ScenarioStat from "../molecules/ScenarioStat";
import { Input } from "../../atoms/input";
import { ScenarioResult } from "@/types/finance";

// ═══════════════════════════════════════════════════════════════
// 💰 Count-up animasiyalı rəqəm
// ═══════════════════════════════════════════════════════════════
function AnimatedNumber({ value, format, className = "" }: { value: number; format?: (n: number) => string; className?: string }) {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to) return;
    const start = performance.now();
    const dur = 550;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (to - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{format ? format(display) : display.toFixed(0)}</span>;
}

// ═══════════════════════════════════════════════════════════════
// 📊 Müqayisə zolağı — iki dəyər arasındakı fərq
// ═══════════════════════════════════════════════════════════════
function DeltaPill({ value, suffix = "₼", invert = false }: { value: number; suffix?: string; invert?: boolean }) {
  if (!Number.isFinite(value) || Math.abs(value) < 0.005) return null;
  const positive = invert ? value < 0 : value > 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${positive ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>
      <ArrowUpRight className={`w-3 h-3 ${positive ? "" : "rotate-90"}`} />
      {value > 0 ? "+" : ""}{value.toFixed(2)}{suffix}
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════
// Əsas Simulyator Komponenti
// ═══════════════════════════════════════════════════════════════
export default function ScenarioSimulator(props: {
  formatCurrency: (n: number) => string;
}) {
  const { formatCurrency } = props;

  // ── İlkin daxiletmələr ──
  const [avgOrderValue, setAvgOrderValue] = useState(7.5);
  const [targetMonthlyOrders, setTargetMonthlyOrders] = useState(1800);
  const [averageMargin, setAverageMargin] = useState(30);

  // ── Ssenari 1: Mənfəət hədəfi ──
  const [targetProfit, setTargetProfit] = useState(5000);
  const profitDrivenResult: ScenarioResult = useMemo(() => {
    if (avgOrderValue <= 0 || averageMargin <= 0) {
      return { requiredOrders: 0, requiredDailyOrders: 0, requiredRevenue: 0, requiredDailyRevenue: 0 };
    }
    const requiredRevenue = targetProfit / (averageMargin / 100);
    const requiredOrders = requiredRevenue / avgOrderValue;
    return {
      requiredOrders: Math.ceil(requiredOrders),
      requiredDailyOrders: Math.ceil(requiredOrders / 30),
      requiredRevenue,
      requiredDailyRevenue: requiredRevenue / 30,
      estimatedProfit: targetProfit,
    };
  }, [targetProfit, averageMargin, avgOrderValue]);

  // ── Ssenari 2: OSD artımı ──
  const [osdIncreasePct, setOsdIncreasePct] = useState(15);
  const osdIncreaseResult: ScenarioResult = useMemo(() => {
    if (avgOrderValue <= 0 || targetMonthlyOrders <= 0) {
      return { requiredOrders: 0, requiredDailyOrders: 0, requiredRevenue: 0, requiredDailyRevenue: 0, estimatedProfit: 0, profitIncrease: 0, revenueIncrease: 0 };
    }
    const initialRevenue = targetMonthlyOrders * avgOrderValue;
    const initialProfit = initialRevenue * (averageMargin / 100);
    const newAvgOrderValue = avgOrderValue * (1 + osdIncreasePct / 100);
    const newRequiredRevenue = targetMonthlyOrders * newAvgOrderValue;
    const newEstimatedProfit = newRequiredRevenue * (averageMargin / 100);
    return {
      requiredOrders: targetMonthlyOrders,
      requiredDailyOrders: targetMonthlyOrders / 30,
      requiredRevenue: newRequiredRevenue,
      requiredDailyRevenue: newRequiredRevenue / 30,
      estimatedProfit: newEstimatedProfit,
      profitIncrease: newEstimatedProfit - initialProfit,
      revenueIncrease: newRequiredRevenue - initialRevenue,
    };
  }, [avgOrderValue, targetMonthlyOrders, averageMargin, osdIncreasePct]);

  // ── Ssenari 3: Sifariş sayı artımı (AYRI parametr — əvvəlki versiyada eyni input-u təkrarlayırdı!) ──
  const [ordersIncreasePct, setOrdersIncreasePct] = useState(20);
  const orderIncreaseResult: ScenarioResult = useMemo(() => {
    if (avgOrderValue <= 0) {
      return { requiredOrders: 0, requiredDailyOrders: 0, requiredRevenue: 0, requiredDailyRevenue: 0, estimatedProfit: 0, profitIncrease: 0, revenueIncrease: 0 };
    }
    const baseOrders = targetMonthlyOrders;
    const newOrders = Math.round(baseOrders * (1 + ordersIncreasePct / 100));
    const baseRevenue = baseOrders * avgOrderValue;
    const baseProfit = baseRevenue * (averageMargin / 100);
    const newRevenue = newOrders * avgOrderValue;
    const newProfit = newRevenue * (averageMargin / 100);
    return {
      requiredOrders: newOrders,
      requiredDailyOrders: newOrders / 30,
      requiredRevenue: newRevenue,
      requiredDailyRevenue: newRevenue / 30,
      estimatedProfit: newProfit,
      profitIncrease: newProfit - baseProfit,
      revenueIncrease: newRevenue - baseRevenue,
    };
  }, [avgOrderValue, targetMonthlyOrders, averageMargin, ordersIncreasePct]);

  // ── Strateji müqayisə: hansı lever daha çox mənfəət verir ──
  const comparison = useMemo(() => {
    const osdProfit = osdIncreaseResult.profitIncrease ?? 0;
    const ordProfit = orderIncreaseResult.profitIncrease ?? 0;
    if (osdProfit === ordProfit) return { winner: 'bərabər', osd: osdProfit, orders: ordProfit };
    return osdProfit > ordProfit
      ? { winner: 'osd', osd: osdProfit, orders: ordProfit }
      : { winner: 'orders', osd: osdProfit, orders: ordProfit };
  }, [osdIncreaseResult, orderIncreaseResult]);

  const baseMonthlyRevenue = targetMonthlyOrders * avgOrderValue;
  const baseMonthlyProfit = baseMonthlyRevenue * (averageMargin / 100);

  return (
    <div className="space-y-6 p-6 rounded-3xl bg-gradient-to-b from-slate-50 to-white border border-ui-line shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white shadow-md">
              <BarChart3 className="w-5 h-5" />
            </span>
            Premium Aylıq Ssenari Simulyatoru
          </h2>
          <p className="mt-1 text-xs text-slate-500">OSD, sifariş sayı və marja fərziyyələrini dəyişin — 3 ssenarinin təsirini canlı görün.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
          <Sparkles className="w-3.5 h-3.5" /> Baza: {formatCurrency(baseMonthlyProfit)} aylıq mənfəət
        </div>
      </div>

      {/* ── İlkin daxiletmələr ── */}
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/60 p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-black text-blue-900 uppercase tracking-wider flex items-center gap-2">
          <Info className="w-4 h-4" /> İlkin Daxiletmələr
        </h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <Input label="Orta Sifariş Dəyəri (OSD) (₼)" type="number" value={avgOrderValue.toFixed(2)} onChange={(e) => setAvgOrderValue(Number(e) || 0)} icon={<Wallet className="w-3 h-3 text-sky-600" />} />
          <Input label="Aylıq Sifariş Sayı Fərziyyəsi" type="number" value={targetMonthlyOrders} onChange={(e) => setTargetMonthlyOrders(Number(e) || 0)} icon={<ShoppingCart className="w-3 h-3 text-orange-600" />} />
          <Input label="Orta Mənfəət Marjası (%)" type="number" value={averageMargin} onChange={(e) => setAverageMargin(Number(e) || 0)} icon={<Percent className="w-3 h-3 text-purple-600" />} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Aylıq Dövriyyə", value: baseMonthlyRevenue, money: true },
            { label: "Aylıq Mənfəət", value: baseMonthlyProfit, money: true, accent: "text-emerald-600" },
            { label: "Günlük Sifariş", value: targetMonthlyOrders / 30, money: false, suffix: " sifariş" },
            { label: "Günlük Dövriyyə", value: baseMonthlyRevenue / 30, money: true },
          ].map(s => (
            <div key={s.label} className="rounded-xl bg-white/80 border border-blue-100 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{s.label}</p>
              <p className={`text-sm font-black mt-0.5 ${s.accent ?? "text-slate-800"}`}>
                {s.money ? <AnimatedNumber value={s.value} format={formatCurrency} /> : <AnimatedNumber value={s.value} format={(n) => n.toFixed(1)} />}{s.suffix ?? ""}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Ssenari 1: Mənfəət hədəfi ── */}
      <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-white p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-black text-sky-900 uppercase tracking-wider flex items-center gap-2">
          <Target className="w-4 h-4" /> 1. Xalis Mənfəət Hədəfi
        </h3>
        <p className="text-xs text-slate-600">OSD <b>{formatCurrency(avgOrderValue)}</b> və marja <b>{averageMargin}%</b> sabitdirsə, hədəf mənfəət üçün lazım olan dövriyyə:</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Hədəf aylıq xalis mənfəət (₼)" type="number" value={targetProfit} onChange={(e) => setTargetProfit(Number(e) || 0)} icon={<Wallet className="w-3 h-3 text-sky-600" />} />
          <Input label="İlkin OSD və Marja əsas alınır" type="text" readOnly value={`${formatCurrency(avgOrderValue)} OSD / ${averageMargin}% Marja`} className="text-slate-500 bg-slate-100 cursor-not-allowed" icon={<Info className="w-3 h-3 text-slate-600" />} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <ScenarioStat label="Tələb olunan Aylıq Dövriyyə" value={formatCurrency(profitDrivenResult.requiredRevenue)} color="text-red-600" />
          <ScenarioStat label="Aylıq Tələb olunan Sifariş" value={`${profitDrivenResult.requiredOrders} sifariş`} color="text-emerald-600" />
          <ScenarioStat label="Gündəlik Orta Dövriyyə" value={formatCurrency(profitDrivenResult.requiredDailyRevenue)} />
          <ScenarioStat label="Günlük Tələb olunan Sifariş" value={`${profitDrivenResult.requiredDailyOrders} sifariş`} />
        </div>
      </div>

      {/* ── Ssenari 2: OSD artımı ── */}
      <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50/80 to-white p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-black text-orange-900 uppercase tracking-wider flex items-center gap-2">
          <TrendingUp className="w-4 h-4" /> 2. OSD Artımının Təsiri
          <DeltaPill value={osdIncreaseResult.profitIncrease ?? 0} />
        </h3>
        <p className="text-xs text-slate-600">Sifariş sayı <b>{targetMonthlyOrders}</b> sabit qalarsa, OSD artımının təsiri:</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="OSD neçə % artırılsın?" type="number" value={osdIncreasePct} onChange={(e) => setOsdIncreasePct(Number(e) || 0)} icon={<Percent className="w-3 h-3 text-orange-600" />} />
          <Input label="Yeni Orta Sifariş Dəyəri (OSD)" type="text" readOnly value={formatCurrency(osdIncreaseResult.requiredRevenue / Math.max(1, targetMonthlyOrders))} className="text-slate-500 bg-slate-100 cursor-not-allowed" icon={<DollarSign className="w-3 h-3 text-slate-600" />} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <ScenarioStat label="Yeni Aylıq Dövriyyə" value={formatCurrency(osdIncreaseResult.requiredRevenue)} />
          <ScenarioStat label="Yeni Aylıq Mənfəət" value={formatCurrency(osdIncreaseResult.estimatedProfit ?? 0)} color="text-emerald-600" />
          <ScenarioStat label="Dövriyyə artımı" value={formatCurrency(osdIncreaseResult.revenueIncrease ?? 0)} color="text-sky-600" />
          <ScenarioStat label="Mənfəət artımı" value={formatCurrency(osdIncreaseResult.profitIncrease ?? 0)} color="text-emerald-700" />
        </div>
      </div>

      {/* ── Ssenari 3: Sifariş sayı artımı (düzəldilmiş) ── */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-black text-emerald-900 uppercase tracking-wider flex items-center gap-2">
          <Users className="w-4 h-4" /> 3. Sifariş Sayı Artımının Təsiri
          <DeltaPill value={orderIncreaseResult.profitIncrease ?? 0} />
        </h3>
        <p className="text-xs text-slate-600">OSD <b>{formatCurrency(avgOrderValue)}</b> və marja <b>{averageMargin}%</b> sabitdirsə, müştəri axını artımının təsiri:</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Sifariş sayı neçə % artsın?" type="number" value={ordersIncreasePct} onChange={(e) => setOrdersIncreasePct(Number(e) || 0)} icon={<Hash className="w-3 h-3 text-emerald-600" />} />
          <Input label="Yeni aylıq sifariş sayı" type="text" readOnly value={`${orderIncreaseResult.requiredOrders} sifariş`} className="text-slate-500 bg-slate-100 cursor-not-allowed" icon={<Users className="w-3 h-3 text-slate-600" />} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <ScenarioStat label="Proqnozlaşdırılan Aylıq Dövriyyə" value={formatCurrency(orderIncreaseResult.requiredRevenue)} color="text-red-600" />
          <ScenarioStat label="Proqnozlaşdırılan Aylıq Mənfəət" value={formatCurrency(orderIncreaseResult.estimatedProfit ?? 0)} color="text-sky-600" />
          <ScenarioStat label="Dövriyyə artımı" value={formatCurrency(orderIncreaseResult.revenueIncrease ?? 0)} color="text-sky-600" />
          <ScenarioStat label="Mənfəət artımı" value={formatCurrency(orderIncreaseResult.profitIncrease ?? 0)} color="text-emerald-700" />
        </div>
      </div>

      {/* ── Strategiya müqayisəsi ── */}
      <div className="rounded-2xl border border-ui-line bg-slate-900 p-5 text-white shadow-lg">
        <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2 text-emerald-300">
          <Scale className="w-4 h-4" /> Hansı qaldıracaq daha çox mənfəət verir?
        </h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className={`rounded-xl border p-4 transition ${comparison.winner === 'osd' ? 'border-amber-400/60 bg-amber-400/10' : 'border-white/10 bg-white/5'}`}>
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300"><Zap className="w-3.5 h-3.5" /> OSD +{osdIncreasePct}%</p>
            <p className="mt-1 text-2xl font-black"><AnimatedNumber value={comparison.osd} format={formatCurrency} /></p>
            <p className="text-[10px] text-slate-400">aylıq əlavə mənfəət</p>
          </div>
          <div className={`rounded-xl border p-4 transition ${comparison.winner === 'orders' ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-white/5'}`}>
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300"><Users className="w-3.5 h-3.5" /> Sifariş +{ordersIncreasePct}%</p>
            <p className="mt-1 text-2xl font-black"><AnimatedNumber value={comparison.orders} format={formatCurrency} /></p>
            <p className="text-[10px] text-slate-400">aylıq əlavə mənfəət</p>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-300">
          {comparison.winner === 'bərabər'
            ? 'Hər iki strategiya eyni təsiri verir.'
            : comparison.winner === 'osd'
              ? 'OSD artırmaq daha sərfələlidir — yeni müştəri cəlb xərci yoxdur.'
              : 'Sifariş artımı daha çox mənfəət gətirir — amma yeni müştəri acquisition xərci tələb edir.'}
        </p>
      </div>

      <div className="text-[11px] text-slate-600 pt-3 border-t border-slate-200">
        <p className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
          <Info className="w-3 h-3 text-blue-500" /> Strateji Xülasə
        </p>
        <p>
          Simulyasiya göstərir ki, <b>Ortalama Sifariş Dəyərini (OSD)</b> artırmaq (Ssenari 2) <b>yeni müştəri cəlb etməkdən</b> (Ssenari 3) daha sürətli və xərcsiz mənfəət artımına səbəb ola bilər. OSD-ni artırmaq üçün <b>bundle kampaniyalar</b> və ya <b>minimum sifariş dəyəri ilə pulsuz çatdırılma</b> təklif edin.
        </p>
      </div>
    </div>
  );
}
