/* Target-date fund mixes for the largest fund families, so picking a fund fills in its split offline.
   Each figure is copied from the fund family's own page, fact sheet or holdings filed with the SEC, with its
   as-of date; the sources and how each family's rows become US stocks, international stocks, bonds and cash are in
   docs/SOURCES.md. These are estimates: a target-date fund moves toward bonds every year, so once a figure
   is a year or more old, Cairn moves it along the family's own glide path (fundMix). Update yearly.
   Rows: ticker (main retail or institutional class), as-of date, then the family's columns. */
import type { Mix, FundFamily, FundYear, TargetDateMix, FundSuggestion, SuggestOptions } from "./types";
(function () {
  "use strict";
  const C = window.Cairn;

  const SERIES: Record<string, FundFamily> = {
    vanguard: {
      name: "Vanguard Target Retirement", short: "Vanguard", income: "Income",
      src: "Vanguard fact sheet",
      // US stock, international stock, Total Bond Market II, Total International Bond II, Short-Term TIPS
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2] + r[3] + r[4], cash: 0 }),
      funds: {
        income: ["VTINX", "2026-09-30", 18.7, 12.8, 36.5, 15.5, 16.5],
        2020: ["VTWNX", "2026-09-30", 19.9, 13.6, 35.7, 15.2, 15.6],
        2025: ["VTTVX", "2026-09-30", 28.7, 19.4, 30.1, 12.8, 9.1],
        2030: ["VTHRX", "2026-09-30", 35.4, 23.8, 27.7, 11.8, 1.3],
        2035: ["VTTHX", "2026-09-30", 40.4, 27.1, 22.9, 9.6, 0],
        2040: ["VFORX", "2026-09-30", 44.9, 30.1, 17.7, 7.3, 0],
        2045: ["VTIVX", "2026-09-30", 49.3, 33.2, 12.5, 5.0, 0],
        2050: ["VFIFX", "2026-09-30", 54.0, 36.2, 7.1, 2.8, 0],
        2055: ["VFFVX", "2026-09-30", 54.9, 36.6, 5.9, 2.6, 0],
        2060: ["VTTSX", "2026-09-30", 54.9, 36.6, 5.9, 2.6, 0],
        2065: ["VLXVX", "2026-09-30", 54.9, 36.6, 5.9, 2.6, 0],
        2070: ["VSVNX", "2026-09-30", 55.0, 36.5, 5.9, 2.6, 0]
      }
    },
    fidelity: {
      name: "Fidelity Freedom", short: "Fidelity Freedom", income: "Retirement (Income)",
      src: "Fidelity quarterly fund review",
      // U.S. equities, non-U.S. equities, bonds, short-term debt and net other assets. The short-term line is
      // negative when futures add market exposure; Cairn counts it as no cash and scales the rest to 100%.
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2], cash: Math.max(0, r[3]) }),
      funds: {
        income: ["FFFAX", "2026-09-30", 19.62, 16.78, 63.09, 0.51],
        2020: ["FFFDX", "2026-09-30", 27.43, 22.30, 53.71, -3.44],
        2025: ["FFTWX", "2026-09-30", 31.23, 25.68, 48.40, -5.31],
        2030: ["FFFEX", "2026-09-30", 35.13, 28.23, 41.92, -5.28],
        2035: ["FFTHX", "2026-09-30", 39.88, 31.35, 34.03, -5.26],
        2040: ["FFFFX", "2026-09-30", 48.58, 37.06, 19.66, -5.30],
        2045: ["FFFGX", "2026-09-30", 54.03, 41.18, 10.77, -5.98],
        2050: ["FFFHX", "2026-09-30", 55.66, 42.24, 8.42, -6.32],
        2055: ["FDEEX", "2026-06-30", 56.01, 43.08, 6.66, -5.75],
        2060: ["FDKVX", "2026-06-30", 56.18, 43.21, 6.38, -5.77],
        2065: ["FFSFX", "2026-06-30", 56.18, 43.20, 6.36, -5.74],
        2070: ["FRBDX", "2026-06-30", 56.18, 43.21, 6.26, -5.65]
      }
    },
    fidelityIndex: {
      name: "Fidelity Freedom Index", short: "Fidelity Freedom Index", income: "Retirement (Income)",
      src: "Fidelity quarterly fund review",
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2], cash: Math.max(0, r[3]) }),
      funds: {
        income: ["FIKFX", "2026-06-30", 16.73, 10.35, 65.73, 7.19],
        2020: ["FPIFX", "2026-09-30", 26.70, 16.54, 54.46, 2.30],
        2025: ["FQIFX", "2026-09-30", 30.51, 19.88, 49.15, 0.46],
        2030: ["FXIFX", "2026-09-30", 34.41, 22.41, 43.07, 0.11],
        2035: ["FIHFX", "2026-09-30", 39.17, 25.52, 35.21, 0.10],
        2040: ["FBIFX", "2026-09-30", 47.91, 31.24, 20.80, 0.05],
        2045: ["FIOFX", "2026-09-30", 54.15, 35.32, 10.51, 0.02],
        2050: ["FIPFX", "2026-09-30", 55.76, 36.35, 7.87, 0.02],
        2055: ["FDEWX", "2026-09-30", 57.24, 37.32, 5.42, 0.02],
        2060: ["FDKLX", "2026-09-30", 57.59, 37.55, 4.85, 0.01],
        2065: ["FFIJX", "2026-09-30", 57.59, 37.55, 4.85, 0.01],
        2070: ["FRBVX", "2026-09-30", 57.59, 37.55, 4.85, 0.01]
      }
    },
    trowe: {
      name: "T. Rowe Price Retirement", short: "T. Rowe Price", income: "Balanced (Income)",
      src: "T. Rowe Price fact sheet",
      // Stocks in total, U.S. equities, international equities, bonds. Stocks beyond U.S. and international
      // (real assets and hedged equities) are split between them pro rata. Cash (about 1%) isn't in this table.
      mix: (r: number[]) => {
        const other = Math.max(0, r[0] - r[1] - r[2]), both = r[1] + r[2];
        return { us: r[1] + other * r[1] / both, intl: r[2] + other * r[2] / both, bond: r[3], cash: 0 };
      },
      funds: {
        income: ["TRRIX", "2026-09-30", 41.0, 24.1, 10.4, 58.4],
        2020: ["TRRBX", "2026-09-30", 51.5, 30.2, 13.1, 48.0],
        2025: ["TRRHX", "2026-09-30", 55.2, 32.4, 14.0, 44.3],
        2030: ["TRRCX", "2026-09-30", 64.0, 39.5, 16.9, 35.6],
        2035: ["TRRJX", "2026-09-30", 75.5, 49.1, 21.1, 24.2],
        2040: ["TRRDX", "2026-09-30", 85.4, 56.1, 24.3, 14.2],
        2045: ["TRRKX", "2026-09-30", 93.7, 61.5, 26.7, 6.1],
        2050: ["TRRMX", "2026-09-30", 96.8, 63.5, 27.5, 3.0],
        2055: ["TRRNX", "2026-09-30", 98.2, 64.4, 28.0, 1.6],
        2060: ["TRRLX", "2026-09-30", 98.3, 64.5, 28.1, 1.4],
        2065: ["TRSJX", "2026-09-30", 98.5, 65.1, 27.7, 1.4],
        2070: ["TRVSX", "2026-06-30", 98.1, 63.9, 28.5, 1.8]
      }
    },
    blackrock: {
      name: "BlackRock LifePath Index", short: "BlackRock LifePath Index", income: "Retirement",
      src: "BlackRock fund holdings",
      // Summed from the fund's listed holdings: US (Russell 1000, small cap and US REIT funds), international
      // (MSCI Total International), global infrastructure (counted 60% US, 40% international, as Cairn counts
      // world funds), bonds (every bond fund). Commodities and holdings past the top ten, under 1.5%, are left out.
      mix: (r: number[]) => ({ us: r[0] + r[2] * 0.6, intl: r[1] + r[2] * 0.4, bond: r[3], cash: 0 }),
      funds: {
        income: ["LIRIX", "2026-09-30", 23.36, 11.98, 1.51, 59.59],
        2030: ["LINIX", "2026-09-30", 33.04, 17.87, 1.46, 46.19],
        2035: ["LIJIX", "2026-09-30", 42.04, 23.40, 1.91, 32.16],
        2040: ["LIKIX", "2026-11-30", 48.38, 26.44, 2.48, 21.73],
        2045: ["LIHIX", "2026-11-30", 54.59, 30.59, 1.33, 12.82],
        2050: ["LIPIX", "2026-09-30", 59.24, 34.42, 0, 6.14],
        2055: ["LIVIX", "2026-09-30", 61.22, 36.46, 0, 2.12],
        2060: ["LIZIX", "2026-11-30", 61.69, 37.03, 0, 1.08],
        2065: ["LIWKX", "2026-11-30", 61.69, 37.03, 0, 1.07]
      }
    },
    american: {
      name: "American Funds Target Date", short: "American Funds", income: "",
      src: "Capital Group fund page",
      // U.S. equities, non-U.S. equities, U.S. fixed income, non-U.S. fixed income, cash. "Others and
      // convertibles" (under 1%) is left out.
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2] + r[3], cash: r[4] }),
      funds: {
        2020: ["AACTX", "2026-11-30", 30.8, 11.0, 47.1, 5.2, 5.1],
        2025: ["AADTX", "2026-11-30", 32.5, 11.6, 45.1, 5.0, 5.1],
        2030: ["AAETX", "2026-11-30", 37.5, 13.3, 38.8, 4.7, 5.0],
        2035: ["AAFTX", "2026-11-30", 45.1, 15.7, 29.3, 4.2, 5.0],
        2040: ["AAGTX", "2026-11-30", 53.2, 20.3, 17.8, 3.3, 4.7],
        2045: ["AAHTX", "2026-11-30", 58.5, 24.5, 9.5, 2.2, 4.5],
        2050: ["AALTX", "2026-11-30", 60.6, 25.8, 6.9, 1.6, 4.5],
        2055: ["AAMTX", "2026-11-30", 61.1, 26.6, 5.7, 1.5, 4.4],
        2060: ["AANTX", "2026-11-30", 61.5, 27.0, 5.0, 1.5, 4.4],
        2065: ["AAOTX", "2026-11-30", 61.6, 27.0, 5.0, 1.4, 4.4],
        2070: ["AAFJX", "2026-10-31", 61.1, 27.7, 5.7, 1.4, 3.5]
      }
    },
    statestreet: {
      name: "State Street Target Retirement", short: "State Street", income: "Income",
      src: "State Street fund holdings",
      // Summed from the Class K fund's holdings: US (S&P 500 and small/mid cap index portfolios), international
      // (global equity ex-US), global real estate (counted 60% US, 40% international, as Cairn counts world funds),
      // bonds (every bond portfolio and ETF), cash (money fund and dollars). Commodities, up to 4%, are left out.
      mix: (r: number[]) => ({ us: r[0] + r[2] * 0.6, intl: r[1] + r[2] * 0.4, bond: r[3], cash: Math.max(0, r[4]) }),
      funds: {
        income: ["SSFOX", "2026-08-31", 16.6, 10.31, 4.95, 64.03, 0.1],
        2025: ["SSBSX", "2026-08-31", 21.85, 13.86, 4.93, 55.2, 0.14],
        2030: ["SSBYX", "2026-08-31", 31.3, 21.35, 3.21, 42.77, 0.17],
        2035: ["SSCKX", "2026-10-31", 38.1, 26.78, 0.9, 33.9, 0.31],
        2040: ["SSCQX", "2026-10-31", 42.67, 30.67, 0, 26.4, 0.25],
        2045: ["SSDEX", "2026-10-31", 46.77, 33.58, 0, 19.41, 0.25],
        2050: ["SSDLX", "2026-10-31", 49.68, 35.73, 0, 14.27, 0.32],
        2055: ["SSDQX", "2026-08-31", 51.67, 38.78, 0, 9.31, 0.23],
        2060: ["SSDYX", "2026-05-31", 52.53, 38.57, 0, 8.58, 0.32],
        2065: ["SSFKX", "2026-08-31", 51.65, 38.76, 0, 9.31, 0.28],
        2070: ["SSGNX", "2026-10-31", 51.76, 37.17, 0, 10.38, 0.68]
      }
    },
    nuveen: {
      name: "Nuveen Lifecycle Index", short: "Nuveen Lifecycle Index", income: "Retirement Income",
      src: "Nuveen holdings filed with the SEC",
      // The schedule's own sections, as a share of net assets: U.S. equity, international equity, bonds (fixed
      // income, inflation-protected and international fixed income), cash (short-term and other assets, net).
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2], cash: Math.max(0, r[3]) }),
      funds: {
        income: ["TRILX", "2026-08-31", 26.14, 14.09, 59.72, 0.05],
        2010: ["TLTIX", "2026-08-31", 22.13, 11.93, 65.83, 0.11],
        2015: ["TLFIX", "2026-08-31", 25.39, 13.68, 60.83, 0.11],
        2020: ["TLWIX", "2026-08-31", 28.67, 15.45, 55.87, 0.01],
        2025: ["TLQIX", "2026-08-31", 31.89, 17.18, 50.83, 0.1],
        2030: ["TLHIX", "2026-08-31", 36.66, 19.75, 43.53, 0.07],
        2035: ["TLYIX", "2026-08-31", 41.81, 22.52, 35.54, 0.14],
        2040: ["TLZIX", "2026-08-31", 49.0, 26.39, 24.48, 0.12],
        2045: ["TLXIX", "2026-08-31", 54.74, 29.48, 15.66, 0.12],
        2050: ["TLLIX", "2026-08-31", 57.88, 31.18, 10.8, 0.15],
        2055: ["TTIIX", "2026-08-31", 59.08, 31.82, 8.96, 0.14],
        2060: ["TVIIX", "2026-08-31", 59.86, 32.24, 7.75, 0.15],
        2065: ["TFITX", "2026-08-31", 60.54, 32.63, 6.51, 0.32],
        2070: ["TLCLX", "2026-08-31", 60.53, 32.65, 5.21, 1.6]
      }
    },
    jpmorgan: {
      name: "JPMorgan SmartRetirement", short: "JPMorgan", income: "Income",
      src: "JPMorgan holdings filed with the SEC",
      // Summed from the fund's schedule of investments: US (US equity funds and ETFs, US REIT ETFs, S&P 500
      // futures), international (international and emerging markets funds and ETFs, emerging markets futures),
      // Global Select Equity ETF (counted 60% US, 40% international, as Cairn counts world funds), bonds (fixed
      // income funds and Treasury notes), cash (money funds and other assets, less the futures' exposure; Cairn
      // counts no cash when that is negative and scales the rest to 100%).
      mix: (r: number[]) => ({ us: r[0] + r[2] * 0.6, intl: r[1] + r[2] * 0.4, bond: r[3], cash: Math.max(0, r[4]) }),
      funds: {
        income: ["JSRSX", "2026-09-30", 23.72, 12.58, 4.04, 58.2, 1.46],
        2025: ["JNSSX", "2026-09-30", 23.78, 12.6, 4.06, 58.34, 1.23],
        2030: ["JSMSX", "2026-09-30", 31.84, 16.89, 5.44, 47.08, -1.26],
        2035: ["SRJSX", "2026-09-30", 39.71, 20.98, 6.74, 34.02, -1.45],
        2040: ["SMTSX", "2026-09-30", 46.05, 24.4, 7.83, 22.99, -1.27],
        2045: ["JSASX", "2026-09-30", 50.81, 26.86, 8.63, 14.97, -1.27],
        2050: ["JTSSX", "2026-09-30", 55.57, 28.96, 9.31, 8.32, -2.15],
        2055: ["JFFSX", "2026-09-30", 55.7, 28.91, 9.29, 8.36, -2.26],
        2060: ["JAKSX", "2026-09-30", 55.84, 28.87, 9.27, 8.37, -2.35],
        2065: ["JSMJX", "2026-09-30", 55.63, 28.64, 9.2, 8.33, -1.81],
        2070: ["JAJTX", "2026-09-30", 56.83, 29.11, 9.35, 8.44, -3.74]
      }
    },
    schwab: {
      name: "Schwab Target Index", short: "Schwab Target Index", income: "",
      src: "Schwab fund holdings",
      // Summed from the fund's holdings: US (large-cap, small-cap, REIT ETFs), international (international and
      // emerging markets ETFs), bonds (aggregate, short-term Treasury and TIPS ETFs), cash (money fund and dollars).
      mix: (r: number[]) => ({ us: r[0], intl: r[1], bond: r[2], cash: r[3] }),
      funds: {
        2020: ["SWYLX", "2026-11-30", 31.62, 9.83, 56.18, 2.36],
        2025: ["SWYDX", "2026-11-30", 32.97, 10.72, 54.30, 2.01],
        2030: ["SWYEX", "2026-11-30", 40.49, 15.64, 42.10, 1.77],
        2035: ["SWYFX", "2026-11-30", 47.70, 20.00, 30.98, 1.32],
        2040: ["SWYGX", "2026-11-30", 52.88, 23.53, 22.54, 1.04],
        2045: ["SWYHX", "2026-11-30", 57.01, 26.57, 15.46, 0.96],
        2050: ["SWYMX", "2026-11-30", 60.01, 29.21, 10.01, 0.78],
        2055: ["SWYJX", "2026-11-30", 61.67, 30.82, 6.89, 0.64],
        2060: ["SWYNX", "2026-11-30", 62.63, 31.84, 4.89, 0.63],
        2065: ["SWYOX", "2026-11-30", 63.59, 32.85, 2.89, 0.68],
        2070: ["SWYPX", "2026-11-30", 63.76, 33.04, 2.50, 0.70]
      }
    }
  };

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return MONTHS[m - 1] + " " + d + ", " + y; };
  const years = (s: FundFamily) => Object.keys(s.funds).filter((k) => k !== "income").map(Number).sort((a, b) => a - b);
  function norm(m: Omit<Mix, "crypto">): Mix {
    const t = m.us + m.intl + m.bond + m.cash;
    return { us: m.us / t, intl: m.intl / t, bond: m.bond / t, cash: m.cash / t, crypto: 0 };
  }
  const rowMix = (s: FundFamily, key: string) => { const r = s.funds[key]; return norm(s.mix(r.slice(2) as number[])); };

  // Whole years since a figure's date: within its first year it's used as published.
  const yearsOld = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso + "T00:00:00Z")) / (365.25 * 864e5)));

  /* The fund in a family nearest to a year ("income" for the family's income fund). */
  function pick(sid: string, year: FundYear) {
    const s = SERIES[sid];
    if (!s) return null;
    if (year === "income") return s.funds.income ? "income" : String(years(s)[0]);
    const y = Number(year) || 0, ys = years(s);
    return String(ys.reduce((best, v) => (Math.abs(v - y) < Math.abs(best - y) ? v : best), ys[0]));
  }

  /* A fund's mix. A figure a year or more old moves along the family's own glide path: a 2050 fund one
     year on is read between the family's 2045 and 2050 funds as of the figure's date. */
  function fundMix(sid: string, year: FundYear): TargetDateMix | null {
    const s = SERIES[sid];
    const key = pick(sid, year);
    if (!key) return null;
    const r = s.funds[key];
    const age = yearsOld(r[1]);
    let mix = rowMix(s, key);
    if (age > 0 && key !== "income") {
      const ys = years(s), eff = Math.max(ys[0], Number(key) - age);
      const hi = ys.find((v) => v >= eff)!, lo = ys.slice().reverse().find((v) => v <= eff)!;
      if (hi === lo) mix = rowMix(s, String(hi));
      else {
        const w = (eff - lo) / (hi - lo), a = rowMix(s, String(lo)), b = rowMix(s, String(hi));
        mix = { us: a.us + (b.us - a.us) * w, intl: a.intl + (b.intl - a.intl) * w, bond: a.bond + (b.bond - a.bond) * w, cash: a.cash + (b.cash - a.cash) * w, crypto: 0 };
      }
    }
    const fund = s.name + " " + (key === "income" ? s.income : key);
    return Object.assign(mix, {
      series: sid, key, ticker: r[0], fund,
      source: s.src + ", " + fmtDate(r[1]) + (age > 0 ? ", moved " + age + (age === 1 ? " year" : " years") + " along its glide path" : "")
    });
  }

  const TICKERS: Record<string, { sid: string; key: string }> = {};
  Object.keys(SERIES).forEach((sid) => Object.keys(SERIES[sid].funds).forEach((k) => { TICKERS[SERIES[sid].funds[k][0]] = { sid, key: k }; }));

  /* A fund name or ticker a person typed, matched only on a known ticker or a family's full name with its
     year, so a similar series (Freedom Blend, Retirement Blend, LifePath Dynamic, SmartRetirement Blend, Nuveen's
     actively managed Lifecycle) isn't mistaken for one here. Plans' collective trust versions match by name. */
  function match(text: unknown): { sid: string; year: FundYear } | null {
    const t = String(text || "").trim();
    const sym = t.toUpperCase();
    if (TICKERS[sym]) return { sid: TICKERS[sym].sid, year: TICKERS[sym].key === "income" ? "income" : Number(TICKERS[sym].key) };
    const low = t.toLowerCase().replace(/[®™.]/g, "").replace(/\s+/g, " ");
    let sid = "";
    if (/\bvanguard target retirement\b/.test(low)) sid = "vanguard";
    else if (/\bfidelity freedom index\b/.test(low)) sid = "fidelityIndex";
    else if (/\bfidelity freedom\b/.test(low) && !/\bblend\b/.test(low)) sid = "fidelity";
    else if (/\bt ?rowe price retirement\b/.test(low) && !/\bblend\b/.test(low)) sid = "trowe";
    else if (/\blifepath index\b/.test(low) && !/\besg\b/.test(low)) sid = "blackrock";
    else if (/\bschwab target\b/.test(low) && /\bindex\b/.test(low)) sid = "schwab";
    else if (/\bamerican funds\b/.test(low) && /\btarget date\b/.test(low)) sid = "american";
    else if (/\b(state street|ssga) target retirement\b/.test(low) && !/\bincomewise\b/.test(low)) sid = "statestreet";
    else if (/\b(nuveen|tiaa)\b.*\blifecycle index\b/.test(low)) sid = "nuveen";
    else if ((/\bsmartretirement\b/.test(low) || /\b(jpmorgan|jp morgan|jpmcb)\b.*\bsmart retirement\b/.test(low)) && !/\bblend\b/.test(low)) sid = "jpmorgan";
    if (!sid) return null;
    const y = low.match(/\b(20[1-8]\d)\b/);
    if (y) return { sid, year: Number(y[1]) };
    if (/\b(income|retirement fund|balanced)\b/.test(low) && SERIES[sid].funds.income) return { sid, year: "income" };
    return null;
  }

  /* ---------- Suggestions while typing a fund's name or ticker ----------
     Every target-date fund above plus the core index funds in C.POPULAR_META. A suggestion needs every typed
     word to start a word of the fund's name, a family nickname or its ticker, so a name Cairn doesn't know
     shows nothing and stays as typed. Ranked by how well it matches, then by what Cairn knows: the target-date
     year nearest the person's 65th birthday first, the family already picked for this account next, then the
     largest families. Suggestions only help find a fund the person already holds; they aren't picks. */
  const NICK: Record<string, string> = { nuveen: "tiaa cref tiaa-cref", statestreet: "ssga", jpmorgan: "jpm jpmcb jp morgan smart", trowe: "trowe", american: "capital group" };
  const fold = (t: unknown) => String(t || "").toLowerCase().replace(/[®™.,()]/g, "").replace(/\s+/g, " ").trim();
  let LIST: FundSuggestion[] | null = null;
  function fundList(): FundSuggestion[] {
    if (LIST) return LIST;
    LIST = [];
    Object.keys(SERIES).forEach((sid, rank) => {
      const s = SERIES[sid];
      Object.keys(s.funds).forEach((k) => {
        const name = s.name + " " + (k === "income" ? s.income : k);
        LIST!.push({ ticker: s.funds[k][0], name, sid, year: k === "income" ? "income" : Number(k), rank, words: fold(name + " " + (NICK[sid] || "") + " target date retirement fund trust").split(" ") });
      });
    });
    Object.keys(C.POPULAR_META || {}).forEach((sym) => {
      const m = C.POPULAR_META[sym];
      // An S&P 500 fund rarely says "S&P" in its name.
      LIST!.push({ ticker: sym, name: m.name, cls: m.assetClass, etf: m.type === "ETF", rank: 20, words: fold(m.name + (/\b500\b/.test(m.name) ? " s&p sp500" : "")).split(" ") });
    });
    return LIST;
  }
  /* opts: tdfOnly (a target-date fund box), fundsOnly (a 401(k) fund row: no ETFs, crypto or world funds),
     fitYear (the year in the name that fits the person's age), family (picked already), limit. */
  function suggest(text: unknown, opts?: SuggestOptions) {
    const o = opts || {};
    const q = fold(text);
    if (!q) return [];
    const toks = q.split(" "), sym = q.replace(/\s/g, "").toUpperCase();
    const out: { f: FundSuggestion; fits?: boolean; score: number }[] = [];
    fundList().forEach((f) => {
      if (o.tdfOnly && !f.sid) return;
      if (o.fundsOnly && !f.sid && (f.etf || !/^(us|intl|bond|cash)$/.test(f.cls!))) return;
      let score = 0;
      if (f.ticker === sym) score = 100;
      else if (toks.length === 1 && sym.length >= 2 && f.ticker.indexOf(sym) === 0) score = 80;
      else if (toks.every((t) => f.words.some((w) => w.indexOf(t) === 0))) score = 60 + (f.words[0].indexOf(toks[0]) === 0 ? 5 : 0);
      if (!score) return;
      if (f.sid) {
        const yr = f.year === "income" ? new Date().getFullYear() - 5 : f.year!, d = o.fitYear ? Math.abs(yr - o.fitYear) : 99;
        score += (d === 0 ? 15 : d <= 5 ? 8 : d <= 10 ? 3 : 0) + (o.family === f.sid ? 6 : 0);
        out.push({ f, fits: d === 0, score: score - f.rank / 100 - Math.min(d, 60) / 1000 });
      } else out.push({ f, score: score + 6 - f.rank / 100 });
    });
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, o.limit || 8).map((x) => Object.assign({ fits: !!x.fits }, x.f));
  }
  C.fundSuggest = suggest;

  C.TDF = SERIES;
  C.TDF_OPTIONS = Object.keys(SERIES).map((k) => [k, SERIES[k].name]);
  C.tdfVintages = (sid: string): [FundYear, string][] => {
    const s = SERIES[sid];
    if (!s) return [];
    return (s.funds.income ? [["income", s.income]] as [FundYear, string][] : []).concat(years(s).map((y) => [y, String(y)]));
  };
  C.tdfPick = (sid: string, year: FundYear) => { const k = pick(sid, year); return k === "income" ? "income" : Number(k); };
  C.tdfFundMix = fundMix;
  C.tdfTicker = (sym: unknown) => { const h = TICKERS[String(sym || "").toUpperCase()]; return h ? fundMix(h.sid, h.key === "income" ? "income" : Number(h.key)) : null; };
  C.tdfMatch = match;
})();
