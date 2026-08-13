"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { defaultBudgets, withDefaultHotels, type BudgetRow } from "./budgets";
import { forecastCampaign } from "./forecast";

type Channel = "Google Ads" | "Meta Ads" | "Yandex Ads" | "Expedia";
type SpendRow = { channel: Channel; hotel: string; campaign: string; spend: number; currency: "TRY" | "USD"; clicks?: number; impressions?: number; source: string; reportDay?: number; startDay?: number; observedDay?: number; dailyBudget?: number };
type ParsedWorkbook = { rows: SpendRow[]; budgets?: BudgetRow[]; warning?: string; reportDay?: number };
const fmtTRY = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const fmtUSD = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

const currentDate = new Date();
const storageMonth = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
const periodLabel = currentDate.toLocaleString("tr-TR", { month: "long", year: "numeric" });

function hotelFromCampaign(value: unknown) {
  const n = String(value ?? "").toLocaleLowerCase("tr-TR");
  if (n.includes("kp belek")) return "KP Belek";
  if (n.includes("kaya belek")) return "Kaya Belek";
  if (n.includes("kaya side")) return "Kaya Side";
  if (n.includes("kaya izmir") || n.includes("kaya i̇zmir")) return "Kaya İzmir";
  if (n.includes("artemis")) return "Kaya Artemis";
  if (n.includes("girne")) return "KP Girne";
  if (n.includes("istanbul") || n.includes("i̇stanbul")) return "Kaya İstanbul";
  if (n.includes("palazzo mansions")) return "Palazzo Mansions";
  if (n.includes("golf")) return "Golf Club";
  if (n.includes("gnh") || n.includes("london")) return "Kaya GNH";
  return "Diğer";
}

const number = (v: unknown) => {
  if (typeof v === "number") return v;
  const raw = String(v ?? "").replace(/[^0-9,.-]/g, "");
  const comma = raw.lastIndexOf(",");
  const dot = raw.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? "," : ".";
    const normalized = raw.replace(decimal === "," ? /\./g : /,/g, "").replace(decimal, ".");
    return Number(normalized) || 0;
  }
  if (comma >= 0) return Number(raw.length - comma - 1 === 3 ? raw.replaceAll(",", "") : raw.replace(",", ".")) || 0;
  if (dot >= 0) return Number(raw.length - dot - 1 === 3 ? raw.replaceAll(".", "") : raw) || 0;
  return Number(raw) || 0;
};

function validReportDay(year: number, month: number, day: number) {
  return year === currentDate.getFullYear() && month === currentDate.getMonth() + 1 && day >= 1 && day <= 31 ? day : undefined;
}

function reportDayFrom(value: unknown, order: "ymd" | "dmy" | "mdy") {
  if (value instanceof Date) return validReportDay(value.getFullYear(), value.getMonth() + 1, value.getDate());
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    return parsed ? validReportDay(parsed.y, parsed.m, parsed.d) : undefined;
  }

  const text = String(value ?? "");
  const numericDates = [...text.matchAll(/(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})/g)].map(match => {
    const parts = match.slice(1).map(Number);
    const [year, month, day] = order === "ymd" ? parts : order === "dmy" ? [parts[2], parts[1], parts[0]] : [parts[2], parts[0], parts[1]];
    return validReportDay(year, month, day);
  }).filter((day): day is number => Boolean(day));

  const turkishMonths: Record<string, number> = { ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6, temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12 };
  const turkishDates = [...text.toLocaleLowerCase("tr-TR").matchAll(/(\d{1,2})\s+(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)\s+(\d{4})/g)].map(match => validReportDay(Number(match[3]), turkishMonths[match[2]], Number(match[1]))).filter((day): day is number => Boolean(day));
  return [...numericDates, ...turkishDates].sort((a, b) => b - a)[0];
}

function maxReportDay(values: unknown[], order: "ymd" | "dmy" | "mdy") {
  return values.map(value => reportDayFrom(value, order)).filter((day): day is number => Boolean(day)).sort((a, b) => b - a)[0];
}

function campaignStartDay(value: unknown) {
  return reportDayFrom(value, "ymd") ?? reportDayFrom(value, "dmy") ?? reportDayFrom(value, "mdy");
}

function parseWorkbook(fileName: string, wb: XLSX.WorkBook): ParsedWorkbook {
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null });
  const headerAt = (needle: string) => grid.findIndex(r => r.some(c => String(c ?? "").includes(needle)));
  const column = (headers: string[], aliases: string[]) => headers.findIndex(header => aliases.some(alias => header.trim().toLocaleLowerCase("tr-TR") === alias.toLocaleLowerCase("tr-TR")));

  const budgetIdx = grid.findIndex(r => r.some(c => String(c ?? "").trim() === "Otel") && r.some(c => String(c ?? "").includes("Bütçesi")));
  if (budgetIdx >= 0) {
    const h = grid[budgetIdx].map(String); const hi = h.indexOf("Otel");
    const bi = h.findIndex(x => x.includes("Bütçesi") && !x.includes("Temmuz"));
    const parsedBudgets = grid.slice(budgetIdx + 1).filter(r => r[hi] && !String(r[hi]).toLocaleLowerCase("tr-TR").includes("toplam")).map(r => ({ hotel: hotelFromCampaign(r[hi]), budget: number(r[bi]) })).filter(b => b.hotel !== "Diğer" && b.budget > 0);
    return { rows: [], budgets: parsedBudgets, warning: parsedBudgets.length ? "Aylık otel bütçeleri dosyadan güncellendi." : "Bütçe tablosu bulundu ancak geçerli satır okunamadı." };
  }

  const latest = (items: unknown[][], dateIndex: number, key: (v: unknown) => string) => {
    const keyed = items.map(r => ({ r, k: key(r[dateIndex]) })).filter(x => /^\d{4}-\d{2}$/.test(x.k));
    const max = keyed.map(x => x.k).sort().at(-1);
    return keyed.filter(x => x.k === max).map(x => x.r);
  };

  const metaIdx = headerAt("Harcanan Tutar (TRY)");
  if (metaIdx >= 0) {
    const h = grid[metaIdx].map(String); const ci = h.indexOf("Kampanya Adı"), si = h.indexOf("Harcanan Tutar (TRY)"), ii = h.indexOf("Gösterim"), cli = h.indexOf("Tıklamalar (Tümü)"), bi = column(h, ["Günlük Bütçe", "Kampanya Bütçesi", "Bütçe"]), sdi = column(h, ["Başlangıç Tarihi", "Başlangıç"]);
    const items = latest(grid.slice(metaIdx + 1), 0, v => String(v).slice(0, 7));
    const reportDay = maxReportDay(grid.slice(metaIdx + 1).map(r => r[0]), "ymd");
    const campaignItems = items.filter(r => String(r[ci] ?? "").trim() && String(r[ci]).trim().toLocaleLowerCase("tr-TR") !== "tümü");
    return { reportDay, rows: campaignItems.map(r => ({ channel: "Meta Ads", hotel: hotelFromCampaign(r[ci]), campaign: String(r[ci]), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "TRY", source: fileName, reportDay, observedDay: reportDayFrom(r[0], "ymd"), dailyBudget: bi >= 0 ? number(r[bi]) : undefined, startDay: sdi >= 0 ? campaignStartDay(r[sdi]) : undefined })) };
  }

  const yandexIdx = headerAt("Expenditure, ₺");
  if (yandexIdx >= 0) {
    const h = grid[yandexIdx].map(String); const ci = h.indexOf("Campaign name"), si = h.indexOf("Expenditure, ₺"), ii = h.indexOf("Impressions"), cli = h.indexOf("Clicks"), bi = column(h, ["Daily budget", "Budget per day"]), sdi = column(h, ["Start date"]);
    const items = latest(grid.slice(yandexIdx + 2), 0, v => { const [d,m,y] = String(v).split("."); return d && m && y ? `${y}-${m}` : ""; });
    const reportDay = maxReportDay(grid.slice(yandexIdx + 2).map(r => r[0]), "dmy");
    return { reportDay, rows: items.map(r => ({ channel: "Yandex Ads", hotel: hotelFromCampaign(r[ci]), campaign: String(r[ci] ?? "Adsız kampanya"), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "TRY", source: fileName, reportDay, dailyBudget: bi >= 0 ? number(r[bi]) : undefined, startDay: sdi >= 0 ? campaignStartDay(r[sdi]) : undefined })) };
  }

  const expediaIdx = headerAt("Gross Bookings total");
  if (expediaIdx >= 0) {
    const h = grid[expediaIdx].map(String); const ci = h.indexOf("Campaign"), si = h.indexOf("Spend"), ii = h.indexOf("Impressions"), cli = h.indexOf("Clicks");
    const items = latest(grid.slice(expediaIdx + 1), 0, v => { const [m,d,y] = String(v).split("/"); return m && d && y ? `${y}-${m}` : ""; });
    const reportDay = maxReportDay(grid.slice(expediaIdx + 1).map(r => r[0]), "mdy");
    return { reportDay, rows: items.map(r => ({ channel: "Expedia", hotel: hotelFromCampaign(r[ci]), campaign: String(r[ci] ?? "Adsız kampanya"), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "USD", source: fileName, reportDay })) };
  }

  const googleIdx = headerAt("Kampanya durumu");
  if (googleIdx >= 0) {
    const h = grid[googleIdx].map(String); const ci = h.indexOf("Kampanya"), si = h.indexOf("Maliyet"), ii = h.indexOf("Göstr."), cli = h.indexOf("Tıklamalar"), bi = column(h, ["Günlük bütçe", "Bütçe"]), sdi = column(h, ["Başlangıç tarihi", "Başlangıç"]);
    const period = String(grid[Math.max(0, googleIdx - 1)]?.[0] ?? "");
    const startsAtOne = /^1\s/.test(period) || /^01[./-]/.test(period);
    const reportDay = reportDayFrom(period, "dmy");
    const googleRows = startsAtOne ? grid.slice(googleIdx + 1).filter(r => String(r[0]) === "Etkin").map(r => ({ channel: "Google Ads" as Channel, hotel: hotelFromCampaign(r[ci]), campaign: String(r[ci] ?? "Adsız kampanya"), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "TRY" as const, source: fileName, reportDay, dailyBudget: bi >= 0 ? number(r[bi]) : undefined, startDay: sdi >= 0 ? campaignStartDay(r[sdi]) : undefined })) : [];
    return { reportDay, rows: googleRows, warning: startsAtOne ? undefined : "Google raporu ayın 1'inden başlamıyor; yanlış pacing yaratmaması için harcama toplamına eklenmedi." };
  }
  return { rows: [], warning: `${fileName}: Rapor formatı tanınmadı.` };
}

export default function Home() {
  const [rows, setRows] = useState<SpendRow[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>(defaultBudgets);
  const [expediaBudgets, setExpediaBudgets] = useState<BudgetRow[]>(defaultBudgets);
  const [day, setDay] = useState(8);
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [warnings, setWarnings] = useState<string[]>(["Henüz rapor yüklenmedi. Excel raporlarınızı yükleyerek özet oluşturun."]);
  const [files, setFiles] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [showAllExpediaHotels, setShowAllExpediaHotels] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = window.localStorage.getItem("kaya-media-dashboard-v1");
        if (saved) {
          const state = JSON.parse(saved);
          const sameMonth = !state.period || state.period === storageMonth;
          if (Array.isArray(state.rows) && sameMonth) setRows(state.rows.filter((r: SpendRow) => !String(r.source).includes("örnek")));
          if (sameMonth) {
            setBudgets(withDefaultHotels(Array.isArray(state.budgets) ? state.budgets : undefined));
            setExpediaBudgets(withDefaultHotels(Array.isArray(state.expediaBudgets) ? state.expediaBudgets : undefined));
          }
          if (Array.isArray(state.files) && sameMonth) setFiles(state.files);
          if (Array.isArray(state.warnings) && sameMonth) setWarnings(state.warnings);
          if (Number(state.day)) setDay(Number(state.day));
          if (Number(state.daysInMonth)) setDaysInMonth(Number(state.daysInMonth));
          if (!sameMonth) setWarnings(["Yeni aya geçildi; önceki ayın bütçeleri temizlendi. Raporları yeniden yükleyin veya bu ay için bütçe girin."]);
        }
      } catch {
        setWarnings(["Cihazdaki önceki özet okunamadı. Raporları yeniden yükleyin."]);
      }
      setHydrated(true);
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem("kaya-media-dashboard-v1", JSON.stringify({ period: storageMonth, rows, budgets, expediaBudgets, files, warnings, day, daysInMonth }));
  }, [hydrated, rows, budgets, expediaBudgets, files, warnings, day, daysInMonth]);

  async function onFiles(selected: FileList | null) {
    if (!selected?.length) return;
    const fresh: SpendRow[] = []; const notes: string[] = []; const names: string[] = []; const reportDays: number[] = [];
    for (const file of Array.from(selected)) {
      names.push(file.name);
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const parsed = parseWorkbook(file.name, wb); fresh.push(...parsed.rows); if (parsed.reportDay) reportDays.push(parsed.reportDay); if (parsed.budgets?.length) setBudgets(withDefaultHotels(parsed.budgets)); if (parsed.warning) notes.push(parsed.warning);
        if (parsed.rows.length && parsed.rows.some(row => !(row.startDay || row.observedDay) || !row.dailyBudget)) notes.push(`${file.name}: Bazı kampanyalarda başlangıç tarihi veya günlük bütçe yok; bu satırlarda güvenli fallback tahmini kullanıldı.`);
      } catch { notes.push(`${file.name}: Dosya okunamadı.`); }
    }
    if (fresh.length) setRows(prev => {
      const incoming = new Set(fresh.map(r => r.channel));
      return [...prev.filter(r => !incoming.has(r.channel) && !r.source.includes("örnek")), ...fresh];
    });
    if (reportDays.length) setDay(Math.max(...reportDays));
    setFiles(prev => [...new Set([...prev, ...names])]);
    setWarnings(notes.length ? notes : ["Raporlar başarıyla tanındı ve özetlendi."]);
  }

  function clearSpendReports() {
    const confirmed = window.confirm("Yüklenen harcama raporları silinsin mi? Otel bütçeleri korunacaktır.");
    if (!confirmed) return;

    setRows([]);
    setFiles([]);
    setWarnings(["Harcama raporları silindi. Otel bütçeleri korunuyor; yeni raporları yükleyebilirsiniz."]);
    if (inputRef.current) inputRef.current.value = "";
  }

  const model = useMemo(() => {
    const campaignRows = [...rows.reduce((grouped, row) => {
      const key = `${row.channel}\u0000${row.hotel}\u0000${row.currency}\u0000${row.campaign}`;
      const current = grouped.get(key);
      grouped.set(key, {
        ...row,
        spend: (current?.spend ?? 0) + row.spend,
        reportDay: Math.max(current?.reportDay ?? 0, row.reportDay ?? day),
        startDay: current?.startDay && row.startDay ? Math.min(current.startDay, row.startDay) : current?.startDay ?? row.startDay,
        observedDay: current?.observedDay && row.observedDay ? Math.min(current.observedDay, row.observedDay) : current?.observedDay ?? row.observedDay,
        dailyBudget: Math.max(current?.dailyBudget ?? 0, row.dailyBudget ?? 0) || undefined,
      });
      return grouped;
    }, new Map<string, SpendRow>()).values()].map(row => ({ ...row, effectiveStartDay: row.startDay ?? row.observedDay }));
    const tryRows = campaignRows.filter(r => r.currency === "TRY");
    const spend = tryRows.reduce((s, r) => s + r.spend, 0);
    const budget = budgets.reduce((s, r) => s + r.budget, 0);
    const projected = tryRows.reduce((sum, row) => sum + forecastCampaign({ spend: row.spend, reportDay: row.reportDay ?? day, daysInMonth, startDay: row.effectiveStartDay, dailyBudget: row.dailyBudget }).projected, 0);
    const remainingDays = Math.max(0, daysInMonth - day);
    const safeDaily = remainingDays ? Math.max(0, budget - spend) / remainingDays : 0;
    const channels = (["Google Ads", "Meta Ads", "Yandex Ads"] as Channel[]).map(channel => ({ channel, spend: tryRows.filter(r => r.channel === channel).reduce((s, r) => s + r.spend, 0) }));
    const hotels = budgets.map(b => {
      const hotelSpend = tryRows.filter(r => r.hotel === b.hotel).reduce((s, r) => s + r.spend, 0);
      const hotelProjection = tryRows.filter(r => r.hotel === b.hotel).reduce((sum, row) => sum + forecastCampaign({ spend: row.spend, reportDay: row.reportDay ?? day, daysInMonth, startDay: row.effectiveStartDay, dailyBudget: row.dailyBudget }).projected, 0);
      const hotelSafeDaily = remainingDays ? Math.max(0, b.budget - hotelSpend) / remainingDays : 0;
      return { ...b, spend: hotelSpend, projected: hotelProjection, variance: b.budget - hotelProjection, safeDaily: hotelSafeDaily, pace: b.budget ? hotelProjection / b.budget : 0 };
    }).sort((a, b) => b.pace - a.pace);
    const usdRows = campaignRows.filter(r => r.currency === "USD");
    const usd = usdRows.reduce((s, r) => s + r.spend, 0);
    const expediaHotels = expediaBudgets.map(b => {
      const hotelSpend = usdRows.filter(r => r.hotel === b.hotel).reduce((s, r) => s + r.spend, 0);
      const hotelProjection = usdRows.filter(r => r.hotel === b.hotel).reduce((sum, row) => sum + forecastCampaign({ spend: row.spend, reportDay: row.reportDay ?? day, daysInMonth, startDay: row.effectiveStartDay, dailyBudget: row.dailyBudget }).projected, 0);
      return { ...b, spend: hotelSpend, projected: hotelProjection, remaining: b.budget - hotelSpend, safeDaily: remainingDays ? Math.max(0, (b.budget - hotelSpend) / remainingDays) : 0, pace: b.budget ? hotelProjection / b.budget : 0 };
    });
    const expediaBudget = expediaBudgets.reduce((s, b) => s + b.budget, 0);
    const expediaProjected = usdRows.reduce((sum, row) => sum + forecastCampaign({ spend: row.spend, reportDay: row.reportDay ?? day, daysInMonth, startDay: row.effectiveStartDay, dailyBudget: row.dailyBudget }).projected, 0);
    return { spend, budget, projected, remaining: budget - spend, variance: budget - projected, safeDaily, remainingDays, channels, hotels, usd, expediaHotels, expediaBudget, expediaProjected };
  }, [rows, budgets, expediaBudgets, day, daysInMonth]);

  const riskCount = model.hotels.filter(h => h.pace > 1).length;
  const maxChannel = Math.max(...model.channels.map(c => c.spend), 1);
  const visibleExpediaHotels = showAllExpediaHotels ? model.expediaHotels : model.expediaHotels.filter(h => h.budget > 0);
  const hiddenExpediaHotelCount = model.expediaHotels.filter(h => h.budget <= 0).length;

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="mark">K</span><div><strong>Kaya Hotels</strong><small>Media Budget Control</small></div></div>
        <div className="topActions"><a className="pageLink" href="/kampanyalar">Kampanyalar</a><div className="period"><span className="liveDot" /> {periodLabel} · Gün {day}/{daysInMonth}</div></div>
      </header>

      <section className="hero">
        <div><p className="eyebrow">AYLIK BÜTÇE KONTROLÜ</p><h1>Harcamayı izle.<br/><em>Aşımı erkenden gör.</em></h1><p className="sub">Raporları yükleyin; kanal ve otel bazında ay sonu tahmini otomatik güncellensin.</p></div>
        <button className="upload" onClick={() => inputRef.current?.click()}><span>＋</span><div><strong>Raporları yükle</strong><small>Google, Meta, Yandex, Expedia · .xlsx</small></div></button>
        <input ref={inputRef} type="file" multiple accept=".xlsx,.xls" hidden onChange={e => onFiles(e.target.files)} />
      </section>

      <section className="controlRow">
        <label>Gerçekleşen gün <input type="number" min="1" max={daysInMonth} value={day} onChange={e => setDay(Math.max(1, Number(e.target.value)))} /></label>
        <label>Ayın gün sayısı <select value={daysInMonth} onChange={e => setDaysInMonth(Number(e.target.value))}><option>28</option><option>29</option><option>30</option><option>31</option></select></label>
        <div className="fileControls">
          <span className="fileCount">{files.length ? `${files.length} dosya yüklendi` : "Henüz rapor yüklenmedi"}</span>
          {files.length > 0 && <button className="clearReports" type="button" onClick={clearSpendReports}>Harcama raporlarını sil</button>}
        </div>
      </section>

      <section className="kpis">
        <article><span>Toplam bütçe</span><strong>{fmtTRY.format(model.budget)}</strong><small>Aylık plan</small></article>
        <article><span>Gerçekleşen harcama</span><strong>{fmtTRY.format(model.spend)}</strong><small>Bütçenin %{model.budget ? Math.round(model.spend / model.budget * 100) : 0}’i</small></article>
        <article><span>Ay sonu tahmini</span><strong>{fmtTRY.format(model.projected)}</strong><small className={model.variance < 0 ? "bad" : "good"}>{model.variance < 0 ? `${fmtTRY.format(-model.variance)} aşım riski` : `${fmtTRY.format(model.variance)} güvenli alan`}</small></article>
        <article className={riskCount ? "riskCard" : "safeCard"}><span>Risk durumu</span><strong>{riskCount ? `${riskCount} otel riskte` : "Bütçe güvende"}</strong><small>{riskCount ? "Müdahale öneriliyor" : "Mevcut hız korunabilir"}</small></article>
      </section>

      <section className="grid2">
        <article className="panel pacePanel">
          <div className="panelHead"><div><span className="tag">PACING</span><h2>Ay sonu bütçe görünümü</h2></div><b className={model.projected > model.budget ? "badge red" : "badge green"}>{model.projected > model.budget ? "AŞIM RİSKİ" : "PLAN İÇİNDE"}</b></div>
          <div className="paceVisual">
            <div className="track"><span style={{ width: `${model.budget ? Math.min(100, model.spend / model.budget * 100) : 0}%` }} /></div>
            <div className="track projected"><span style={{ width: `${model.budget ? Math.min(100, model.projected / model.budget * 100) : 0}%` }} /></div>
            <div className="trackLabels"><span>Bugün {fmtTRY.format(model.spend)}</span><span>Tahmin {fmtTRY.format(model.projected)}</span><span>Plan {fmtTRY.format(model.budget)}</span></div>
          </div>
          <div className="instruction"><span>→</span><p><strong>Hedefte kalmak için günlük bütçe: {fmtTRY.format(model.safeDaily)}</strong>{model.remainingDays ? ` Kalan ${model.remainingDays} gün boyunca toplam günlük harcamayı bu seviyede tutun; otel bazındaki limitleri aşağıdan izleyin.` : " Ay tamamlandı; yeni ay bütçesini planlayın."}</p></div>
        </article>

        <article className="panel">
          <div className="panelHead"><div><span className="tag">KANALLAR</span><h2>Harcama dağılımı</h2></div><small>TRY</small></div>
          <div className="channelBars">{model.channels.map((c, i) => <div className="channel" key={c.channel}><div><span><i className={`dot c${i}`} />{c.channel}</span><b>{fmtTRY.format(c.spend)}</b></div><div className="miniTrack"><span className={`c${i}`} style={{ width: `${c.spend / maxChannel * 100}%` }} /></div></div>)}</div>
          <div className="expedia"><span>Expedia ayrı para birimi</span><strong>{fmtUSD.format(model.usd)}</strong></div>
        </article>
      </section>

      <section className="panel expediaPanel">
        <div className="panelHead"><div><span className="tag">EXPEDIA · USD</span><h2>Ayrı bütçe kontrolü</h2><p>Expedia bütçesi genel medya bütçesine dahil edilmez.</p></div><b className={model.expediaProjected > model.expediaBudget ? "badge red" : "badge green"}>{model.expediaProjected > model.expediaBudget ? "AŞIM RİSKİ" : "PLAN İÇİNDE"}</b></div>
        <div className="expediaSummary">
          <div><span>Toplam bütçe</span><strong>{fmtUSD.format(model.expediaBudget)}</strong></div>
          <div><span>Gerçekleşen</span><strong>{fmtUSD.format(model.usd)}</strong></div>
          <div><span>Ay sonu tahmini</span><strong>{fmtUSD.format(model.expediaProjected)}</strong></div>
          <div><span>Tahmini fark</span><strong className={model.expediaBudget - model.expediaProjected < 0 ? "badText" : "goodText"}>{fmtUSD.format(model.expediaBudget - model.expediaProjected)}</strong></div>
        </div>
        <div className="expediaHotels">{visibleExpediaHotels.map((h, i) => {
          const risk = h.pace > 1;
          return <article key={h.hotel}>
            <div className="expediaHotelHead"><div><small>EXPEDIA HOTEL {String(i + 1).padStart(2, "0")}</small><h3>{h.hotel}</h3></div><b className={`status ${risk ? "risk" : h.pace > .86 ? "watch" : "safe"}`}>{risk ? "AŞIM RİSKİ" : h.pace > .86 ? "İZLE" : "GÜVENLİ"}</b></div>
            <div className="expediaNumbers"><p><span>Bütçe</span><strong>{fmtUSD.format(h.budget)}</strong></p><p><span>Harcama</span><strong>{fmtUSD.format(h.spend)}</strong></p><p><span>Tahmin</span><strong>{fmtUSD.format(h.projected)}</strong></p></div>
            <div className="expediaPace"><span className={risk ? "risk" : "safe"} style={{ width: `${Math.min(100, h.pace * 100)}%` }} /></div>
            <div className="expediaAction"><span>{risk ? "↓" : "→"}</span><p><strong>{risk ? "Günlük harcamayı düşür" : "Mevcut hız bütçe içinde"}</strong>Kalan günler için güvenli günlük limit: <b>{fmtUSD.format(h.safeDaily)}</b></p></div>
            <label className="expediaBudgetInput"><span>Aylık bütçe</span><input aria-label={`${h.hotel} Expedia bütçesi`} type="number" value={h.budget} onChange={e => setExpediaBudgets(old => old.map(x => x.hotel === h.hotel ? { ...x, budget: Number(e.target.value) } : x))} /></label>
          </article>;
        })}</div>
        {hiddenExpediaHotelCount > 0 && <button className="expediaMore" type="button" aria-expanded={showAllExpediaHotels} onClick={() => setShowAllExpediaHotels(value => !value)}>{showAllExpediaHotels ? "Daha az göster" : `Daha fazla görüntüle (${hiddenExpediaHotelCount})`}</button>}
      </section>

      <section className="panel hotelPanel">
        <div className="panelHead"><div><span className="tag">OTEL BAZINDA</span><h2>Bütçe sağlığı ve aksiyonlar</h2></div><span className="legend"><i className="lg"/> Güvenli <i className="ly"/> İzle <i className="lr"/> Risk</span></div>
        <div className="tableWrap"><table><thead><tr><th>Otel</th><th>Bütçe</th><th>Harcama</th><th>Ay sonu tahmini</th><th>Önerilen günlük bütçe</th><th>Pacing</th><th>Durum</th></tr></thead><tbody>{model.hotels.map(h => {
          const state = h.pace > 1 ? "risk" : h.pace > .86 ? "watch" : "safe";
          return <tr key={h.hotel}><td><strong>{h.hotel}</strong></td><td>{fmtTRY.format(h.budget)}</td><td>{fmtTRY.format(h.spend)}</td><td>{fmtTRY.format(h.projected)}</td><td><strong className={`dailyBudget ${state}`}>{fmtTRY.format(h.safeDaily)}</strong><small className="dailyNote"> / gün · {model.remainingDays} gün</small></td><td><div className="rowPace"><span className={state} style={{ width: `${Math.min(100, h.pace * 100)}%` }} /></div><small>%{Math.round(h.pace * 100)}</small></td><td><b className={`status ${state}`}>{state === "risk" ? "BÜTÇE AZALT" : state === "watch" ? "İZLE" : "GÜVENLİ"}</b></td></tr>;
        })}</tbody></table></div>
      </section>

      <section className="bottomGrid">
        <article className="panel warnings"><span className="tag">VERİ KALİTESİ</span><h2>Kontrol notları</h2>{warnings.map((w, i) => <p key={i}><span>{w.includes("başarı") ? "✓" : "!"}</span>{w}</p>)}</article>
        <article className="panel budgetEditor"><span className="tag">BÜTÇE GİRİŞİ</span><h2>Aylık otel bütçeleri</h2><div>{budgets.map((b, i) => <label key={b.hotel}><span>{b.hotel}</span><input aria-label={`${b.hotel} bütçesi`} type="number" value={b.budget} onChange={e => setBudgets(old => old.map((x, n) => n === i ? { ...x, budget: Number(e.target.value) } : x))} /></label>)}</div></article>
      </section>

      <footer><span>Veriler yalnızca bu tarayıcı oturumunda işlenir.</span><span>{fmtNum.format(rows.length)} veri satırı · Son hesaplama şimdi</span></footer>
    </main>
  );
}
