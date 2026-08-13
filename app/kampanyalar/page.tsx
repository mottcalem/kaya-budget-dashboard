"use client";

import { useEffect, useMemo, useState } from "react";
import { defaultBudgets, withDefaultHotels, type BudgetRow } from "../budgets";
import { forecastCampaign, monthlyBudgetCapacity, type ForecastResult } from "../forecast";

type Channel = "Google Ads" | "Meta Ads" | "Yandex Ads" | "Expedia";
type SpendRow = {
  channel: Channel;
  hotel: string;
  campaign?: string;
  spend: number;
  currency: "TRY" | "USD";
  source: string;
  reportDay?: number;
  startDay?: number;
  observedDay?: number;
  dailyBudget?: number;
};
type CampaignRow = {
  channel: Channel;
  campaign: string;
  spend: number;
  projected: number;
  currency: "TRY" | "USD";
  startDay?: number;
  dailyBudget?: number;
  forecast: ForecastResult;
};

const STORAGE_KEY = "kaya-media-dashboard-v1";
const currentDate = new Date();
const storageMonth = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
const fmtTRY = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const fmtUSD = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmtMoney = (value: number, currency: "TRY" | "USD") => currency === "USD" ? fmtUSD.format(value) : fmtTRY.format(value);
const channelFilters = ["Tümü", "Google Ads", "Meta Ads", "Yandex Ads", "Expedia"] as const;
type ChannelFilter = typeof channelFilters[number];

export default function CampaignsPage() {
  const [rows, setRows] = useState<SpendRow[]>([]);
  const [day, setDay] = useState(1);
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [hydrated, setHydrated] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hotelChannelFilters, setHotelChannelFilters] = useState<Record<string, ChannelFilter>>({});
  const [budgets, setBudgets] = useState<BudgetRow[]>(defaultBudgets);
  const [expediaBudgets, setExpediaBudgets] = useState<BudgetRow[]>(defaultBudgets);

  useEffect(() => {
    let cancelled = false;
    let savedRows: SpendRow[] = [];
    let savedBudgets = defaultBudgets();
    let savedExpediaBudgets = defaultBudgets();
    let savedDay = 1;
    let savedDaysInMonth = 31;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const state = JSON.parse(saved);
        const sameMonth = !state.period || state.period === storageMonth;
        if (sameMonth) {
          if (Array.isArray(state.rows)) savedRows = state.rows;
          savedBudgets = withDefaultHotels(Array.isArray(state.budgets) ? state.budgets : undefined);
          savedExpediaBudgets = withDefaultHotels(Array.isArray(state.expediaBudgets) ? state.expediaBudgets : undefined);
          if (Number(state.day)) savedDay = Number(state.day);
          if (Number(state.daysInMonth)) savedDaysInMonth = Number(state.daysInMonth);
        }
      }
    } catch { /* Bozuk bir yerel kayıt boş kampanya görünümüne düşer. */ }

    queueMicrotask(() => {
      if (cancelled) return;
      setRows(savedRows);
      setBudgets(savedBudgets);
      setExpediaBudgets(savedExpediaBudgets);
      setDay(savedDay);
      setDaysInMonth(savedDaysInMonth);
      setHydrated(true);
    });

    return () => { cancelled = true; };
  }, []);

  const hotels = useMemo(() => {
    const grouped = new Map<string, Map<string, CampaignRow>>();

    for (const row of rows) {
      const hotel = row.hotel || "Diğer";
      const campaign = row.campaign?.trim() || "Kampanya adı kaydedilmemiş";
      const key = `${row.channel}\u0000${row.currency}\u0000${campaign}`;
      const campaigns = grouped.get(hotel) ?? new Map<string, CampaignRow>();
      const current = campaigns.get(key);
      const spend = (current?.spend ?? 0) + Number(row.spend || 0);
      const rowStartDay = row.startDay ?? row.observedDay;
      const startDay = current?.startDay && rowStartDay ? Math.min(current.startDay, rowStartDay) : current?.startDay ?? rowStartDay;
      const dailyBudget = Math.max(current?.dailyBudget ?? 0, row.dailyBudget ?? 0) || undefined;
      const forecast = forecastCampaign({ spend, reportDay: row.reportDay ?? day, daysInMonth, startDay, dailyBudget });
      campaigns.set(key, {
        channel: row.channel,
        campaign,
        currency: row.currency,
        spend,
        projected: forecast.projected,
        startDay,
        dailyBudget,
        forecast,
      });
      grouped.set(hotel, campaigns);
    }

    return [...grouped.entries()].map(([hotel, campaigns]) => ({
      hotel,
      campaigns: [...campaigns.values()].sort((a, b) => b.spend - a.spend),
    })).sort((a, b) => a.hotel.localeCompare(b.hotel, "tr"));
  }, [rows, day, daysInMonth]);

  const filteredHotels = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return hotels.map(({ hotel, campaigns }) => ({
      hotel,
      campaigns: campaigns.filter(campaign => !query || campaign.campaign.toLocaleLowerCase("tr-TR").includes(query)),
    })).filter(({ campaigns }) => campaigns.length > 0);
  }, [hotels, searchQuery]);

  const hotelFinancials = useMemo(() => new Map(hotels.map(({ hotel }) => {
    const tryBudget = budgets.find(item => item.hotel === hotel)?.budget ?? 0;
    const usdBudget = expediaBudgets.find(item => item.hotel === hotel)?.budget ?? 0;
    return [hotel, { tryBudget, usdBudget }];
  })), [hotels, budgets, expediaBudgets]);

  const missingCampaignNames = rows.some(row => !row.campaign);

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="mark">K</span><div><strong>Kaya Hotels</strong><small>Media Budget Control</small></div></div>
        <div className="topActions">
          {/* Tam sayfa geçişi, vinext üretim ortamındaki istemci yönlendirme hatasını önler. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="pageLink" href="/">← Bütçe özeti</a>
          <div className="period"><span className="liveDot" /> Gün {day}/{daysInMonth}</div>
        </div>
      </header>

      <section className="campaignHero">
        <div><p className="eyebrow">KAMPANYA PERFORMANSI</p><h1>Otelden kampanyaya.<br/><em>Harcamayı ayrıntıda gör.</em></h1><p className="sub">Her kampanyanın gerçekleşen harcamasını ve mevcut hıza göre ay sonu tahminini izleyin.</p></div>
      </section>

      {!hydrated ? <section className="panel campaignEmpty">Rapor verileri hazırlanıyor…</section> : hotels.length === 0 ? (
        <section className="panel campaignEmpty">
          <h2>Henüz kampanya verisi yok</h2><p>Bütçe özeti sayfasından Google, Meta, Yandex veya Expedia raporlarını yükleyin.</p>
          {/* Tam sayfa geçişi, vinext üretim ortamındaki istemci yönlendirme hatasını önler. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="primaryLink" href="/">Rapor yüklemeye git</a>
        </section>
      ) : (
        <>
          {missingCampaignNames && <section className="campaignNotice"><strong>Kampanya adlarını görmek için raporları yeniden yükleyin.</strong><span>Önceden kaydedilmiş harcamalar kampanya adı içermiyor; yeni yüklemelerde ayrıntılar otomatik saklanacaktır.</span></section>}
          <section className="campaignSearch">
            <label htmlFor="campaign-search">Kampanya ara</label>
            <div><span aria-hidden="true">⌕</span><input id="campaign-search" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Örn. Türkiye, Avrupa, Brand…" /></div>
            <small>{searchQuery.trim() ? `${filteredHotels.reduce((sum, item) => sum + item.campaigns.length, 0)} eşleşen kampanya` : "Tüm otellerde kampanya adına göre arayın"}</small>
          </section>
          {filteredHotels.length === 0 ? <section className="panel campaignEmpty"><h2>Eşleşen kampanya yok</h2><p>Arama kelimesini değiştirerek tekrar deneyin.</p></section> : <section className="campaignHotels">{filteredHotels.map(({ hotel, campaigns: searchedCampaigns }) => {
            const financials = hotelFinancials.get(hotel) ?? { tryBudget: 0, usdBudget: 0 };
            const channelFilter = hotelChannelFilters[hotel] ?? "Tümü";
            const campaigns = channelFilter === "Tümü" ? searchedCampaigns : searchedCampaigns.filter(campaign => campaign.channel === channelFilter);
            const trySpend = campaigns.filter(item => item.currency === "TRY").reduce((sum, item) => sum + item.spend, 0);
            const tryMonthlyCapacity = campaigns.filter(item => item.currency === "TRY").reduce((sum, item) => sum + monthlyBudgetCapacity(item.dailyBudget, daysInMonth), 0);
            const usdSpend = campaigns.filter(item => item.currency === "USD").reduce((sum, item) => sum + item.spend, 0);
            const usdMonthlyCapacity = campaigns.filter(item => item.currency === "USD").reduce((sum, item) => sum + monthlyBudgetCapacity(item.dailyBudget, daysInMonth), 0);
            const tryUsage = financials.tryBudget ? tryMonthlyCapacity / financials.tryBudget : 0;
            const capacityBelowPlan = financials.tryBudget > 0 && tryUsage < 0.7 && campaigns.some(item => item.currency === "TRY" && item.dailyBudget);
            return <article className="panel campaignHotel" key={hotel}>
              <div className="campaignHotelHead"><div><span className="tag">OTEL</span><h2>{hotel}</h2></div><b>{campaigns.length} kampanya</b></div>
              <div className="hotelCampaignFilters" aria-label={`${hotel} kanal filtresi`}>{channelFilters.map(channel => <button type="button" key={channel} aria-pressed={channelFilter === channel} className={channelFilter === channel ? "active" : ""} onClick={() => setHotelChannelFilters(current => ({ ...current, [hotel]: channel }))}>{channel}</button>)}</div>
              <div className="hotelFinanceSummary">
                <div className="hotelFinanceGroup"><span className="financeCurrency">TRY · MEDYA · FİLTRELENEN</span><div><p><span>Aylık bütçe</span><strong>{financials.tryBudget ? fmtTRY.format(financials.tryBudget) : "Bütçe girilmedi"}</strong></p><p className="spent"><span>Gerçekleşen toplam</span><strong>{fmtTRY.format(trySpend)}</strong></p><p className="projected"><span>Aylık maliyet kapasitesi</span><strong>{fmtTRY.format(tryMonthlyCapacity)}</strong></p></div></div>
                {(financials.usdBudget > 0 || usdSpend > 0) && <div className="hotelFinanceGroup usd"><span className="financeCurrency">USD · EXPEDIA · FİLTRELENEN</span><div><p><span>Aylık bütçe</span><strong>{financials.usdBudget ? fmtUSD.format(financials.usdBudget) : "Bütçe girilmedi"}</strong></p><p className="spent"><span>Gerçekleşen toplam</span><strong>{fmtUSD.format(usdSpend)}</strong></p><p className="projected"><span>Aylık maliyet kapasitesi</span><strong>{fmtUSD.format(usdMonthlyCapacity)}</strong></p></div></div>}
              </div>
              {capacityBelowPlan && <div className="campaignCapacityNote"><span>●</span><p><strong>Kampanya kapasitesi aylık bütçenin altında</strong>Mevcut günlük bütçelerin {daysInMonth} günlük maliyet kapasitesi, otel bütçesinin yaklaşık %{Math.round(tryUsage * 100)}’ine ulaşıyor.</p></div>}
              <div className="campaignTableWrap"><table className="campaignTable"><thead><tr><th>Kampanya</th><th>Kanal</th><th>Günlük bütçe</th><th>Günlük ortalama</th><th>Gerçekleşen harcama</th><th>Aylık maliyet kapasitesi</th></tr></thead><tbody>{campaigns.length ? campaigns.map(campaign => (
                <tr key={`${campaign.channel}-${campaign.currency}-${campaign.campaign}`}><td><strong>{campaign.campaign}</strong><small className="forecastMethod">{campaign.dailyBudget ? `${fmtMoney(campaign.dailyBudget, campaign.currency)} × ${daysInMonth} gün` : "Günlük bütçe raporda bulunamadı"}</small></td><td><span className={`channelPill ${campaign.channel.toLowerCase().replaceAll(" ", "-")}`}>{campaign.channel}</span></td><td>{campaign.dailyBudget ? fmtMoney(campaign.dailyBudget, campaign.currency) : "—"}</td><td>{fmtMoney(campaign.forecast.actualDailyAverage, campaign.currency)}</td><td>{fmtMoney(campaign.spend, campaign.currency)}</td><td><strong>{campaign.dailyBudget ? fmtMoney(monthlyBudgetCapacity(campaign.dailyBudget, daysInMonth), campaign.currency) : "—"}</strong></td></tr>
              )) : <tr><td className="campaignNoResult" colSpan={6}>Bu otelde {channelFilter} kampanyası bulunamadı.</td></tr>}</tbody></table></div>
            </article>;
          })}</section>}
        </>
      )}

      <footer><span>TRY ve USD tutarları ayrı gösterilir; para birimleri birleştirilmez.</span><span>Tahmin: gerçekleşen harcama ÷ geçen gün × ayın gün sayısı</span></footer>
    </main>
  );
}
