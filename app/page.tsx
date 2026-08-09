"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";

type Channel = "Google Ads" | "Meta Ads" | "Yandex Ads" | "Expedia";
type SpendRow = { channel: Channel; hotel: string; spend: number; currency: "TRY" | "USD"; clicks?: number; impressions?: number; dailyBudget?: number; source: string };
type BudgetRow = { hotel: string; budget: number };

const INITIAL_BUDGETS: BudgetRow[] = [
  ["KP Belek", 0], ["Kaya Belek", 9600000], ["Kaya Side", 3300000],
  ["Kaya İzmir", 2500000], ["Kaya Artemis", 1800000], ["KP Girne", 0],
  ["Kaya İstanbul", 0], ["Palazzo Mansions", 0], ["Golf Club", 0],
  ["Kaya GNH", 0],
].map(([hotel, budget]) => ({ hotel: String(hotel), budget: Number(budget) }));

const INITIAL_EXPEDIA_BUDGETS: BudgetRow[] = [
  { hotel: "KP Belek", budget: 0 },
  { hotel: "Kaya Side", budget: 0 },
];

function completeHotelBudgets(saved: BudgetRow[]): BudgetRow[] {
  const savedByHotel = new Map(saved.map(row => [row.hotel, row]));
  const complete = INITIAL_BUDGETS.map(row => savedByHotel.get(row.hotel) ?? row);
  const knownHotels = new Set(INITIAL_BUDGETS.map(row => row.hotel));
  return [...complete, ...saved.filter(row => !knownHotels.has(row.hotel))];
}

function completeExpediaBudgets(saved: BudgetRow[]): BudgetRow[] {
  const savedByHotel = new Map(saved.map(row => [row.hotel, row]));
  return INITIAL_EXPEDIA_BUDGETS.map(row => savedByHotel.get(row.hotel) ?? row);
}

const STORAGE_KEY = "kaya-media-dashboard-v3";
const LEGACY_STORAGE_KEYS = ["kaya-media-dashboard-v1", "kaya-media-dashboard-v2"];

const fmtTRY = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const fmtUSD = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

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

const number = (v: unknown) => typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9,.-]/g, "").replaceAll(",", "")) || 0;

function parseWorkbook(fileName: string, wb: XLSX.WorkBook): { rows: SpendRow[]; budgets?: BudgetRow[]; warning?: string } {
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null });
  const headerAt = (needle: string) => grid.findIndex(r => r.some(c => String(c ?? "").includes(needle)));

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
    const h = grid[metaIdx].map(String); const ci = h.indexOf("Kampanya Adı"), si = h.indexOf("Harcanan Tutar (TRY)"), ii = h.indexOf("Gösterim"), cli = h.indexOf("Tıklamalar (Tümü)");
    const items = latest(grid.slice(metaIdx + 1), 0, v => String(v).slice(0, 7));
    return { rows: items.map(r => ({ channel: "Meta Ads", hotel: hotelFromCampaign(r[ci]), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "TRY", source: fileName })) };
  }

  const yandexIdx = headerAt("Expenditure, ₺");
  if (yandexIdx >= 0) {
    const h = grid[yandexIdx].map(String); const ci = h.indexOf("Campaign name"), si = h.indexOf("Expenditure, ₺"), ii = h.indexOf("Impressions"), cli = h.indexOf("Clicks");
    const items = latest(grid.slice(yandexIdx + 2), 0, v => { const [d,m,y] = String(v).split("."); return d && m && y ? `${y}-${m}` : ""; });
    return { rows: items.map(r => ({ channel: "Yandex Ads", hotel: hotelFromCampaign(r[ci]), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "TRY", source: fileName })) };
  }

  const expediaIdx = headerAt("Gross Bookings total");
  if (expediaIdx >= 0) {
    const h = grid[expediaIdx].map(String); const ci = h.indexOf("Campaign"), si = h.indexOf("Spend"), ii = h.indexOf("Impressions"), cli = h.indexOf("Clicks");
    const items = latest(grid.slice(expediaIdx + 1), 0, v => { const [m,d,y] = String(v).split("/"); return m && d && y ? `${y}-${m}` : ""; });
    return { rows: items.map(r => ({ channel: "Expedia", hotel: hotelFromCampaign(r[ci]), spend: number(r[si]), impressions: number(r[ii]), clicks: number(r[cli]), currency: "USD", source: fileName })) };
  }

  const googleIdx = headerAt("Kampanya durumu");
  if (googleIdx >= 0) {
    const h = grid[googleIdx].map(String); const ci = h.indexOf("Kampanya"), si = h.indexOf("Maliyet"), ii = h.indexOf("Göstr."), cli = h.indexOf("Tıklamalar"), bi = h.indexOf("Bütçe"), bti = h.indexOf("Bütçe türü");
    const period = String(grid[Math.max(0, googleIdx - 1)]?.[0] ?? "");
    const startsAtOne = /^1\s/.test(period) || /^01[./-]/.test(period);
    const googleRows = grid.slice(googleIdx + 1).filter(r => String(r[0]) === "Etkin").map(r => ({ channel: "Google Ads" as Channel, hotel: hotelFromCampaign(r[ci]), spend: startsAtOne ? number(r[si]) : 0, impressions: startsAtOne ? number(r[ii]) : 0, clicks: startsAtOne ? number(r[cli]) : 0, dailyBudget: String(r[bti]).toLocaleLowerCase("tr-TR") === "günlük" ? number(r[bi]) : 0, currency: "TRY" as const, source: fileName }));
    return { rows: googleRows, warning: startsAtOne ? undefined : "Google raporu ayın 1'inden başlamıyor; günlük bütçeler okundu ancak yanlış pacing yaratmaması için harcama toplamına eklenmedi." };
  }
  return { rows: [], warning: `${fileName}: Rapor formatı tanınmadı.` };
}

export default function Home() {
  const [rows, setRows] = useState<SpendRow[]>([]);
  const [budgets, setBudgets] = useState(INITIAL_BUDGETS);
  const [expediaBudgets, setExpediaBudgets] = useState<BudgetRow[]>(INITIAL_EXPEDIA_BUDGETS);
  const [day, setDay] = useState(8);
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [warnings, setWarnings] = useState<string[]>(["Veriler sıfırlandı. Güncel raporları yükleyin."]);
  const [files, setFiles] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const current = window.localStorage.getItem(STORAGE_KEY);
      if (current) {
        const state = JSON.parse(current);
        if (Array.isArray(state.budgets)) setBudgets(completeHotelBudgets(state.budgets));
        if (Array.isArray(state.rows)) setRows(state.rows);
        if (Array.isArray(state.expediaBudgets)) setExpediaBudgets(completeExpediaBudgets(state.expediaBudgets));
        if (Array.isArray(state.files)) setFiles(state.files);
        if (Array.isArray(state.warnings)) setWarnings(state.warnings);
        if (Number(state.day)) setDay(Number(state.day));
        if (Number(state.daysInMonth)) setDaysInMonth(Number(state.daysInMonth));
      }
    } catch { setWarnings(["Cihazdaki önceki özet okunamadı. Raporları yeniden yükleyin."]); }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, budgets, expediaBudgets, files, warnings, day, daysInMonth }));
    LEGACY_STORAGE_KEYS.forEach(key => window.localStorage.removeItem(key));
  }, [hydrated, rows, budgets, expediaBudgets, files, warnings, day, daysInMonth]);

  async function onFiles(selected: FileList | null) {
    if (!selected?.length) return;
    const fresh: SpendRow[] = []; const notes: string[] = []; const names: string[] = [];
    for (const file of Array.from(selected)) {
      names.push(file.name);
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const parsed = parseWorkbook(file.name, wb); fresh.push(...parsed.rows); if (parsed.budgets?.length) setBudgets(completeHotelBudgets(parsed.budgets)); if (parsed.warning) notes.push(parsed.warning);
      } catch { notes.push(`${file.name}: Dosya okunamadı.`); }
    }
    if (fresh.length) setRows(prev => {
      const incoming = new Set(fresh.map(r => r.channel));
      return [...prev.filter(r => !incoming.has(r.channel) && !r.source.includes("örnek")), ...fresh];
    });
    setFiles(prev => [...new Set([...prev, ...names])]);
    setWarnings(notes.length ? notes : ["Raporlar başarıyla tanındı ve özetlendi."]);
  }

  const model = useMemo(() => {
    const tryRows = rows.filter(r => r.currency === "TRY");
    const spend = tryRows.reduce((s, r) => s + r.spend, 0);
    const budget = budgets.reduce((s, r) => s + r.budget, 0);
    const projected = day ? spend / day * daysInMonth : 0;
    const channels = (["Google Ads", "Meta Ads", "Yandex Ads"] as Channel[]).map(channel => ({ channel, spend: tryRows.filter(r => r.channel === channel).reduce((s, r) => s + r.spend, 0) }));
    const hotels = budgets.map(b => {
      const hotelRows = tryRows.filter(r => r.hotel === b.hotel);
      const hotelSpend = hotelRows.reduce((s, r) => s + r.spend, 0);
      const hotelProjection = day ? hotelSpend / day * daysInMonth : 0;
      const currentDailyBudget = hotelRows.reduce((s, r) => s + (r.dailyBudget ?? 0), 0);
      const remainingDays = Math.max(1, daysInMonth - day);
      const recommendedDailyLimit = Math.max(0, (b.budget - hotelSpend) / remainingDays);
      return { ...b, spend: hotelSpend, projected: hotelProjection, currentDailyBudget, recommendedDailyLimit, variance: b.budget - hotelProjection, pace: b.budget ? hotelProjection / b.budget : 0 };
    }).sort((a, b) => b.pace - a.pace);
    const usdRows = rows.filter(r => r.currency === "USD");
    const usd = usdRows.reduce((s, r) => s + r.spend, 0);
    const expediaHotels = expediaBudgets.map(b => {
      const hotelSpend = usdRows.filter(r => r.hotel === b.hotel).reduce((s, r) => s + r.spend, 0);
      const hotelProjection = day ? hotelSpend / day * daysInMonth : 0;
      const remainingDays = Math.max(1, daysInMonth - day);
      return { ...b, spend: hotelSpend, projected: hotelProjection, remaining: b.budget - hotelSpend, safeDaily: Math.max(0, (b.budget - hotelSpend) / remainingDays), pace: b.budget ? hotelProjection / b.budget : 0 };
    });
    const expediaBudget = expediaBudgets.reduce((s, b) => s + b.budget, 0);
    const expediaProjected = day ? usd / day * daysInMonth : 0;
    return { spend, budget, projected, remaining: budget - spend, variance: budget - projected, channels, hotels, usd, expediaHotels, expediaBudget, expediaProjected };
  }, [rows, budgets, expediaBudgets, day, daysInMonth]);

  const riskCount = model.hotels.filter(h => h.pace > 1).length;
  const maxChannel = Math.max(...model.channels.map(c => c.spend), 1);

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="mark">K</span><div><strong>Kaya Hotels</strong><small>Media Budget Control</small></div></div>
        <div className="period"><span className="liveDot" /> Ağustos 2026 · Gün {day}/{daysInMonth}</div>
      </header>

      <section className="hero">
        <div><p className="eyebrow">AYLIK BÜTÇE KONTROLÜ</p><h1>Harcamayı izle.<br/><em>Aşımı erkenden gör.</em></h1><p className="sub">Raporları yükleyin; kanal ve otel bazında ay sonu tahmini otomatik güncellensin.</p></div>
        <button className="upload" onClick={() => inputRef.current?.click()}><span>＋</span><div><strong>Raporları yükle</strong><small>Google, Meta, Yandex, Expedia · .xlsx</small></div></button>
        <input ref={inputRef} type="file" multiple accept=".xlsx,.xls" hidden onChange={e => onFiles(e.target.files)} />
      </section>

      <section className="controlRow">
        <label>Gerçekleşen gün <input type="number" min="1" max={daysInMonth} value={day} onChange={e => setDay(Math.max(1, Number(e.target.value)))} /></label>
        <label>Ayın gün sayısı <select value={daysInMonth} onChange={e => setDaysInMonth(Number(e.target.value))}><option>28</option><option>29</option><option>30</option><option>31</option></select></label>
        <span className="fileCount">{files.length ? `${files.length} dosya yüklendi` : "Henüz rapor yüklenmedi"}</span>
      </section>

      <section className="kpis">
        <article><span>Toplam bütçe</span><strong>{fmtTRY.format(model.budget)}</strong><small>Aylık plan</small></article>
        <article><span>Gerçekleşen harcama</span><strong>{fmtTRY.format(model.spend)}</strong><small>Bütçenin %{Math.round(model.spend / model.budget * 100)}’i</small></article>
        <article><span>Ay sonu tahmini</span><strong>{fmtTRY.format(model.projected)}</strong><small className={model.variance < 0 ? "bad" : "good"}>{model.variance < 0 ? `${fmtTRY.format(-model.variance)} aşım riski` : `${fmtTRY.format(model.variance)} güvenli alan`}</small></article>
        <article className={riskCount ? "riskCard" : "safeCard"}><span>Risk durumu</span><strong>{riskCount ? `${riskCount} otel riskte` : "Bütçe güvende"}</strong><small>{riskCount ? "Müdahale öneriliyor" : "Mevcut hız korunabilir"}</small></article>
      </section>

      <section className="grid2">
        <article className="panel pacePanel">
          <div className="panelHead"><div><span className="tag">PACING</span><h2>Ay sonu bütçe görünümü</h2></div><b className={model.projected > model.budget ? "badge red" : "badge green"}>{model.projected > model.budget ? "AŞIM RİSKİ" : "PLAN İÇİNDE"}</b></div>
          <div className="paceVisual">
            <div className="track"><span style={{ width: `${Math.min(100, model.spend / model.budget * 100)}%` }} /></div>
            <div className="track projected"><span style={{ width: `${Math.min(100, model.projected / model.budget * 100)}%` }} /></div>
            <div className="trackLabels"><span>Bugün {fmtTRY.format(model.spend)}</span><span>Tahmin {fmtTRY.format(model.projected)}</span><span>Plan {fmtTRY.format(model.budget)}</span></div>
          </div>
          <div className="instruction"><span>→</span><p><strong>Bugünkü yönlendirme</strong>{model.variance < 0 ? ` Günlük harcamayı yaklaşık ${fmtTRY.format(-model.variance / Math.max(1, daysInMonth - day))} azaltın; önce riskli otelleri kontrol edin.` : " Büyük bütçe değişikliği gerekmiyor. Günlük hızı ve veri kalitesi uyarılarını izleyin."}</p></div>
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
        <div className="expediaHotels">{model.expediaHotels.map((h, i) => {
          const risk = h.pace > 1;
          return <article key={h.hotel}>
            <div className="expediaHotelHead"><div><small>EXPEDIA HOTEL {String(i + 1).padStart(2, "0")}</small><h3>{h.hotel}</h3></div><b className={`status ${risk ? "risk" : h.pace > .86 ? "watch" : "safe"}`}>{risk ? "AŞIM RİSKİ" : h.pace > .86 ? "İZLE" : "GÜVENLİ"}</b></div>
            <div className="expediaNumbers"><p><span>Bütçe</span><strong>{fmtUSD.format(h.budget)}</strong></p><p><span>Harcama</span><strong>{fmtUSD.format(h.spend)}</strong></p><p><span>Tahmin</span><strong>{fmtUSD.format(h.projected)}</strong></p></div>
            <div className="expediaPace"><span className={risk ? "risk" : "safe"} style={{ width: `${Math.min(100, h.pace * 100)}%` }} /></div>
            <div className="expediaAction"><span>{risk ? "↓" : "→"}</span><p><strong>{risk ? "Günlük harcamayı düşür" : "Mevcut hız bütçe içinde"}</strong>Kalan günler için güvenli günlük limit: <b>{fmtUSD.format(h.safeDaily)}</b></p></div>
            <label className="expediaBudgetInput"><span>Aylık bütçe</span><input aria-label={`${h.hotel} Expedia bütçesi`} type="number" value={h.budget} onChange={e => setExpediaBudgets(old => old.map((x, n) => n === i ? { ...x, budget: Number(e.target.value) } : x))} /></label>
          </article>;
        })}</div>
      </section>

      <section className="panel hotelPanel">
        <div className="panelHead"><div><span className="tag">OTEL BAZINDA</span><h2>Bütçe sağlığı ve aksiyonlar</h2></div><span className="legend"><i className="lg"/> Güvenli <i className="ly"/> İzle <i className="lr"/> Risk</span></div>
        <div className="tableWrap"><table><thead><tr><th>Otel</th><th>Aylık bütçe</th><th>Harcama</th><th>Mevcut günlük bütçe</th><th>Önerilen günlük limit</th><th>Ay sonu tahmini</th><th>Pacing</th><th>Durum</th></tr></thead><tbody>{model.hotels.map(h => {
          const state = h.pace > 1 ? "risk" : h.pace > .86 ? "watch" : "safe";
          return <tr key={h.hotel}><td><strong>{h.hotel}</strong></td><td>{fmtTRY.format(h.budget)}</td><td>{fmtTRY.format(h.spend)}</td><td>{h.currentDailyBudget ? fmtTRY.format(h.currentDailyBudget) : "—"}</td><td><strong>{h.budget ? fmtTRY.format(h.recommendedDailyLimit) : "—"}</strong></td><td>{fmtTRY.format(h.projected)}</td><td><div className="rowPace"><span className={state} style={{ width: `${Math.min(100, h.pace * 100)}%` }} /></div><small>%{Math.round(h.pace * 100)}</small></td><td><b className={`status ${state}`}>{state === "risk" ? "BÜTÇE AZALT" : state === "watch" ? "İZLE" : "GÜVENLİ"}</b></td></tr>;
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
