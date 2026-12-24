/* Cairn: financial engine (tax, allocation, cash, debt, retirement, Monte Carlo, plan, CSV). */
import type { SaverHelp, Survivor, SurvivorPlan, Itemized, Status, PlanType, Risk, AssetClass, AccountKey, Bracket, Mix, FundRow, Profile, Holding, Debt, ExtraAccount, Irs, SymbolMeta, StateRule, StateTaxInput, StateTax, Probe, ProbeResult, RetirementTaxInput, RetirementIncome, MonteCarloOptions, HeldMix, DrawContext, TaxProfile, RetirementTax, InvestIncome, PricedHolding, Totals, Portfolio, PayoffPlan, SocialSecurity, Draw, YearDraw, RetirementGoal, SimulatedOdds, MonteCarlo, PlanResult, Cairn } from "./types";
(function () {
  "use strict";

  const C = (window.Cairn = window.Cairn || {} as Cairn);

  function clamp(v: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, v));
  }

  // A fund's asset class from its name alone, or "" when the name doesn't say. "Equity income" funds hold stocks.
  function classifyName(text: unknown) {
    const name = String(text || "").toLowerCase();
    if (/\b(t-bill|treasury bill|0-3 month|1-3 month|money market|ultra-short|stable value|cash)\b/.test(name)) return "cash";
    if (/\b(bond|treasury|aggregate|fixed income|muni|municipal|tips|inflation[- ]protected|inflation[- ]linked|high yield|debt)\b/.test(name) ||
        (/\bincome fund\b/.test(name) && !/\b(equity|stock|dividend)\b/.test(name))) return "bond";
    // Funds that leave out the US, by name ("ex US", "ex-U.S.").
    if (/\bex[- ]?u\.?s\.?a?\b|global ex/.test(name) ||
        /\b(international|foreign|emerging market|developed market|eafe|europe|asia|japan|china)\b/.test(name)) return "intl";
    // Total-world funds hold US and international stocks, about 60/40.
    // Plain "global" isn't enough: Global X is a fund family of single-theme funds.
    if (/\b(total world|all-world|all world|acwi|global stock market|global all cap)\b/.test(name)) return "world";
    if (/\b(bitcoin|ethereum|ether|crypto)\b/.test(name)) return "crypto";
    return "";
  }

  function classifySymbol(symbol: unknown, meta?: SymbolMeta) {
    const sym = String(symbol || "").toUpperCase().trim();
    const pop = C.POPULAR_META[sym];
    if (pop && pop.assetClass) return pop.assetClass;
    // Target-date funds Cairn knows by ticker count at their own mix (tdf.js), not as US stocks.
    if (C.tdfTicker && C.tdfTicker(sym)) return "tdf";

    const stored = (C.state && C.state.symbolMeta && C.state.symbolMeta[sym]) || {};
    const live = (C.prices && C.prices[sym]) || {};
    const info = meta || stored || live || {};
    const byName = classifyName(info.name || live.name || stored.name);
    const qtype = String(info.type || live.type || stored.type || "").toLowerCase();

    if (/^(sgov|bil|vbil|shv|usfr|tflo|vmfxx|spaxx|swvxx|fdrxx|mint|jpst|boXX)$/i.test(sym) || byName === "cash") return "cash";
    // Core bond index funds by symbol too, so they count right offline (Vanguard, Fidelity, Schwab, iShares).
    if (/^(bnd|agg|schz|fxnax|vbtlx|vbtix|vbmfx|swagx|iusb|fipdx|fuamx|vtabx|tlt|ief|shy|tip|vtip|vcit|lqd|mub|vteb|hyg|jnk|bsv|biv|blv|bndx|iagg)$/i.test(sym) || byName === "bond") return "bond";
    if (/^(vxus|ixus|vea|vwo|ftihx|fspsx|fsggx|fzilx|fpadx|vtiax|vtsnx|vgtsx|vtmgx|vemax|swisx|iefa|iemg|efa|eem|schf|sche|vsuX|vss|acwx|euFn|ewj|ewz|inda|fxi|mchi)$/i.test(sym) || byName === "intl") return "intl";
    if (/^(vt|acwi|vtwax|urth|spgm)$/i.test(sym) || byName === "world") return "world";
    if (qtype === "crypto" || qtype === "cryptocurrency" || /-USD$/i.test(sym) ||
        /^(IBIT|FBTC|GBTC|BITB|ARKB|HODL|BTCO|BRRR|EZBC|BTCW|ETHA|ETHE|FETH|ETHW|BITO)$/i.test(sym) || byName === "crypto") return "crypto";
    return "us";
  }

  /* The class a 401(k) fund row should take from what was typed in its name: a ticker Cairn can place, else a name
     that says it (a bond index, an international fund, a stable value fund, an S&P 500 or total market index).
     "" when it can't tell, so the row keeps the type already picked. */
  function fundClass(text: unknown) {
    const t = String(text || "").trim();
    let c = "";
    if (/^[A-Za-z]{2,5}$/.test(t)) {
      const pop = C.POPULAR_META[t.toUpperCase()];
      c = pop ? pop.assetClass : classifySymbol(t);
      if (c === "us" && !pop) c = "";
    }
    if (!c) c = classifyName(t);
    if (!c && /\b(s&p 500|500 index|total stock|total market|stock market index|equity index|stock index|large[- ]cap|mid[- ]cap|small[- ]cap|russell|extended market|nasdaq)\b/i.test(t)) c = "us";
    return /^(us|intl|bond|cash)$/.test(c) ? c : "";
  }

  /* ---------- Bracket math ---------- */
  // Federal brackets are [[upper, rate]]; state brackets are [[start, rate]] as the Tax Foundation lists them.
  function fedBracketTax(brackets: Bracket[], taxable: number) {
    let tax = 0, prev = 0, marginal = brackets[0][1];
    for (let i = 0; i < brackets.length; i++) {
      const cap = brackets[i][0], rate = brackets[i][1];
      if (taxable > prev) { tax += (Math.min(taxable, cap) - prev) * rate; marginal = rate; prev = cap; } else break;
    }
    return { tax, marginal };
  }
  function startBracketTax(brackets: Bracket[], taxable: number) {
    let tax = 0;
    for (let i = 0; i < brackets.length; i++) {
      const lo = brackets[i][0], hi = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * brackets[i][1];
    }
    return tax;
  }

  /* Federal tax on taxable income, some of it long-term gains and qualified dividends (`favored`). Those sit on top of everything
     else and are taxed at 0%, 15% or 20%, by where they land in taxable income: the IRS's Qualified Dividends and Capital Gain
     Tax Worksheet. They never cost more than the ordinary brackets would. `plain` is the part the brackets tax. */
  function federalIncomeTax(irs: Irs, status: Status, taxable: number, favored: number) {
    const brackets = irs.brackets[status] || irs.brackets.single, [zeroTo, fifteenTo] = irs.ltcg[status] || irs.ltcg.single;
    const gains = clamp(favored, 0, taxable), plain = taxable - gains, b = fedBracketTax(brackets, plain);
    const at0 = Math.min(gains, Math.max(0, zeroTo - plain));
    const at15 = Math.min(gains - at0, Math.max(0, fifteenTo - Math.max(plain, zeroTo)));
    const gainsTax = Math.min(at15 * 0.15 + (gains - at0 - at15) * 0.20, fedBracketTax(brackets, taxable).tax - b.tax);
    return { tax: b.tax + gainsTax, marginal: b.marginal, plain, gains, gainsTax };
  }
  /* The net investment income tax. Its thresholds aren't indexed, so `deflate` turns them into today's dollars for a future year. */
  function investmentTax(status: Status, income: number, agi: number, deflate = 1) {
    return C.NIIT.rate * Math.max(0, Math.min(income, agi - (C.NIIT.start[status] || C.NIIT.start.single) * deflate));
  }
  /* This year's income from investments outside retirement accounts. Short-term gains (held a year or less) and long-term ones are
     netted against each other first (Schedule D). What's left of a short-term gain is taxed like pay, and of a long-term one at the
     long-term rates. A net loss takes up to $3,000 off other income and the rest carries forward (IRS Topic 409). */
  function investIncome(p: Profile, status: Status, probe?: Probe): InvestIncome {
    const n = (v: unknown) => Number(v) || 0, up = (v: unknown) => Math.max(0, n(v));
    const dividends = up(p.dividendIncome), qualified = Math.min(dividends, up(p.qualifiedDividends));
    const shortAll = n(p.shortGains) + n(probe && probe.short), net = shortAll + n(p.longGains) + n(probe && probe.long);
    const loss = Math.min(C.CAPITAL_LOSS_MAX[status], Math.max(0, -net));
    const short = clamp(shortAll, 0, Math.max(0, net)), long = Math.max(0, net) - short;
    const plain = up(p.interestIncome) + dividends - qualified + short - loss, favored = qualified + long;
    return { plain, long, short, qualified, favored, loss, carry: Math.max(0, -net) - loss, total: plain + favored };
  }

  /* Child tax credit: phases out by $50 per $1,000 of income above $200,000 ($400,000 joint). */
  function childTaxCredit(irs: Irs, kids: unknown, magi: number, status: Status, fedTax: number, earned: number) {
    const n = Math.max(0, Math.round(Number(kids) || 0));
    if (!n || !irs.ctc) return { credit: 0, nonRefundable: 0, refundable: 0 };
    const start = status === "mfj" ? 400000 : 200000;
    const full = Math.max(0, n * irs.ctc - Math.ceil(Math.max(0, magi - start) / 1000) * 50);
    const nonRefundable = Math.min(full, Math.max(0, fedTax));
    const refundable = Math.min(full - nonRefundable, n * irs.ctcRefundable, 0.15 * Math.max(0, earned - 2500));
    return { credit: nonRefundable + refundable, nonRefundable, refundable };
  }

  /* Federal tax on retirement income in today's dollars, using the active year's brackets, which the IRS indexes
     for inflation each year. Social Security is taxed by the provisional-income rules (IRS Pub. 915): up to 50%
     above $25,000 ($32,000 joint) and up to 85% above $34,000 ($44,000 joint). Those thresholds are set by
     law and never indexed, so `yearsAhead` years from now they're worth less in today's dollars, and more of the
     benefit is taxed; Cairn shrinks them by inflation (C.INFLATION_PCT). The senior deduction counts in years
     through 2028. `gains` are long-term gains on what's sold from a brokerage account: they count as income for all of this, and
     are taxed at the long-term rates. `marginal` is the federal tax on $1,000 more of pre-tax withdrawals, which includes the extra
     Social Security it makes taxable; `bracket` is the bracket rate alone. */
  function federalRetirementTax(o: RetirementTaxInput) {
    const irs = C.getActiveIrs();
    const status = o.status;
    const ord = Math.max(0, o.ordinary);
    const ss = Math.max(0, o.ss);
    const gains = Math.max(0, o.gains || 0);
    const yearsAhead = Math.max(0, Number(o.yearsAhead) || 0);
    const deflate = Math.pow(1 + (C.INFLATION_PCT || 0) / 100, -yearsAhead);
    // Married filing separately and living together: no base amount, so up to 85% is taxed from the first dollar.
    const b1 = (status === "mfj" ? 32000 : status === "mfs" ? 0 : 25000) * deflate;
    const b2 = (status === "mfj" ? 44000 : status === "mfs" ? 0 : 34000) * deflate;
    const add = status === "mfj" || status === "mfs" ? irs.addlStd65.married : irs.addlStd65.unmarried;
    const std = (irs.stdDeduction[status] || irs.stdDeduction.single) + add * (o.over65 || 0);
    const calYear = irs.year + Math.round(yearsAhead);
    const taxFor = (ordinary: number): RetirementTax => {
      const prov = ordinary + gains + ss * 0.5;
      let taxableSS = 0;
      if (prov > b2) taxableSS = Math.min(0.85 * ss, 0.85 * (prov - b2) + Math.min(0.5 * ss, 0.5 * (b2 - b1)));
      else if (prov > b1) taxableSS = Math.min(0.5 * ss, 0.5 * (prov - b1));
      const agi = ordinary + gains + taxableSS;
      const senior = seniorDeduction(status, o.over65 || 0, agi, calYear, deflate);
      const taxable = Math.max(0, agi - std - senior);
      const r = federalIncomeTax(irs, status, taxable, gains), niit = investmentTax(status, gains, agi, deflate);
      return { tax: r.tax + niit, bracket: r.marginal, taxableSS, agi, std, senior, taxable, gainsTax: r.gainsTax, niit };
    };
    const out = taxFor(ord);
    out.marginal = o.withMarginal ? Math.max(0, (taxFor(ord + 1000).tax - out.tax) / 1000) : out.bracket;
    return out;
  }

  /* ---------- State income tax ---------- */
  // How much federally taxable Social Security a state taxes. Kiplinger, Aug 12, 2026, and the state pages named in states.ts.
  function stateTaxableSS(rule: string | undefined, fedTaxableSS: number, benefit: number, agi: number, married: boolean, ages: number[], cap: number) {
    if (!rule || !(fedTaxableSS > 0)) return 0;
    switch (rule) {
      // Untaxed from 65, and before that under an income limit. Past it, untaxed up to the limit on all retirement income.
      case "CO": return Math.min.apply(null, ages) >= 65 || agi <= (married ? 95000 : 75000) ? 0 : Math.max(0, fedTaxableSS - cap);
      case "CT": return agi < (married ? 100000 : 75000) ? 0 : Math.min(fedTaxableSS, 0.25 * benefit);
      case "MN": {
        const thr = married ? 108320 : 84490;
        if (agi <= thr) return 0;
        const kept = Math.max(0, 1 - 0.1 * Math.ceil((agi - thr) / 4000));
        return fedTaxableSS * (1 - kept);
      }
      case "NM": return agi <= (married ? 150000 : 100000) ? 0 : fedTaxableSS;
      // Each person's own share is untaxed once they're 67. Split evenly between those old enough to claim.
      case "RI": { const old = ages.filter((a) => a >= 67).length, claim = Math.max(1, ages.filter((a) => a >= 62).length); return agi > (married ? 133750 : 107000) ? fedTaxableSS : fedTaxableSS * (1 - old / claim); }
      case "VT": {
        const lo = married ? 80000 : 65000, hi = married ? 95000 : 80000;
        if (agi <= lo) return 0;
        if (agi >= hi) return fedTaxableSS;
        return fedTaxableSS * (agi - lo) / (hi - lo);
      }
      default: return fedTaxableSS; // MT, UT
    }
  }

  /* Retirement income a state leaves untaxed. ages: [you, partner] at that point. */
  function stateRetirementExclusion(st: StateRule, o: RetirementIncome) {
    const ret = st.ret;
    const pre = Math.max(0, o.preTax) + (ret && ret.any ? o.gains : 0), pen = Math.max(0, o.pension);
    if (!ret) return { amount: 0, label: "" };
    const ages = o.ages.filter((a) => a > 0);
    const oldest = Math.max.apply(null, ages);
    if (ret.exempt && oldest >= (ret.minAge || 0)) return { amount: pre + pen, label: "Retirement income is exempt" + (ret.minAge ? " at " + ret.minAge + " and older" : "") };
    let amount = 0;
    let label = "";
    const pensionFree = ret.pensionExempt ? pen : 0;
    if (ret.excl) {
      let cap = 0;
      if (ret.under && o.agi > ret.under[o.married ? 1 : 0]) cap = 0;
      else if (ret.njTest) {
        if (oldest >= 62) {
          const full = o.married ? 100000 : 75000;
          const f = o.agi <= 100000 ? 1 : o.agi <= 125000 ? 0.5 : o.agi <= 150000 ? 0.25 : 0;
          cap = full * f;
        }
      } else {
        ages.forEach((a) => {
          let best = 0;
          ret.excl!.forEach(([minAge, amt]) => { if (a >= minAge) best = Math.max(best, amt); });
          cap += best;
        });
        if (ret.vaTest) cap = Math.max(0, cap - Math.max(0, o.agi - o.ssTaxable - (o.married ? 75000 : 50000)));
        if (ret.lessSS) cap = Math.max(0, cap - (ret.lessSS === "all" ? o.ss : o.ssTaxable));
      }
      const base = (ret.k401Only ? pre * o.k401Share : pre) + (pen - pensionFree);
      amount = Math.min(base, cap);
      if (cap > 0) label = "Excludes up to " + C.fmtMoney(cap) + " of retirement income";
    }
    amount += pensionFree;
    if (pensionFree > 0) label = (label ? label + "; " : "") + "pension untaxed";
    return { amount, label };
  }

  /* Tax for one state. Working years: o.wages, o.wageList, o.k401, o.hsa. Retirement: o.retire set. Both: o.invest, income from
     investments outside retirement accounts, which most states tax like pay and some tax less when it's a long-term gain.
     Common: o.status, o.kids, o.fedAgi, o.fedTax, o.fedStd, o.year. Returns tax, marginal rate and the steps. */
  function computeStateTax(code: string, o: StateTaxInput) {
    const st = C.STATE_TAX && C.STATE_TAX[code];
    if (!st) return null;
    const married = o.status === "mfj";
    const idx = married ? 1 : 0;
    const kids = Math.max(0, Math.round(Number(o.kids) || 0));
    const notes = (st.notes || []).slice();
    const out: StateTax = { code, name: st.n, type: st.t, tax: 0, marginal: 0, income: 0, deductions: 0, credits: 0, taxable: 0, exclusion: 0, exclusionLabel: "", ssTaxed: 0, invested: 0, payroll: 0, payrollName: "", notes, brackets: null };

    if (!o.retire && st.payroll) {
      const cap = st.payroll.cap === "ss" ? C.getActiveIrs().ssWageBase : st.payroll.cap;
      out.payroll = (o.wageList || [o.wages!]).reduce((sum, w) => sum + Math.min(Math.max(0, w), cap) * st.payroll!.rate, 0);
      out.payrollName = st.payroll.name;
    }
    if (st.t === "none") return out;

    const brackets = (o.year === 2027 && st.y2027) ? st.y2027 : (married && st.j ? st.j : st.s!);
    out.brackets = brackets;

    const rule = st.gains || {}, iv = o.invest;
    const free = Math.min(rule.free || 0, rule.freeCap ? rule.freeCap * Math.max(0, o.fedAgi - o.fedStd) : Infinity);
    const long = !iv || rule.none ? 0 : Math.max(0, iv.long * (1 - (rule.off || 0)) - free);
    // Where a loss can't come off pay, it can still come off interest and dividends in some states, up to a limit.
    const loss = !iv || !iv.loss ? 0 : st.noLoss ? 0 : st.lossOn ? Math.min(st.lossOn, iv.loss + iv.carry, iv.plain + iv.loss + iv.qualified) : iv.loss;
    out.invested = iv ? iv.plain + iv.loss - loss + iv.qualified * (1 - (rule.dividends || 0)) + long - (rule.none ? iv.short : 0) : 0;

    const core = (bump: number) => {
      let income, excl = { amount: 0, label: "" }, ssTaxed = 0;
      if (o.retire) {
        const r = o.retire;
        const pre = r.preTax + bump;
        excl = stateRetirementExclusion(st, { preTax: pre, pension: r.pension, gains: long, ages: r.ages, married, agi: o.fedAgi + bump, k401Share: r.k401Share, ss: r.ss, ssTaxable: r.ssFedTaxable });
        ssTaxed = stateTaxableSS(st.ss, r.ssFedTaxable, r.ss, o.fedAgi + bump, married, r.ages.filter((a) => a > 0), 20000 * r.ages.filter((a) => a >= 55).length);
        income = Math.max(0, pre + r.pension + out.invested - excl.amount + ssTaxed);
      } else {
        income = Math.max(0, o.wages! + bump + out.invested - (st.no401k ? 0 : o.k401!) - (st.noHsa ? 0 : o.hsa!));
      }
      // Standard deduction
      let sd = 0;
      if (st.sd === "fed") sd = o.fedStd + (st.senior ? o.fedSenior || 0 : 0);
      else if (Array.isArray(st.sd)) sd = st.sd[idx];
      if (st.sdFade) {
        const [from, to] = st.sdFade[idx], by = st.sdFadeFed ? o.fedAgi + bump : income;
        if (by > from) sd *= Math.max(0, (to - by) / (to - from));
      }
      // Exemptions
      let ex = st.ex || [0, 0, 0];
      let personal = married ? ex[1] : ex[0];
      let deps = kids * (ex[2] || 0);
      if (st.ohioEx) {
        const per = income <= 40000 ? 2400 : income <= 80000 ? 2150 : income <= 500000 ? 1900 : 0;
        personal = per * (married ? 2 : 1); deps = per * kids;
      }
      if (st.exOff && income > st.exOff[idx]) { personal = 0; deps = 0; }
      if (st.exFade) {
        const [from, to] = st.exFade[idx];
        if (income > from) { const f = Math.max(0, (to - income) / (to - from)); personal *= f; deps *= f; }
      }
      if (st.exSteps) {
        const agi = o.fedAgi + bump;
        const step = st.exSteps[idx].find((x) => agi <= x[0]);
        const f = step ? step[1] : 0;
        personal *= f; deps *= f;
      }
      if (st.allFade) {
        const [from, to] = st.allFade;
        if (income > from) { const f = Math.max(0, (to - income) / (to - from)); personal *= f; deps *= f; sd *= f; }
      }
      let deductCredits = 0, deduction = sd;
      if (st.exCredit) deductCredits += personal + deps;
      else if (st.depCredit) { deduction += personal; deductCredits += deps; }
      else deduction += personal + deps;
      const fedDed = st.fedDed ? Math.max(0, o.fedTax) : 0;
      const taxable = Math.max(0, income - deduction - fedDed);
      let tax = startBracketTax(brackets, taxable);
      if (long > 0 && (rule.rates || rule.cap)) {
        // Montana gives long-term gains their own two rates, stacked on other income. Hawaii caps the rate on them.
        const top = Math.min(long, taxable), under = startBracketTax(brackets, taxable - top);
        if (rule.rates) { const low = Math.min(top, Math.max(0, brackets[1][0] - (taxable - top))); tax = under + low * rule.rates[0] + (top - low) * rule.rates[1]; }
        else tax = Math.min(tax, under + top * rule.cap!);
      }
      if (rule.short && iv) tax += Math.min(iv.short, taxable) * rule.short;
      if (st.utahCredit) {
        // The credit base also counts Utah's $2,111 exemption for each dependent (Tax Foundation 2026).
        const credit = Math.max(0, 0.06 * (o.fedStd + kids * st.utahCredit) - 0.013 * Math.max(0, income - (married ? 36426 : 18213)));
        deductCredits += credit;
      }
      tax = Math.max(0, tax - deductCredits);
      if (st.vtMin && o.fedAgi + bump > 150000) tax = Math.max(tax, 0.03 * (o.fedAgi + bump));
      return { tax, income, taxable, deduction: deduction + fedDed, credits: deductCredits, excl, ssTaxed };
    };

    const base = core(0);
    const up = core(1000);
    Object.assign(out, {
      tax: base.tax, income: base.income, taxable: base.taxable, deductions: base.deduction, credits: base.credits,
      exclusion: base.excl.amount, exclusionLabel: base.excl.label, ssTaxed: base.ssTaxed,
      marginal: Math.max(0, (up.tax - base.tax) / 1000)
    });
    return out;
  }

  /* One-line description of a state's income tax, for rows and selects. */
  function stateSummary(code: string, status: Status) {
    const st = C.STATE_TAX && C.STATE_TAX[code];
    if (!st) return "";
    if (st.t === "none") return code === "WA" ? "No tax on wages" : "No income tax";
    const b = status === "mfj" && st.j ? st.j : st.s!;
    const rates = b.map((x) => x[1]).filter((r) => r > 0);
    const pct = (r: number) => (Math.round(r * 10000) / 100) + "%";
    if (st.t === "flat") return "Flat " + pct(rates[rates.length - 1]);
    return pct(rates[0]) + " to " + pct(rates[rates.length - 1]);
  }

  /* The federal help for saving on a lower income, on the first $2,000 each person puts into a retirement account.
     Until 2026 it's the Saver's Credit, a share of the money off your tax. From 2027 it's the Saver's Match, paid into the account:
     half of the money, fading to nothing over a band of income, and a tax credit instead when it comes to under $100 (IRC 25B and 6433). */
  function saverHelp(irs: Irs, status: Status, magi: number, put: number[]): SaverHelp {
    const counted = put.map((v) => Math.min(2000, Math.max(0, v))), { credit, match } = irs.saver;
    if (credit) { const [half, fifth, tenth] = credit[status], rate = magi <= half ? 0.5 : magi <= fifth ? 0.2 : magi <= tenth ? 0.1 : 0; return { rate, credit: rate * counted.reduce((a, v) => a + v, 0), match: 0 }; }
    const [from, to] = match![status], rate = 0.5 * clamp((to - magi) / (to - from), 0, 1);
    return counted.reduce((out, v) => { const m = rate * v; if (m >= 100) out.match += m; else out.credit += m; return out; }, { rate, credit: 0, match: 0 });
  }

  /* Earned income credit (IRC section 32; IRS Publication 596). The credit builds up with earned income,
     holds at its maximum, then shrinks above the phase-out start. When AGI is above the start, it's figured on
     AGI too and the smaller amount counts. Not for married filing separately. Without a qualifying child,
     someone on the return must be 25 to 64. Cairn counts children under 17 (older children who live with you
     can qualify too). Investment income over the year's limit rules the credit out. The IRS table rounds in $50 steps, so
     the exact credit can differ by a few dollars. */
  function earnedIncomeCredit(irs: Irs, status: Status, kids: unknown, earned: number, agi: number, ages: number[], invested = 0) {
    const e = irs.eitc;
    if (!e || invested > e.investLimit || status === "mfs" || !(earned > 0)) return 0;
    const n = Math.min(3, Math.max(0, Math.round(Number(kids) || 0)));
    if (n === 0 && !ages.some((a) => a >= 25 && a < 65)) return 0;
    const start = status === "mfj" ? e.startMfj[n] : e.start[n];
    const at = (x: number) => Math.max(0, Math.min(e.rateIn[n] * x, e.max[n]) - e.rateOut[n] * Math.max(0, x - start));
    let credit = at(earned);
    if (agi > start) credit = Math.min(credit, at(agi));
    return Math.round(credit);
  }

  /* The temporary deduction for people 65 and older, 2025 through 2028 (data.js SENIOR_DEDUCTION). Each
     $6,000 shrinks by 6% of modified AGI above $75,000 ($150,000 joint). `deflate` turns the fixed dollar
     amounts into today's dollars for a future year. */
  /* What itemizing would take off (Schedule A): state and local tax up to the cap, which shrinks above an income limit; mortgage
     interest on up to $750,000 of the loan; and gifts past 0.5% of income. In the 37% bracket the whole list counts for 35 cents on
     the dollar. Left out: medical costs over 7.5% of income, sales tax in place of income tax, and mortgage insurance. */
  function itemizedDeductions(irs: Irs, p: Profile, status: Status, agi: number, stateAndLocal: number, gifts: number): Itemized {
    const half = status === "mfs" ? 0.5 : 1, property = Math.max(0, Number(p.propertyTax) || 0), saltPaid = Math.max(0, stateAndLocal) + property;
    const saltCap = half * Math.max(10000, irs.salt.cap - 0.3 * Math.max(0, agi - irs.salt.from * half)), salt = Math.min(saltPaid, saltCap);
    const loan = (C.state.debts || []).find(isMortgage), owed = loan ? Math.max(0, Number(loan.balance) || 0) : 0;
    const paid = loan ? (Number(loan.minPayment != null ? loan.minPayment : loan.minMonthly) || 0) + Math.max(0, Number(p.mortgageExtraMonthly) || 0) : 0, rate = loan ? Math.max(0, Number(loan.apr) || 0) / 1200 : 0;
    let interest = 0;
    for (let m = 0, left = owed; m < 12 && left > 0; m++) { interest += left * rate; left = Math.min(left, left * (1 + rate) - paid); }
    interest *= owed > 750000 * half ? (750000 * half) / owed : 1;
    const given = Math.max(0, Math.min(gifts, 0.6 * agi) - 0.005 * agi), list = salt + interest + given;
    const brackets = irs.brackets[status] || irs.brackets.single, over = Math.max(0, agi - brackets[brackets.length - 2][0]);
    return { property, saltPaid, saltCap, salt, interest, given, total: list - (2 / 37) * Math.min(list, over) };
  }
  function seniorDeduction(status: Status, people: number, magi: number, calYear: number, deflate?: number) {
    const s = C.SENIOR_DEDUCTION;
    if (!s || status === "mfs" || !(people > 0) || calYear > s.lastYear) return 0;
    const d = deflate || 1;
    const start = (status === "mfj" ? s.start.mfj : s.start.single) * d;
    const each = Math.max(0, s.amount * d - s.rate * Math.max(0, magi - start));
    return people * each;
  }

  /* Working-year taxes. `probe` is for marginal rates only: {wage} adds taxable pay, {k401} adds a pre-tax
     401(k) deferral, {hsa} adds a payroll HSA contribution, {short} and {long} add a gain on something sold; a probe
     returns just the income tax. */
  function computeTaxProfile(profile?: Profile): TaxProfile;
  function computeTaxProfile(profile: Profile | undefined, probe: Probe): ProbeResult;
  function computeTaxProfile(profile?: Profile, probe?: Probe): TaxProfile | ProbeResult {
    const p = profile || C.state.profile;
    const irs = C.getActiveIrs();
    const prWage = probe ? Number(probe.wage) || 0 : 0;
    const prK401 = probe ? Number(probe.k401) || 0 : 0;
    const prHsa = probe ? Number(probe.hsa) || 0 : 0;
    // Other taxable income that isn't pay, such as cashing out an old 401(k): it raises AGI and taxable
    // income but isn't earned income and owes no payroll tax.
    // A pension already being paid (it started at or before your age) is taxable income now too, as is
    // the cash-out above. Income that isn't taxed, such as VA disability pay (38 USC 5301; IRS Pub. 525),
    // only adds to take-home pay.
    const pensionNowAnnual = Number(p.pensionMonthly) > 0 && Number(p.pensionAge) > 0 && Number(p.pensionAge) <= (Number(p.age) || 0) ? Number(p.pensionMonthly) * 12 : 0;
    const taxFreeAnnual = Math.max(0, Number(p.taxFreeMonthly) || 0) * 12;
    const prOther = (probe ? Math.max(0, Number(probe.other) || 0) : 0) + pensionNowAnnual;
    // Married filing separately joins the statuses; it covers your own return only.
    const status = ["mfj", "hoh", "mfs"].indexOf(p.filingStatus) >= 0 ? p.filingStatus : "single";
    // Interest, dividends and gains outside retirement accounts count as income everywhere below. None of it is pay.
    const invest = investIncome(p, status, probe);
    // Couples: your 401(k) and match use your pay; brackets and FICA use the household.
    const yourIncome = Math.max(0, Number(p.income) || 0);
    const partnerIncome = status === "mfj" ? Math.max(0, Number(p.partnerIncome) || 0) : 0;
    const income = yourIncome + partnerIncome;
    const age = clamp(Number(p.age) || 32, 18, 95);
    // A plan counts pay only up to the section 401(a)(17) limit ($360,000 in 2026, $375,000 in 2027) for
    // the match and profit sharing. Your own deferral percentage applies to all of your pay, as in most
    // plans (IRS, "401(k) plans - deferrals and matching when compensation exceeds the annual limit"); v16 capped
    // it too, which only an uncommon plan does.
    const compCap = irs.compLimit || Infinity;
    // The workplace plan type sets the limits (data.js PLAN_TYPES). "k401" names stay for old saves.
    const planType = C.PLAN_TYPES && C.PLAN_TYPES[p.planType] ? p.planType : "401k";
    // A SIMPLE IRA match isn't held to the pay cap (IRS SIMPLE IRA plan FAQs).
    const yourPlanPay = Math.min(yourIncome, planType === "simple" ? Infinity : compCap);


    const isSimple = planType === "simple", isSep = planType === "sep", is457 = planType === "457b";
    const baseLimit = isSimple ? irs.simpleLimit : (isSep || planType === "none") ? 0 : irs.k401LimitUnder50;
    const catchFor = (a: number, simple?: boolean) => a >= 60 && a <= 63 ? (simple ? irs.simpleCatchUp60to63 : irs.k401CatchUp60to63) : (a >= 50 ? (simple ? irs.simpleCatchUp50 : irs.k401CatchUp50) : 0);
    const k401CatchUp = baseLimit > 0 ? catchFor(age, isSimple) : 0;
    const k401Limit = baseLimit + k401CatchUp;
    // Section 415(c) covers 401(k), 403(b), TSP and SEP money; a 457(b) counts employer money inside its own
    // limit; SIMPLE IRA money isn't held to it.
    const k401TotalLimit = is457 ? k401Limit : isSimple ? Infinity : irs.k401TotalLimit + k401CatchUp;
    // The Roth catch-up rule (SECURE 2.0 section 603) covers 401(k), 403(b), governmental 457(b) and TSP
    // catch-ups, not SIMPLE IRAs or SEPs.
    const mandatoryRothCatchUp = !isSimple && !isSep && age >= 50 && yourIncome > irs.rothCatchUpWageThreshold;

    const deferralPct = clamp(Number(p.k401DeferralPct) || 0, 0, 100);
    // Steps are a percent of pay, or dollars you put in when k401MatchInDollars is set ("100% of the first $6,000").
    const stepsInDollars = !!Number(p.k401MatchInDollars);
    const stepCap = (v?: number) => stepsInDollars ? (yourIncome > 0 ? Math.min(100, Math.max(0, Number(v) || 0) / yourIncome * 100) : 0) : clamp(Number(v) || 0, 0, 100);
    const matchPay = stepsInDollars ? yourIncome : yourPlanPay;
    const matchCapPct = stepCap(p.k401MatchCapPct);
    const matchRatePct = clamp(Number(p.k401MatchRatePct) || 0, 0, 500);

    const k401EmployeeAnnual = Math.min(k401Limit, yourIncome * (deferralPct / 100));
    // Employer money and your deferrals up to the base limit share the section 415(c) limit ($72,000 in
    // 2026); catch-up contributions don't count toward it.
    const additionsRoom = is457 ? Math.max(0, baseLimit - Math.min(k401EmployeeAnnual, baseLimit)) : isSimple ? Infinity : Math.max(0, irs.k401TotalLimit - Math.min(k401EmployeeAnnual, baseLimit));
    // Match formula, up to two tiers: e.g. 100% of the first 3% of pay, then 50% of the next 2%.
    const match2RatePct = clamp(Number(p.k401Match2RatePct) || 0, 0, 500);
    const match2CapPct = match2RatePct > 0 ? stepCap(p.k401Match2CapPct) : 0;
    // A few plans have a third tier or a yearly dollar cap on the match. Both are 0 (off) unless entered.
    const match3RatePct = clamp(Number(p.k401Match3RatePct) || 0, 0, 500);
    const match3CapPct = match3RatePct > 0 ? stepCap(p.k401Match3CapPct) : 0;
    const matchMaxDollars = Math.max(0, Number(p.k401MatchMaxDollars) || 0) || Infinity;
    const matchTopPct = matchCapPct + match2CapPct + match3CapPct;
    // The match is paid on the dollars you actually defer, up to the matched percent of capped pay (IRS, "401(k)
    // plans - deferrals and matching when compensation exceeds the annual limit"). So 3% of $420,000, $12,600, is
    // matched in full by a plan that matches up to 4% of the $360,000 it can count.
    // Catch-up money is matched too, unless the plan says it isn't. The law leaves that to the plan (IRS, T.D. 9072).
    const k401MatchedLimit = p.k401MatchCatchUp === "no" ? baseLimit : k401Limit;
    const matchOn = (put: number, pay = matchPay) => {
      const d = Math.min(k401MatchedLimit, put);
      const t1 = Math.min(pay * matchCapPct / 100, d);
      const t2 = Math.min(pay * match2CapPct / 100, d - t1);
      const t3 = Math.min(pay * match3CapPct / 100, d - t1 - t2);
      return Math.min(additionsRoom, matchMaxDollars, (t1 * matchRatePct + t2 * match2RatePct + t3 * match3RatePct) / 100);
    };
    const matchFor = (def: number) => matchOn(yourIncome * def / 100);
    const noMatch = isSep || planType === "none";
    const k401EmployerMatch = noMatch ? 0 : matchFor(deferralPct);
    const k401MaxMatch = noMatch ? 0 : matchFor(matchTopPct);
    // The smallest contribution that gets the whole match. Usually the plan's last matched percent; lower when
    // a dollar cap or the yearly limit is reached first (a "50% of everything you put in" match, for example).
    // It goes by the pay the plan can count, so it holds whether the match is worked out on the year or on each paycheck.
    let k401FullMatchPct = matchTopPct;
    if (k401MaxMatch > 0 && (stepsInDollars || matchMaxDollars < Infinity || matchPay * matchTopPct / 100 > k401MatchedLimit)) {
      let lo = 0, hi = matchTopPct;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (matchOn(matchPay * mid / 100) >= k401MaxMatch - 0.005) hi = mid; else lo = mid; }
      k401FullMatchPct = Math.ceil(hi * 10 - 1e-6) / 10;
    }
    const matchGap = Math.max(0, k401MaxMatch - k401EmployerMatch);
    const k401NeedMoreDeferralPct = Math.max(0, k401FullMatchPct - deferralPct);
    // The same match worked out on each paycheck, with no true-up at the end of the year: it stops once pay passes what a
    // plan can count, or once your own money reaches its limit.
    const payMatched = Math.min(matchPay, deferralPct > 0 ? k401MatchedLimit / (deferralPct / 100) : 0);
    const k401MatchByPaycheck = noMatch ? 0 : stepsInDollars || isSimple ? k401EmployerMatch : matchOn(payMatched * deferralPct / 100, payMatched);
    // Employer profit sharing counts toward the same total limit as the match.
    // It counts pay only up to the 401(a)(17) limit, in a SIMPLE IRA too (its 2% nonelective contribution).
    const profitSharing = planType === "none" ? 0 : Math.min(Math.max(0, additionsRoom - k401EmployerMatch), Math.min(yourIncome, compCap) * (clamp(Number(p.profitSharingPct) || 0, 0, 25) / 100));
    // After-tax ("mega backdoor") room exists only in 401(k) and 403(b) plans.
    const megaBackdoorRoom = planType === "401k" || planType === "403b" ? Math.max(0, k401TotalLimit - k401EmployeeAnnual - k401EmployerMatch - profitSharing) : 0;
    // A governmental 457(b) next to a 401(k), 403(b) or TSP has its own full limit and catch-up.
    const k457Limit = irs.k401LimitUnder50 + catchFor(age, false);
    const k457Annual = ["401k", "403b", "tsp"].indexOf(planType) >= 0 ? Math.min(k457Limit, yourIncome * clamp(Number(p.k457DeferralPct) || 0, 0, 100) / 100) : 0;

    const pAge = clamp(Number(p.partnerAge) || age, 18, 95);
    // Your partner's plan type sets their limits the same way yours does. Saves from before v22.7 count as a 401(k).
    const partnerPlanType = C.PLAN_TYPES && C.PLAN_TYPES[p.partnerPlanType] ? p.partnerPlanType : "401k";
    const pSimple = partnerPlanType === "simple", p457 = partnerPlanType === "457b";
    const pDefers = partnerPlanType !== "sep" && partnerPlanType !== "none";
    const pBase = pSimple ? irs.simpleLimit : pDefers ? irs.k401LimitUnder50 : 0;
    const partnerK401Limit = pBase > 0 ? pBase + catchFor(pAge, pSimple) : 0;
    const partnerPlanPay = Math.min(partnerIncome, pSimple ? Infinity : compCap);
    const pDef = clamp(Number(p.partnerDeferralPct) || 0, 0, 100);
    const pCap = clamp(Number(p.partnerMatchCapPct) || 0, 0, 100);
    const pRate = clamp(Number(p.partnerMatchRatePct) || 0, 0, 500);
    const partnerK401Employee = Math.min(partnerK401Limit, partnerIncome * (pDef / 100));
    // The Roth catch-up rule applies to your partner too: above the wage threshold, their catch-up goes in
    // as Roth, so only the base amount lowers taxable pay. Not in a SIMPLE IRA or SEP.
    const partnerMandatoryRoth = pDefers && !pSimple && pAge >= 50 && partnerIncome > irs.rothCatchUpWageThreshold;
    const partnerK401PreTax = Math.min(partnerK401Employee, partnerMandatoryRoth ? pBase : Infinity);
    const partnerK401Roth = partnerK401Employee - partnerK401PreTax;
    // Employer money shares the section 415(c) limit with deferrals up to the base limit; in a 457(b) it counts
    // inside the plan's own limit; a SIMPLE IRA isn't held to either.
    const pAdditionsRoom = p457 ? Math.max(0, pBase - Math.min(partnerK401Employee, pBase)) : pSimple ? Infinity : Math.max(0, irs.k401TotalLimit - Math.min(partnerK401Employee, pBase));
    // A second match tier for the partner too.
    const p2Rate = clamp(Number(p.partnerMatch2RatePct) || 0, 0, 500);
    const p2Cap = p2Rate > 0 ? clamp(Number(p.partnerMatch2CapPct) || 0, 0, 100) : 0;
    const partnerMatchFor = (def: number) => {
      if (!pDefers) return 0;
      const d = Math.min(partnerK401Limit, partnerIncome * def / 100);
      const t1 = Math.min(partnerPlanPay * pCap / 100, d);
      const t2 = Math.min(partnerPlanPay * p2Cap / 100, d - t1);
      return Math.min(pAdditionsRoom, (t1 * pRate + t2 * p2Rate) / 100);
    };
    const partnerMatch = partnerMatchFor(pDef);
    const partnerMaxMatch = partnerMatchFor(pCap + p2Cap);
    // Their employer's money on top of the match (profit sharing, the TSP's automatic 1%, or a SEP's whole
    // contribution, up to 25% of pay), counted the way yours is.
    const partnerProfitSharing = partnerPlanType === "none" ? 0 : Math.min(Math.max(0, pAdditionsRoom - partnerMatch), Math.min(partnerIncome, compCap) * (clamp(Number(p.partnerProfitSharingPct) || 0, 0, 25) / 100));

    const iraBase = irs.iraLimitUnder50 + (age >= 50 ? irs.iraCatchUp50 : 0);
    const hsaBase = p.hsaType === "family" ? irs.hsaFamily : (p.hsaType === "individual" ? irs.hsaIndividual : 0);
    const hsaLimit = hsaBase > 0 ? hsaBase + (age >= 55 ? irs.hsaCatchUp55 : 0) : 0;
    const hsaEligible = p.hsaType === "individual" || p.hsaType === "family";
    const hsaAnnual = Math.max(0, Number(p.hsaAnnualContrib) || 0);
    const hsaGap = hsaEligible ? Math.max(0, hsaLimit - hsaAnnual) : 0;

    // Standard deduction plus the extra amount for each person 65 or older on the return ($2,050 single
    // or head of household, $1,650 married, in 2026).
    const married = status === "mfj" || status === "mfs";
    const over65 = (age >= 65 ? 1 : 0) + (status === "mfj" && pAge >= 65 ? 1 : 0);
    const stdDeduction = (irs.stdDeduction[status] || irs.stdDeduction.single) + (married ? irs.addlStd65.married : irs.addlStd65.unmarried) * over65;
    const hsaIn = hsaEligible ? Math.min(hsaLimit, hsaAnnual) : 0;
    // Roth 401(k) contributions don't lower taxable income. From 2026, catch-up contributions for
    // anyone whose pay was over the Roth catch-up threshold must go in as Roth (SECURE 2.0 section 603), so only
    // the base amount can be pre-tax. Cairn uses this year's pay for last year's.
    const k401RothContribShare = clamp(Number(p.k401ContribRothPct) || 0, 0, 100) / 100;
    const k401PreTaxYou = Math.min(k401EmployeeAnnual * (1 - k401RothContribShare), mandatoryRothCatchUp ? baseLimit : Infinity);
    const k401RothYou = k401EmployeeAnnual - k401PreTaxYou;
    const k457PreTax = Math.min(k457Annual * (1 - k401RothContribShare), mandatoryRothCatchUp ? irs.k401LimitUnder50 : Infinity);
    const k457Roth = k457Annual - k457PreTax;
    // HSA money taken out of pay skips Social Security and Medicare tax too (a cafeteria plan, section 125).
    // Cairn assumes payroll contributions, up to each person's wages.
    const pHsaOwn = status === "mfj" && p.partnerHsaType === "individual" && p.hsaType !== "family";
    const partnerHsaLimit = pHsaOwn ? irs.hsaIndividual + (pAge >= 55 ? irs.hsaCatchUp55 : 0) : 0;
    const partnerHsaIn = pHsaOwn ? Math.min(partnerHsaLimit, Math.max(0, Number(p.partnerHsaAnnualContrib) || 0)) : 0;
    const hsaPayrollYou = Math.min(hsaIn, yourIncome);
    const hsaPayrollPartner = Math.min(partnerHsaIn, partnerIncome);
    // Health insurance taken from pay comes out before income tax, Social Security and Medicare too (section 125). It's one amount for
    // the household, so it lowers your pay first and then your partner's.
    const healthPay = Math.max(0, Number(p.healthPremiumMonthly) || 0) * 12;
    const healthYou = Math.min(healthPay, Math.max(0, yourIncome - hsaPayrollYou)), healthPartner = Math.min(healthPay - healthYou, Math.max(0, partnerIncome - hsaPayrollPartner)), healthPremium = healthYou + healthPartner;
    // Taxable wages (Form W-2 box 1): pay less pre-tax 401(k) and payroll HSA money.
    const wagesTaxYou = Math.max(0, yourIncome - k401PreTaxYou - k457PreTax - hsaPayrollYou - healthYou);
    const wagesTaxPartner = Math.max(0, partnerIncome - partnerK401PreTax - hsaPayrollPartner - healthPartner);

    // A 457(b) isn't workplace coverage for the IRA deduction (26 USC 219(g)(5)); a pension you already
    // receive isn't either, only one you're earning.
    const youCovered = (!is457 && (k401EmployeeAnnual > 0 || k401EmployerMatch > 0 || profitSharing > 0)) || (Number(p.pensionMonthly) > 0 && !pensionNowAnnual);
    const partnerCovered = status === "mfj" && !p457 && (partnerK401Employee > 0 || partnerMatch > 0 || partnerProfitSharing > 0);
    const po = irs.iraDeductPhaseOut;
    const iraRange = status === "mfs" ? (youCovered || partnerCovered ? po.mfs : null)
      : status === "mfj" ? (youCovered ? po.mfj : partnerCovered ? po.spouseCovered : null)
      : (youCovered ? po.single : null);
    // Self-employment income. SE tax is 15.3% of 92.35% of net profit (Social Security part only up to the
    // wage base left after your wages), half of it is deductible, and a SEP IRA or solo 401(k) is deductible
    // up to its limit (IRS Pub. 560). The partner's own HSA and IRA count too.
    // No SE tax when net earnings are under $400 (Schedule SE), and the wage base left uses Social Security
    // wages, which leave out payroll HSA money.
    const seNet = Math.max(0, Number(p.seIncome) || 0);
    const seEarnings = seNet * 0.9235;
    const seOwes = seEarnings >= 400;
    const ssWagesYou = Math.min(irs.ssWageBase, Math.max(0, yourIncome - hsaPayrollYou - healthYou));
    const ssWagesPartner = Math.min(irs.ssWageBase, Math.max(0, partnerIncome - hsaPayrollPartner - healthPartner));
    const seSS = seOwes ? Math.min(seEarnings, Math.max(0, irs.ssWageBase - ssWagesYou)) * 0.124 : 0;
    const seMed = seOwes ? seEarnings * 0.029 : 0;
    const halfSe = (seSS + seMed) / 2;
    const seBase = Math.max(0, seNet - halfSe);
    const seEmployerMax = 0.20 * seBase;
    const seType = seNet > 0 && (p.seRetireType === "sep" || p.seRetireType === "solo") ? p.seRetireType : "none";
    // A solo 401(k) shares the deferral limit with a 401(k), 403(b), TSP or SIMPLE at work, not a 457(b).
    const seDeferRoom = Math.max(0, irs.k401LimitUnder50 + catchFor(age, false) - (is457 || isSep ? 0 : k401EmployeeAnnual));
    const seRetireMax = seType === "sep" ? Math.min(seEmployerMax, irs.k401TotalLimit)
      : seType === "solo" ? Math.min(seBase, Math.min(seDeferRoom, seBase) + seEmployerMax, irs.k401TotalLimit + catchFor(age, false)) : 0;
    const seRetireDed = Math.min(Math.max(0, Number(p.seRetireContrib) || 0), seRetireMax);
    // IRA contributions can't exceed taxable compensation: wages in box 1 plus net self-employment earnings
    // after half of SE tax and the plan deduction. On a joint return the couple's compensation covers both IRAs
    // (IRS Pub. 590-A).
    const compYou = wagesTaxYou + Math.max(0, seNet - halfSe - seRetireDed);
    const compHousehold = compYou + (status === "mfj" ? wagesTaxPartner : 0);
    const iraLimit = Math.min(iraBase, status === "mfj" ? compHousehold : compYou);
    const iraContrib = Math.min(iraLimit, Math.max(0, Number(p.iraAnnualContrib) || 0));
    const iraTraditional = p.iraContribType === "traditional";
    const magiBeforeIra = Math.max(0, income + seNet - k401PreTaxYou - k457PreTax - partnerK401PreTax - hsaIn - partnerHsaIn - healthPremium - halfSe - seRetireDed + invest.total + prWage + prOther - prK401 - prHsa);
    // Inside the phase-out the deduction limit shrinks in proportion, rounded up to the next $10, with a $200 floor (IRS Pub. 590-A, worksheet 1-2).
    const iraDeductLimit = !iraRange || magiBeforeIra <= iraRange[0] ? iraLimit : magiBeforeIra >= iraRange[1] ? 0
      : Math.min(iraLimit, Math.max(200, Math.ceil(iraBase * (iraRange[1] - magiBeforeIra) / (iraRange[1] - iraRange[0]) / 10) * 10));
    const iraDeductShare = iraContrib > 0 ? Math.min(iraContrib, iraDeductLimit) / iraContrib : (iraLimit > 0 ? iraDeductLimit / iraLimit : 1);
    const iraDeduction = iraTraditional ? Math.min(iraContrib, iraDeductLimit) : 0;
    // Partner's IRA: their own coverage sets the joint range; if only you are covered, the spouse range applies.
    const partnerIraBase = status === "mfj" ? irs.iraLimitUnder50 + (pAge >= 50 ? irs.iraCatchUp50 : 0) : 0;
    const partnerIraLimit = Math.min(partnerIraBase, Math.max(0, compHousehold - iraContrib));
    const partnerIraContrib = Math.min(partnerIraLimit, Math.max(0, Number(p.partnerIraAnnualContrib) || 0));
    const partnerIraTraditional = p.partnerIraContribType === "traditional";
    const pRange = status !== "mfj" ? null : partnerCovered ? po.mfj : youCovered ? po.spouseCovered : null;
    const partnerIraDeductLimit = !pRange || magiBeforeIra <= pRange[0] ? partnerIraLimit : magiBeforeIra >= pRange[1] ? 0
      : Math.min(partnerIraLimit, Math.max(200, Math.ceil(partnerIraBase * (pRange[1] - magiBeforeIra) / (pRange[1] - pRange[0]) / 10) * 10));
    const partnerIraDeduction = partnerIraTraditional ? Math.min(partnerIraContrib, partnerIraDeductLimit) : 0;
    const k401In = k401PreTaxYou + k457PreTax + partnerK401PreTax;
    const preTaxShelter = k401In + hsaIn + iraDeduction + partnerHsaIn + partnerIraDeduction;
    // Adjusted gross income, which is also the modified AGI the phase-outs use.
    const magiEst = Math.max(0, magiBeforeIra - iraDeduction - partnerIraDeduction);
    const favored = invest.favored;   // long-term gains and qualified dividends
    // The senior deduction (2025 to 2028) comes before the business income deduction.
    const seniorDed = seniorDeduction(status, over65, magiEst, irs.year, 1);
    const kids = Math.max(0, Math.round(Number(p.kids) || 0));
    // Credits use earned income as the IRS defines it: taxable wages plus net SE earnings after half of SE tax.
    const earned = Math.max(0, wagesTaxYou + wagesTaxPartner + prWage - prK401 - prHsa) + seBase;
    // Qualified business income deduction (section 199A): 20% of business income, up to 20% of taxable income without
    // long-term gains and qualified dividends.
    // Above the threshold it phases out over the next $75,000 ($150,000 joint) instead of dropping to zero.
    // How fast depends on the type of business and its wages, which Cairn doesn't know, so it uses the smallest
    // result: a service business with no employees, where the income counted and then the deduction each shrink
    // by the share of the range used (Form 8995-A). From 2026 it's at least $400 when the income counted is
    // $1,000 or more ($415 and $1,030 in 2027), for a business you actively run.
    const qbi = Math.max(0, seNet - halfSe - seRetireDed);
    const qbiThreshold = (irs.qbiThreshold || {})[status] || Infinity;
    const qbiRange = (irs.qbiRange || {})[status] || 0;
    const brackets = irs.brackets[status] || irs.brackets.single;
    const niit = investmentTax(status, invest.total, magiEst);
    // What each of you puts into retirement accounts, Roth or not. Money from an employer doesn't count for the Saver's Credit or Match.
    const saver = saverHelp(irs, status, magiEst, [k401EmployeeAnnual + k457Annual + iraContrib + (seType === "solo" ? Math.min(seRetireDed, seDeferRoom) : 0), ...(status === "mfj" ? [partnerK401Employee + partnerIraContrib] : [])]);
    // Federal tax with a given deduction taken off, standard or itemized.
    const federal = (deduction: number) => {
      const taxableBeforeQbi = Math.max(0, magiEst - deduction - seniorDed);
      const qbiOver = Math.max(0, taxableBeforeQbi - qbiThreshold);
      const qbiKeep = qbiOver <= 0 ? 1 : qbiRange > 0 ? Math.max(0, 1 - qbiOver / qbiRange) : 0;
      let qbiDeduction = qbi > 0 ? Math.min(0.2 * qbi * qbiKeep * qbiKeep, 0.2 * Math.max(0, taxableBeforeQbi - favored)) : 0;
      const qbiMinApplies = !!irs.qbiMin && qbi * qbiKeep >= irs.qbiMin.minQbi && qbiDeduction < irs.qbiMin.amount;
      if (qbiMinApplies) qbiDeduction = irs.qbiMin.amount;
      const qbiPartial = qbi > 0 && qbiOver > 0 && qbiKeep > 0;
      const qbiLimited = qbi > 0 && qbiKeep <= 0;
      const taxableAll = Math.max(0, taxableBeforeQbi - qbiDeduction);

      const fb = federalIncomeTax(irs, status, taxableAll, favored);
      // What the brackets tax. Long-term gains and qualified dividends sit on top of it, in gainsTaxed.
      const taxableIncome = fb.plain;
      const fedTaxBeforeCredits = fb.tax;
      const marginalRate = fb.marginal;
      // The Saver's Credit comes off first and can't go below zero. The small amounts paid as a credit from 2027 can.
      const saversCredit = irs.saver.credit ? Math.min(saver.credit, Math.max(0, fedTaxBeforeCredits)) : saver.credit;
      const ctc = childTaxCredit(irs, kids, magiEst, status, fedTaxBeforeCredits - (irs.saver.credit ? saversCredit : 0), earned);
      const eitc = earnedIncomeCredit(irs, status, kids, earned, magiEst, status === "mfj" ? [age, pAge] : [age], invest.total + invest.loss);
      const fedTax = fedTaxBeforeCredits - saversCredit - ctc.credit - eitc + niit; // negative when refundable credits exceed the tax
      return { deduction, taxableBeforeQbi, qbiDeduction, qbiMinApplies, qbiPartial, qbiLimited, taxableAll, fb, taxableIncome, fedTaxBeforeCredits, marginalRate, saversCredit, ctc, eitc, fedTax };
    };
    // Cash gifts come off on top of the standard deduction from 2026, up to $1,000, or $2,000 on a joint return.
    const gifts = Math.max(0, Number(p.charityYearly) || 0), giftsOnTop = Math.min(gifts, status === "mfj" ? 2000 : 1000);
    const standard = federal(stdDeduction + giftsOnTop);

    // State and local income tax. With no state picked, Cairn keeps the old 4.5% placeholder and says so.
    // Some states' cities tax pay alone.
    const stateCode = C.STATE_TAX && C.STATE_TAX[p.stateCode] ? p.stateCode : "";
    const localPct = clamp(Number(p.localTaxPct) || 0, 0, 6);
    const stateAndLocal = (fed: typeof standard) => {
      const state = !stateCode ? null : computeStateTax(stateCode, {
        year: irs.year, status, kids, wages: income + seNet - (stateCode && C.STATE_TAX[stateCode].noPremium ? 0 : healthPremium) - halfSe + prWage + prOther, wageList: [yourIncome, partnerIncome],
        k401: k401In + iraDeduction + partnerIraDeduction + seRetireDed + prK401, hsa: hsaIn + partnerHsaIn + prHsa,
        fedAgi: magiEst, fedTax: Math.max(0, fed.fedTax), fedStd: stdDeduction, fedSenior: seniorDed, invest
      });
      const localBase = !state ? magiEst : Math.max(0, state.income - (C.STATE_TAX[stateCode].localPay ? state.invested : 0));
      return { state, estStateTax: state ? state.tax : fed.taxableAll * 0.045, stateMarginal: state ? state.marginal : 0.045, statePayroll: state ? state.payroll : 0, localTax: localPct > 0 ? localBase * localPct / 100 : 0 };
    };
    // Itemizing is worth it when the list comes to more than the standard deduction. It starts from state tax worked out with the
    // standard one, and the few states that let you deduct federal tax are then worked out again. State returns stay on the
    // state's standard deduction.
    const plain = stateAndLocal(standard);
    const itemized = itemizedDeductions(irs, p, status, magiEst, plain.estStateTax + plain.localTax, gifts);
    const itemizes = itemized.total > standard.deduction, best = itemizes ? federal(itemized.total) : standard;
    const itemizeSaves = standard.fedTax - best.fedTax;
    const { state, estStateTax, stateMarginal, statePayroll, localTax } = itemizes ? stateAndLocal(best) : plain;
    const { taxableBeforeQbi, qbiDeduction, qbiMinApplies, qbiPartial, qbiLimited, taxableAll, fb, taxableIncome, fedTaxBeforeCredits, marginalRate, saversCredit, ctc, eitc, fedTax } = best;
    if (probe) return { fedTax, incomeTax: fedTax + estStateTax + localTax, taxableIncome };

    const allIncome = income + seNet + Math.max(0, invest.total);
    const effectiveRate = allIncome > 0 ? fedTax / allIncome : 0;
    const wageBase = irs.ssWageBase;
    const ssTax = (ssWagesYou + ssWagesPartner) * 0.062;
    // Additional Medicare tax: 0.9% above $200,000 ($250,000 joint, $125,000 separate), wages and SE together.
    const addlMedThreshold = status === "mfj" ? 250000 : status === "mfs" ? 125000 : 200000;
    const medWages = Math.max(0, income - hsaPayrollYou - hsaPayrollPartner - healthPremium);
    const medTax = medWages * 0.0145 + Math.max(0, medWages + (seOwes ? seEarnings : 0) - addlMedThreshold) * 0.009;
    const estFica = ssTax + medTax;
    const seTax = seSS + seMed;

    // Roth 401(k) money also comes out of the paycheck, so take-home pay leaves it out too. Investment income stays in its
    // accounts, so it isn't added, but the tax on it still has to be paid.
    const estTakeHomeAnnual = Math.max(0, income + seNet + pensionNowAnnual + taxFreeAnnual - preTaxShelter - healthPremium - k401RothYou - k457Roth - partnerK401Roth - seRetireDed - fedTax - estFica - seTax - estStateTax - localTax - statePayroll);
    const estTakeHomeMonthly = estTakeHomeAnnual / 12;
    const combinedMarginal = marginalRate + stateMarginal + localPct / 100;
    // What $1,000 more pay or $1,000 more pre-tax saving changes, worked out by running the whole return
    // again. Unlike the bracket rate, this includes credits and deductions that shrink as income rises.
    const totalIncomeTax = fedTax + estStateTax + localTax;
    const fedNextPct = (computeTaxProfile(p, { wage: 1000 }).fedTax - fedTax) / 10;
    const preTaxSavePct = (totalIncomeTax - computeTaxProfile(p, { k401: 1000 }).incomeTax) / 10;

    const phase = irs.rothPhaseOut[status] || irs.rothPhaseOut.single;
    // Roth IRA income limits use AGI with any traditional IRA deduction added back (IRS Pub. 590-A, worksheet 2-1).
    let rothStatus = "Full Direct";
    if (magiBeforeIra >= phase[1]) rothStatus = "Backdoor Roth";
    else if (magiBeforeIra > phase[0]) rothStatus = "Partial Phaseout";

    return {
      yourIncome,
      profitSharing,
      partnerIncome,
      householdIncome: income + seNet,
      hasPartner: partnerIncome > 0,
      partnerK401Employee,
      partnerMatch,
      partnerProfitSharing, partnerPlanType, partnerPlanName: C.PLAN_TYPES ? C.PLAN_TYPES[partnerPlanType].name : "401(k)", partnerK401Limit,
      partnerMaxMatch,
      partnerMatchGap: Math.max(0, partnerMaxMatch - partnerMatch),
      partnerNeedMoreDeferralPct: Math.max(0, pCap + p2Cap - pDef),
      year: irs.year,
      status,
      stdDeduction,
      deduction: best.deduction, itemized, itemizes, itemizeSaves, giftsOnTop: itemizes ? 0 : giftsOnTop,
      over65,
      seniorDed,
      preTaxShelter,
      magiEst,
      taxableIncome,
      invest, gainsTaxed: fb.gains, gainsTax: fb.gainsTax, niit,
      fedTax,
      fedTaxBeforeCredits,
      kids,
      ctc,
      eitc,
      saver, saversCredit,
      earned,
      wageBase,
      stateCode,
      stateName: state ? state.name : "",
      state,
      stateMarginalPct: stateMarginal * 100,
      localPct,
      localTax,
      statePayroll,
      combinedMarginalPct: combinedMarginal * 100,
      fedNextPct,
      preTaxSavePct,
      totalIncomeTax,
      marginalRate: marginalRate * 100,
      marginalPct: marginalRate * 100,
      effectiveRate: effectiveRate * 100,
      effectivePct: effectiveRate * 100,
      estFica,
      hsaPayroll: hsaPayrollYou + hsaPayrollPartner, healthPremium,
      estStateTax,
      estTakeHomeAnnual,
      estTakeHomeMonthly,
      k401Limit,
      k401TotalLimit,
      k401CatchUp,
      mandatoryRothCatchUp,
      rothCatchUpWageThreshold: irs.rothCatchUpWageThreshold,
      compLimit: compCap,
      planPayCapped: yourIncome > compCap || partnerIncome > compCap,
      k401EmployeeAnnual,
      k401EmployerMatch,
      k401MaxMatch,
      planType, planName: C.planName ? C.planName(p) : "401(k)", k457Annual, k457PreTax, k457Roth, k457Limit, pensionNowAnnual, taxFreeAnnual,
      matchGap,
      k401NeedMoreDeferralPct,
      k401FullMatchPct,
      k401MatchedLimit,
      k401MatchByPaycheck,
      megaBackdoorRoom,
      iraLimit,
      iraBase,
      rothStatus,
      rothPhaseOut: phase,
      proRataWarning: preTaxIraYou(p) > 0 && rothStatus !== "Full Direct",
      seNet, seEarnings, seOwes, seTax, halfSe, seType, seRetireMax, seRetireDed, seBase, qbi, qbiDeduction, qbiLimited, qbiPartial, qbiMinApplies, qbiThreshold, qbiRange, taxableBeforeQbi, addlMedThreshold,
      partnerIraLimit, partnerIraContrib, partnerIraTraditional, partnerIraDeduction, partnerIraDeductLimit, partnerHsaIn, partnerHsaLimit, pHsaOwn,
      // Money going into investments beyond your 401(k), IRA and HSA: partner IRA and HSA, SEP or solo 401(k).
      extraContrib: partnerIraContrib + partnerHsaIn + seRetireDed,
      householdGross: income + seNet,
      k401PreTaxYou, k401RothYou, k401RothContribShare, partnerK401PreTax, partnerK401Roth, partnerMandatoryRoth, iraContrib, iraTraditional, iraDeduction, iraDeductShare, iraDeductLimit, iraRange, youCovered, partnerCovered, magiBeforeIra,
      hsaIn,
      hsaLimit,
      hsaEligible,
      hsaGap,
      brackets
    };
  }

  /* Income tax saved by putting `probe` more into a payroll HSA ({hsa}) or a pre-tax 401(k) ({k401}). */
  function taxSavedBy(p: Profile, tax: TaxProfile, probe?: Probe) {
    return Math.max(0, tax.totalIncomeTax - computeTaxProfile(p, probe!).incomeTax);
  }

  /* The income tax added by selling something at a gain this year, by whether it was held a year or less or longer. */
  function gainsCost(p: Profile, amount: number) {
    const now = computeTaxProfile(p).totalIncomeTax, more = (probe: Probe) => Math.max(0, computeTaxProfile(p, probe).incomeTax - now);
    return { amount, short: more({ short: amount }), long: more({ long: amount }) };
  }

  /* The most in long-term gains that could be taken this year without adding to federal tax. The 0% rate sets it, along with any part
     of the deduction that's going unused, and so do credits that shrink or stop as income rises, such as the earned income credit. */
  function gainsRoom(p: Profile) {
    const now = computeTaxProfile(p).fedTax, free = (long: number) => computeTaxProfile(p, { long }).fedTax - now < 1;
    let lo = 0, hi = 200000;   // past the 0% rate for a couple with every deduction
    if (!free(100)) return 0;
    while (hi - lo > 10) { const mid = (lo + hi) / 2; if (free(mid)) lo = mid; else hi = mid; }
    return Math.floor(lo / 50) * 50;
  }

  /* The federal tax that `interest` on the mortgage saves in a year, `ahead` years from now, in that year's dollars. It counts only
     where the itemized list beats the standard deduction, by as much as it does. Brackets, deductions and the rest of the list are
     taken to rise with prices, except the limit on state and local tax, which goes back to $10,000 in 2030 (IRC 164(b)(7)). */
  function interestSaves(p: Profile, tax: TaxProfile, interest: number, ahead: number) {
    const irs = C.getActiveIrs(), list = tax.itemized, prices = Math.pow(1 + C.INFLATION_PCT / 100, ahead);
    const cap = irs.year + ahead < 2030 ? list.saltCap : Math.min(list.saltCap, tax.status === "mfs" ? 5000 : 10000) / prices;
    const beside = Math.min(list.saltPaid, cap) + list.given, standard = tax.stdDeduction + Math.min(Math.max(0, Number(p.charityYearly) || 0), tax.status === "mfj" ? 2000 : 1000);
    const before = tax.taxableIncome + tax.gainsTaxed + tax.deduction, brackets = irs.brackets[tax.status], over = Math.max(0, tax.magiEst - brackets[brackets.length - 2][0]);
    const owed = (i: number) => { const all = beside + i; return federalIncomeTax(irs, tax.status, Math.max(0, before - Math.max(standard, all - (2 / 37) * Math.min(all, over))), tax.invest.favored).tax; };
    return (owed(0) - owed(interest / prices)) * prices;
  }

  // The model mix's stock share at a given age, so the simulations can follow it year by year.
  function modelStockPct(p: Profile, age: number) {
    const risk = p.risk === "conservative" || p.risk === "growth" ? p.risk : "moderate";
    const yrs = (Number(p.retireAge) || 62) - age;
    let eq = yrs >= 25 ? 85 : yrs >= 0 ? 50 + (35 * yrs) / 25 : 45;
    if (risk === "conservative") eq -= 20;
    else if (risk === "growth") eq += 10;
    return clamp(Math.round(eq), 20, 95);
  }
  /* A calmer mix earns less. Over 1871-2025, U.S. stocks grew about 7.1% a year after inflation and
     10-year Treasuries about 2.3% (compound rates, Shiller's data, the history FIRECalc and cFIREsim use), a
     gap of about 4.8 points. The return the person sets is for the Balanced mix; Conservative holds 20 points less
     stock and Growth 10 more, so their plans earn about 1.0 point less and 0.5 point more. Without this, a
     calmer mix kept the same return with smaller swings, so it showed better odds than history supports. */
  const STOCK_PREMIUM = 0.048;
  const RISK_STOCK_SHIFT = { conservative: -0.20, moderate: 0, growth: 0.10 };
  function planReturn(p: Profile) {
    const set = clamp(Number(p.planReturnPct) || 5.5, 0, 14) / 100;
    const risk = p.risk === "conservative" || p.risk === "growth" ? p.risk : "moderate";
    return Math.max(-0.02, set + RISK_STOCK_SHIFT[risk] * STOCK_PREMIUM);
  }
  /* The plan's return is what the markets earn. Fund fees come out of it every year, so this is what's left: a year multiplies by
     (1 + return) x (1 - fee), as it does in computeFeeDrag. Money whose fee hasn't been said yet counts none until it is. */
  function netReturn(p: Profile) {
    const f = effectiveFee(p), said = !C.state.answered || !!C.state.answered["profile.feePct"];
    return (1 + planReturn(p)) * (1 - clamp(f.pct - (said ? 0 : f.typed * (1 - f.fromFundsShare)), 0, 5) / 100) - 1;
  }
  function computeTargetAllocation(profile?: Profile) {
    const p = profile || C.state.profile;
    const age = clamp(Number(p.age) || 32, 18, 95);
    const risk = p.risk === "conservative" || p.risk === "growth" ? p.risk : "moderate";
    // Cairn's model mix (educational): about 85% stocks when retirement is 25+ years away, easing in a
    // straight line to 50% at retirement and 45% after. Conservative takes 20 points less, Growth 10 more.
    // The "110 minus age" and "100 minus age" rules are gone; they ignored the risk level.
    const eq = modelStockPct(p, age);
    const intlStock = Math.round(eq * 0.3);
    const usStock = eq - intlStock;
    return { risk, usStock, intlStock, stocks: eq, bonds: 100 - eq };
  }

  function getHoldingQuote(h: Holding): PricedHolding {
    const sym = String(h.symbol || "").toUpperCase();
    const live = C.prices[sym];
    const hasLive = !!(live && Number(live.price) > 0);
    // Without a live quote: a price typed by hand, then the purchase price.
    const price = hasLive ? Number(live.price) : Number(h.price) > 0 ? Number(h.price) : (Number(h.avgCost) > 0 ? Number(h.avgCost) : 0);
    const open = hasLive && Number(live.open) > 0 ? Number(live.open) : price;
    const shares = Math.max(0, Number(h.shares) || 0);
    const value = shares * price;
    const cost = shares * (Number(h.avgCost) > 0 ? Number(h.avgCost) : price);
    const dayDelta = hasLive ? shares * (price - open) : 0;
    return {
      symbol: sym,
      shares,
      price,
      open,
      hasLive,
      value,
      cost,
      gain: value - cost,
      gainPct: cost > 0 ? ((value - cost) / cost) * 100 : 0,
      dayDelta,
      dayPct: open > 0 ? ((price - open) / open) * 100 : 0,
      source: hasLive ? (live.source || "Delayed") : Number(h.price) > 0 ? "Typed price" : (Number(h.avgCost) > 0 ? "Cost Basis" : "Pending Quote"),
      name: (live && live.name) || (C.state.symbolMeta[sym] && C.state.symbolMeta[sym].name) || (C.POPULAR_META[sym] && C.POPULAR_META[sym].name) || h.label || sym,
      assetClass: h.cls || classifySymbol(sym, live)
    };
  }

  /* More than one account of a type. Extra 401(k)s count as pre-tax; partner accounts only on a joint return. */
  function extraAccounts(p?: Profile) {
    const joint = (p || C.state.profile).filingStatus === "mfj";
    return (C.state.extraAccounts || []).filter((a) => a && (a.owner !== "partner" || joint));
  }
  function extraSum(p: Profile, type: ExtraAccount["type"], owner?: ExtraAccount["owner"]) {
    return extraAccounts(p).filter((a) => a.type === type && (!owner || a.owner === owner)).reduce((s, a) => s + Math.max(0, Number(a.balance) || 0), 0);
  }
  // Pre-tax IRA money in your name, which the pro-rata rule counts for a backdoor Roth conversion.
  function preTaxIraYou(p?: Profile) {
    p = p || C.state.profile;
    return Math.max(0, Number(p.iraBalance) || 0) + extraSum(p, "trad_ira", "you");
  }

  // Traditional IRA money in the household: yours, extra accounts, and your partner's on a joint return.
  function tradIraHousehold(p?: Profile) {
    p = p || C.state.profile;
    return Math.max(0, Number(p.iraBalance) || 0) + extraSum(p, "trad_ira") + (p.filingStatus === "mfj" ? Math.max(0, Number(p.partnerIraBalance) || 0) : 0);
  }
  function rothIraHousehold(p?: Profile) {
    p = p || C.state.profile;
    return Math.max(0, Number(p.iraRothBalance) || 0) + extraSum(p, "roth_ira") + (p.filingStatus === "mfj" ? Math.max(0, Number(p.partnerIraRothBalance) || 0) : 0);
  }

  /* How many months of essentials the emergency fund aims for. */
  const cushionMonths = (p: Profile) => (p.risk === "conservative" ? 6 : p.risk === "growth" ? 4 : 5);
  /* Cash nothing else has a claim on: what's over the emergency fund, the full cost of each goal, college not saved for yet, and every debt but a mortgage.
     It's part of what you'll live on, so the retirement plan counts it. Nothing is spare until your spending is known. */
  function spareCash(p: Profile, cash: number) {
    const month = Number(p.essentialMonthly) || Number(p.totalMonthly) || 0;
    if (!(month > 0)) return 0;
    const sum = (all: number[]) => all.reduce((a, v) => a + Math.max(0, v || 0), 0);
    const goals = sum((C.state.goals || []).map((g) => Number(g.amount))) + C.computeCollege(p).stillNeeded, debts = sum((C.state.debts || []).filter((d) => !isMortgage(d)).map((d) => Number(d.balance)));
    return Math.max(0, cash - month * cushionMonths(p) - goals - debts);
  }

  /* Cash that's already promised to goals due in the next five years, or with no date: money kept for a house or a car isn't there for a
     lost job. When goals add up to more than the cash there is, some of it is clearly somewhere else, so nothing is taken off. */
  function cashForGoals(cash: number) {
    const kept = (C.state.goals || []).reduce((sum, g) => { const n = C.monthsUntil(g.due); return sum + (n == null || (n >= 0 && n <= 60) ? Math.min(Math.max(0, Number(g.saved) || 0), Math.max(0, Number(g.amount) || 0)) : 0); }, 0);
    return kept <= cash ? kept : 0;
  }

  function computeTotals() {
    const p = C.state.profile;
    const cash = Math.max(0, Number(p.cash) || 0);
    const joint = p.filingStatus === "mfj";
    const k401 = Math.max(0, Number(p.k401Balance) || 0) + Math.max(0, Number(p.k457Balance) || 0) + (joint ? Math.max(0, Number(p.partnerK401Balance) || 0) : 0) + extraSum(p, "k401");
    const ira = Math.max(0, Number(p.iraBalance) || 0) + Math.max(0, Number(p.iraRothBalance) || 0) + extraSum(p, "trad_ira") + extraSum(p, "roth_ira") +
      (joint ? Math.max(0, Number(p.partnerIraBalance) || 0) + Math.max(0, Number(p.partnerIraRothBalance) || 0) : 0);
    const hsa = Math.max(0, Number(p.hsaBalance) || 0) + (joint ? Math.max(0, Number(p.partnerHsaBalance) || 0) : 0);

    let brokerageVal = 0;
    let brokerageTodayDelta = 0;
    let unpricedCount = 0;

    const pricedHoldings = (C.state.holdings || []).map((h) => {
      const q = getHoldingQuote(h);
      brokerageVal += q.value;
      brokerageTodayDelta += q.dayDelta;
      if (!q.hasLive) unpricedCount++;
      return q;
    });

    const brokeragePaid = Math.max(0, Number(p.brokeragePaid) || 0);
    const totalInvestments = k401 + ira + hsa + brokerageVal;
    // The home and a vehicle count toward net worth, at values the person enters.
    const homeValue = Math.max(0, Number(p.homeValue) || 0);
    const vehicleValue = Math.max(0, Number(p.vehicleValue) || 0);
    const college529 = (p.collegeKids || []).reduce((s, k) => s + Math.max(0, Number(k.saved) || 0), 0);
    const grossAssets = cash + totalInvestments + homeValue + vehicleValue + college529;

    let totalDebt = 0;
    let mortgageBalance = 0;
    let highAprDebt = 0;
    let weightedAprSum = 0;
    let monthlyMinDebt = 0;
    (C.state.debts || []).forEach((d) => {
      const bal = Math.max(0, Number(d.balance) || 0);
      const apr = Math.max(0, Number(d.apr) || 0);
      const minP = Math.max(0, Number(d.minPayment != null ? d.minPayment : d.minMonthly) || 0);
      totalDebt += bal;
      // The mortgage is weighed separately (extra principal or invest), not in the pay-first group.
      if (isMortgage(d)) mortgageBalance += bal;
      else if (apr >= 7) highAprDebt += bal;
      weightedAprSum += bal * apr;
      monthlyMinDebt += minP;
    });

    const weightedDebtApr = totalDebt > 0 ? weightedAprSum / totalDebt : 0;
    const netWorth = grossAssets - totalDebt;
    // Goals due within 12 months take the place of v13's Upcoming bills.
    const obligations12m = (C.state.goals || []).reduce((s, g) => {
      const n = C.monthsUntil(g.due);
      return s + (n != null && n <= 12 ? Math.max(0, Number(g.amount) || 0) : 0);
    }, 0);

    const tax = computeTaxProfile(p);
    const annualPlanContrib = Math.max(0, Number(p.planMonthlyContrib) || 0) * 12;
    const totalAnnualSaved =
      tax.k401EmployeeAnnual + tax.k457Annual +
      tax.k401EmployerMatch +
      tax.partnerK401Employee + tax.partnerMatch + tax.partnerProfitSharing + tax.profitSharing +
      Math.max(0, Number(p.iraAnnualContrib) || 0) +
      (tax.hsaEligible ? Math.max(0, Number(p.hsaAnnualContrib) || 0) : 0) +
      tax.extraContrib +
      annualPlanContrib;
    const income = tax.householdIncome;
    const retireRatePct = income > 0 ? (totalAnnualSaved / income) * 100 : 0;
    const monthlySpend = Math.max(0, Number(p.totalMonthly) || 0);
    const monthlySurplus = tax.estTakeHomeMonthly - monthlySpend;
    // Everything saved before take-home pay counts: 401(k) money (pre-tax and Roth), HSA, deductible IRA,
    // a SEP or solo 401(k), employer money, plus what's left after spending.
    const savedFirst = tax.k401EmployeeAnnual + tax.k457Annual + tax.partnerK401Employee + tax.hsaIn + tax.partnerHsaIn + tax.iraDeduction + tax.partnerIraDeduction +
      tax.seRetireDed + tax.k401EmployerMatch + tax.partnerMatch + tax.partnerProfitSharing + tax.profitSharing;
    const savingsRatePct = tax.estTakeHomeAnnual > 0
      ? clamp(((Math.max(0, monthlySurplus) * 12 + savedFirst) / Math.max(1, income + tax.pensionNowAnnual + tax.taxFreeAnnual)) * 100, 0, 85)
      : retireRatePct;

    return {
      cash,
      k401,
      ira,
      hsa,
      brokerageVal,
      brokeragePaid,
      brokerageGain: brokeragePaid > 0 && brokerageVal > 0 ? brokerageVal - brokeragePaid : null,   // null until they say what they paid
      spareCash: spareCash(p, cash),
      brokerageTodayDelta,
      brokerageTodayPct: brokerageVal - brokerageTodayDelta > 0
        ? (brokerageTodayDelta / (brokerageVal - brokerageTodayDelta)) * 100
        : 0,
      unpricedCount,
      pricedHoldings,
      totalInvestments,
      grossAssets,
      homeValue,
      vehicleValue,
      college529,
      mortgageBalance,
      homeEquity: homeValue - mortgageBalance,
      totalDebt,
      highAprDebt,
      weightedDebtApr,
      monthlyMinDebt,
      netWorth,
      obligations12m,
      totalAnnualSaved,
      retireRatePct,
      savingsRatePct,
      monthlySurplus
    };
  }

  /* ---------- What each account holds ---------- */
  // Typical target-date glide path, approximate and not any one fund family's: about 90% stocks until
  // 25 years before the target year, falling in a straight line to about 50% at the target year, then to
  // about 30% seven years later. International is about 40% of the stock share.
  function glideEquity(yearsToTarget: number) {
    if (yearsToTarget >= 25) return 0.90;
    if (yearsToTarget >= 0) return 0.50 + (0.40 * yearsToTarget) / 25;
    return 0.50 - (0.20 * Math.min(7, -yearsToTarget)) / 7;
  }
  function tdfYearForAge(age: number) {
    const birth = new Date().getFullYear() - (Number(age) || 32);
    return Math.round((birth + 65) / 5) * 5;
  }
  function tdfMix(year: number) {
    const e = glideEquity(year - new Date().getFullYear());
    return { us: e * 0.6, intl: e * 0.4, bond: 1 - e, cash: 0, crypto: 0 };
  }
  /* A list of funds the person entered: {name, type, year, pct, er}. Types map to asset classes. */
  const FUND_TYPES: Record<string, Partial<Mix>> = {
    us: { us: 1 }, intl: { intl: 1 }, bond: { bond: 1 }, cash: { cash: 1 },
    balanced: { us: 0.42, intl: 0.18, bond: 0.4 }, company: { us: 1 }
  };
  // A mix typed from a fact sheet ({us, intl, bond, cash} in percent), or null when nothing is typed.
  function typedMix(o: FundRow) {
    const v = (x: AssetClass) => Math.max(0, Number(o[x]) || 0);
    const s = v("us") + v("intl") + v("bond") + v("cash");
    return s > 0 ? { us: v("us") / s, intl: v("intl") / s, bond: v("bond") / s, cash: v("cash") / s, crypto: 0 } : null;
  }
  // A target-date fund: a family Cairn has figures for (tdf.js), else the typed mix, else the typical glide path.
  function targetDateMix(series: string, year: number | string | undefined, o: FundRow, ageYear: number) {
    if (series && C.TDF && C.TDF[series]) return C.tdfFundMix(series, year === "income" ? "income" : (Number(year) || ageYear));
    return typedMix(o) || tdfMix(Number(year) || ageYear);
  }
  function fundsMix(funds: FundRow[], p: Profile, key: AccountKey) {
    const out = { us: 0, intl: 0, bond: 0, cash: 0, crypto: 0 };
    let total = 0, erW = 0, erTotal = 0, company = 0;
    const ageYear = tdfYearForAge(key === "pk401" ? (Number(p.partnerAge) || p.age) : p.age);
    funds.forEach((f) => {
      const w = Math.max(0, Number(f.pct) || 0);
      if (!w) return;
      let m: Partial<Mix> | null = FUND_TYPES[f.type!];
      // "tdf" is a target-date fund from another family; "tdf:vanguard" and the like are families in tdf.js.
      if (/^tdf/.test(String(f.type))) m = targetDateMix(String(f.type).slice(4), f.year, f, ageYear);
      else if (f.type === "balanced") m = typedMix(f) || m;
      if (!m) m = { us: 0.7, intl: 0.1, bond: 0.2 };
      (["us", "intl", "bond", "cash"] as const).forEach((c) => { out[c] += w * (m[c] || 0); });
      if (f.type === "company") company += w;
      if (Number(f.er) > 0) { erW += w; erTotal += w * Number(f.er); }
      total += w;
    });
    if (!total) return null;
    (["us", "intl", "bond", "cash"] as const).forEach((c) => { out[c] /= total; });
    return Object.assign(out, { kind: "funds", label: "Your funds", fundsPctTotal: total, er: erW ? erTotal / erW : null, erCoverage: erW / total, companyShare: company / total });
  }
  const ACCOUNT_NAMES = { k401: "401(k)", pk401: "Partner's 401(k)", ira: "IRA", hsa: "HSA" };
  function accountMix(key: AccountKey): HeldMix {
    const p = C.state.profile;
    const cfg = (p.acctMix && p.acctMix[key]) || {};
    const kind = cfg.kind || "unknown";
    if (kind === "mix") {
      const v = (x: AssetClass) => Math.max(0, Number(cfg[x]) || 0);
      const s = v("us") + v("intl") + v("bond") + v("cash");
      if (s > 0) return { us: v("us") / s, intl: v("intl") / s, bond: v("bond") / s, cash: v("cash") / s, crypto: 0, kind, label: "Your mix" };
    }
    if (kind === "funds") {
      const r = fundsMix(cfg.funds || [], p, key);
      if (r) return r;
    }
    const isPlan = key === "k401" || key === "pk401";
    const ageYear = tdfYearForAge(key === "pk401" ? (Number(p.partnerAge) || p.age) : p.age);
    if (kind === "tdf" && C.TDF && C.TDF[cfg.series!]) {
      const f = C.tdfFundMix(cfg.series!, cfg.year === "income" ? "income" : (Number(cfg.year) || ageYear))!;
      return Object.assign(f, { kind, year: f.key, label: f.fund });
    }
    if (kind === "tdf" && cfg.series === "other" && typedMix(cfg)) {
      const year = Number(cfg.year) || ageYear;
      return Object.assign(typedMix(cfg)!, { kind, year, label: "Target-date " + year + " from its fact sheet" });
    }
    if (kind === "tdf" || ((kind === "unknown" || kind === "mix") && isPlan)) {
      const year = Number(cfg.year) || ageYear;
      return Object.assign(tdfMix(year), { kind: kind === "tdf" ? "tdf" : "assumed", year, label: (kind === "tdf" ? "Target-date " : "Assumed target-date ") + year });
    }
    return { us: 0.7, intl: 0.1, bond: 0.2, cash: 0, crypto: 0, kind: "assumed", label: "Assumed mix" };
  }

  /* What the person holds in the plan's brokerage window, by ticker and value from their statement. Counted
     only while they say the plan has one. Each ticker counts as Cairn classifies it, as in the brokerage. */
  const CLASSES = ["us", "intl", "bond", "cash", "crypto"] as const;
  const emptyMix = () => ({ us: 0, intl: 0, bond: 0, cash: 0, crypto: 0 });
  // Adds a holding's dollars to what it's invested in. A total-world fund is about 60/40.
  function addHolding(out: Mix, symbol: string, cls: string, v: number) {
    const m: Partial<Mix> = cls === "tdf" ? C.tdfTicker(symbol)! : cls === "world" ? { us: 0.6, intl: 0.4 } : (CLASSES as readonly string[]).includes(cls) ? { [cls]: 1 } : { us: 1 };
    CLASSES.forEach((c) => { out[c] += v * (m[c] || 0); });
  }
  function windowHoldings(p: Profile) {
    const list = p.planWindow === "yes" && p.acctMix && p.acctMix.k401 && Array.isArray(p.acctMix.k401.window) ? p.acctMix.k401.window : [];
    const out = Object.assign(emptyMix(), { total: 0 });
    list.forEach((h) => {
      const v = Math.max(0, Number(h && h.value) || 0), sym = C.cleanSymbol ? C.cleanSymbol(h && h.symbol) : String(h && h.symbol || "").toUpperCase();
      if (!v || !sym) return;
      addHolding(out, sym, classifySymbol(sym), v);
      out.total += v;
    });
    return out;
  }
  function withWindow(m: HeldMix, win: Mix & { total: number }, share: number): HeldMix {
    const out: Partial<Mix> = {}, held = emptyMix();
    CLASSES.forEach((c) => { held[c] = win[c] / win.total; out[c] = (m[c] || 0) * (1 - share) + held[c] * share; });
    return Object.assign({}, m, out, { label: m.label + " plus window holdings", windowShare: share, inPlan: m, inWindow: held,
      erCoverage: m.erCoverage != null ? m.erCoverage * (1 - share) : m.erCoverage, companyShare: m.companyShare ? m.companyShare * (1 - share) : m.companyShare });
  }

  function computePortfolioBreakdown(): Portfolio {
    const totals = computeTotals();
    const p = C.state.profile;
    const target = computeTargetAllocation(p);
    const held = emptyMix();   // the brokerage account, in dollars
    totals.pricedHoldings.forEach((h) => addHolding(held, h.symbol, h.assetClass, h.value));
    let { us, intl, bond, cash: cashEq, crypto } = held;
    const inBrokerage = us + intl + bond + cashEq + crypto;

    const balances = {
      k401: Math.max(0, Number(p.k401Balance) || 0) + extraSum(p, "k401", "you"),
      pk401: p.filingStatus === "mfj" ? Math.max(0, Number(p.partnerK401Balance) || 0) + extraSum(p, "k401", "partner") : 0,
      ira: totals.ira,
      hsa: totals.hsa
    };
    const accounts: Portfolio["accounts"] = {};
    const win = windowHoldings(p);
    (Object.keys(balances) as AccountKey[]).forEach((k) => {
      const bal = balances[k];
      if (bal <= 0) return;
      let m = accountMix(k);
      // A brokerage window is part of the plan's balance: that part counts at what it holds.
      if (k === "k401" && win.total > 0) m = withWindow(m, win, Math.min(win.total, Math.max(0, Number(p.k401Balance) || 0)) / bal);
      accounts[k] = { name: ACCOUNT_NAMES[k], balance: bal, mix: m };
      us += bal * m.us; intl += bal * m.intl; bond += bal * m.bond; cashEq += bal * m.cash; crypto += bal * (m.crypto || 0);
    });

    // Cash in these accounts, such as a stable value fund, is part of the mix. It's held back from stocks as bonds are.
    const investedTotal = Math.max(0, us + intl + bond + cashEq + crypto);
    const pct = (x: number) => (investedTotal > 0 ? (x / investedTotal) * 100 : 0);
    const usPct = pct(us), intlPct = pct(intl), bondPct = pct(bond), cryptoPct = pct(crypto);

    const concentrated = totals.pricedHoldings
      .filter((h) => {
        const meta = C.POPULAR_META[h.symbol] || C.state.symbolMeta[h.symbol] || C.prices[h.symbol] || {};
        const isFund = h.assetClass === "tdf" || /etf|mutual|index|fund/i.test(String(meta.type || "")) || /^(VOO|VTI|SPY|IVV|QQQ|QQQM|VXUS|VT|BND|AGG|SGOV|SCHD|FXAIX|FSKAX|VTSAX|SCHB|ITOT)$/i.test(h.symbol);
        return !isFund && totals.totalInvestments > 0 && (h.value / totals.totalInvestments) > 0.15;
      })
      .map((h) => ({ symbol: h.symbol, value: h.value, pct: (h.value / totals.totalInvestments) * 100 }));

    return {
      investedTotal,
      cashTotal: totals.cash + cashEq,
      us, intl, bond, cashEq, crypto,
      usPct, intlPct, bondPct, cashPct: pct(cashEq), cryptoPct,
      riskPct: usPct + intlPct + cryptoPct,
      deltas: {
        us: investedTotal * (target.usStock / 100) - us,
        intl: investedTotal * (target.intlStock / 100) - intl,
        bond: investedTotal * (target.bonds / 100) - bond - cashEq
      },
      accounts,
      brokerage: inBrokerage > 0 ? { balance: inBrokerage, mix: { us: held.us / inBrokerage, intl: held.intl / inBrokerage, bond: held.bond / inBrokerage, cash: held.cash / inBrokerage, crypto: held.crypto / inBrokerage } } : null,
      target,
      concentrated
    };
  }

  /* ---------- Bad-year illustrations (calendar-year total returns) ----------
     2008: S&P 500 -37.00%, MSCI World ex USA -43.56%, Bloomberg US Aggregate +5.24% (Callan Periodic Table, 2008).
     2022: S&P 500 -18.11%, MSCI EAFE -14.45%, Bloomberg US Aggregate -13.01% (Milliman, 4Q 2022 market update).
     3-month T-bills: 1.40% in 2008 and 2.09% in 2022 (Damodaran, NYU Stern historical returns).
     Crypto: Bitcoin fell about 64% in 2022 (CoinDesk). 2008 predates Bitcoin, so -75% there is an assumption. */
  const STRESS = [
    { id: "y2008", label: "A 2008-style year", us: -0.37, intl: -0.436, bond: 0.052, cash: 0.014, crypto: -0.75 },
    { id: "y2022", label: "A 2022-style year", us: -0.181, intl: -0.145, bond: -0.130, cash: 0.021, crypto: -0.64 }
  ];
  /* mix: dollar amounts {us, intl, bond, cash, crypto}. Returns [{id,label,dollars,pct}] */
  function stressTest(mix: Mix) {
    const total = (["us", "intl", "bond", "cash", "crypto"] as const).reduce((s, k) => s + (Number(mix[k]) || 0), 0);
    return STRESS.map((s) => {
      const d = (["us", "intl", "bond", "cash", "crypto"] as const).reduce((acc, k) => acc + (Number(mix[k]) || 0) * s[k], 0);
      return { id: s.id, label: s.label, dollars: d, pct: total > 0 ? (d / total) * 100 : 0 };
    });
  }

  /* ---------- Risk check: willingness from the questionnaire, capacity from the numbers ---------- */
  const RISK_ORDER = ["conservative", "moderate", "growth"];
  function scoreRisk() {
    const p = C.state.profile;
    const q = p.riskQuiz || {};
    const answered = ["react", "goal", "experience", "income"].every((k) => Number(q[k]) > 0);
    const band = (s: number) => (s < 2 ? "conservative" : s < 3 ? "moderate" : "growth");
    const reasons = [];
    // Numbers not entered yet (a fresh setup) count as neutral, so missing data never reads as low capacity.
    const a = C.state.answered;
    const known = (k: string) => !a || !!a["profile." + k];
    const yrs = (Number(p.retireAge) || 62) - (Number(p.age) || 32);
    const ages = known("age") && known("retireAge");
    const horizon = !ages ? 3 : yrs >= 25 ? 4 : yrs >= 15 ? 3 : yrs >= 5 ? 2 : 1;
    if (horizon <= 2) reasons.push(yrs <= 0 ? "You're at or past your retirement age" : "Retirement is " + yrs + " years away");
    const liq = computeLiquidity("current");
    const cashKnown = known("cash") && (known("essentialMonthly") || known("totalMonthly"));
    const runway = !cashKnown ? 3 : liq.runwayMonths >= liq.targetMonths ? 4 : liq.runwayMonths >= 3 ? 3 : liq.runwayMonths >= 1 ? 2 : 1;
    if (runway <= 2) reasons.push("Less than 3 months of essentials in cash");
    const t = computeTotals();
    const debt = t.highAprDebt > 0 ? 2 : 4;
    if (debt <= 2) reasons.push("Debt above 7% APR");
    const income = Number(q.income) || 3;
    if (income <= 2) reasons.push("Income isn't steady");
    const capScore = (horizon + runway + debt + income) / 4;
    const willScore = answered ? (Number(q.react) + Number(q.goal) + Number(q.experience)) / 3 : null;
    // Any limiting factor caps capacity at Balanced; under one month of cash caps it at Conservative.
    let capacity = band(capScore);
    if (reasons.length && capacity === "growth") capacity = "moderate";
    if (cashKnown && liq.runwayMonths < 1) capacity = "conservative";
    const willingness = willScore == null ? null : band(willScore);
    const suggested = willingness == null ? capacity : RISK_ORDER[Math.min(RISK_ORDER.indexOf(willingness), RISK_ORDER.indexOf(capacity))];
    return { answered, willingness, capacity, suggested, reasons, chosen: p.risk || "moderate", willScore, capScore };
  }

  function computeLiquidity(scenario?: string) {
    const p = C.state.profile;
    const totals = computeTotals();
    const tax = computeTaxProfile(p);
    const scen = scenario || "current";
    // Fall back to total spending, then to a $3,000 placeholder, and say so (essMissing).
    const essMissing = !(Number(p.essentialMonthly) > 0);
    const ess = Math.max(1, Number(p.essentialMonthly) || Number(p.totalMonthly) || 3000);
    const tot = Math.max(ess, Number(p.totalMonthly) || ess);
    const tbillPct = clamp(Number(p.tbillYieldPct) || C.DEFAULT_TBILL_YIELD_PCT, 0, 15);

    // What's left for an emergency once goals have their share.
    const forGoals = cashForGoals(totals.cash), cash = totals.cash - forGoals;
    let effCash = cash;
    let effInv = totals.totalInvestments;
    if (scen === "jobloss") effCash = Math.max(0, cash - ess * 3);
    if (scen === "crash") effInv = totals.totalInvestments * 0.75;

    const targetMonths = cushionMonths(p);
    const targetCash = ess * targetMonths;
    const runwayMonths = effCash / ess;
    const cashGap = Math.max(0, targetCash - cash);
    const idleCash = Math.max(0, totals.cash - ess * 1.5);
    const extraTbillYield = idleCash * ((tbillPct - 0.10) / 100);
    const coverageRatio12m = totals.obligations12m > 0 ? totals.cash / totals.obligations12m : 99;
    const monthlySurplus = tax.estTakeHomeMonthly - tot;

    return {
      essMissing,
      essUsed: ess,
      scenario: scen,
      cash,
      forGoals,
      effCash,
      effInv,
      targetMonths,
      targetCash,
      runwayMonths,
      cashGap,
      idleCash,
      tbillPct,
      extraTbillYield,
      coverageRatio12m,
      monthlySurplus,
      needsPct: tax.estTakeHomeMonthly > 0 ? (ess / tax.estTakeHomeMonthly) * 100 : 0,
      wantsPct: tax.estTakeHomeMonthly > 0 ? (Math.max(0, tot - ess) / tax.estTakeHomeMonthly) * 100 : 0,
      savePct: tax.estTakeHomeMonthly > 0 ? (Math.max(0, monthlySurplus) / tax.estTakeHomeMonthly) * 100 : 0
    };
  }

  function simulateDebtStrategy(debts: Debt[], extraMonthly: number, mode: string): PayoffPlan {
    const list = (debts || [])
      .map((d) => ({
        id: d.id, name: d.name || "Loan",
        bal: Math.max(0, Number(d.balance) || 0),
        apr: Math.max(0, Number(d.apr) || 0),
        minP: Math.max(1, Number(d.minPayment != null ? d.minPayment : d.minMonthly) || 25)
      }))
      .filter((d) => d.bal > 0);
    if (!list.length) return { months: 0, totalInterest: 0, order: [], gone: [] };

    const sortFn: (a: { bal: number; apr: number }, b: { bal: number; apr: number }) => number = mode === "snowball"
      ? (a, b) => a.bal - b.bal || b.apr - a.apr
      : (a, b) => b.apr - a.apr || a.bal - b.bal;
    list.sort(sortFn);
    const order = list.map((d) => d.name);
    const gone: PayoffPlan["gone"] = [];   // each debt and the month it's paid off

    let months = 0;
    let totalInterest = 0;
    const extra = Math.max(0, Number(extraMonthly) || 0);

    while (months < 600 && list.some((d) => d.bal > 0.01)) {
      months++;
      let freed = extra;
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        if (d.bal <= 0.01) {
          freed += d.minP;
          continue;
        }
        const interest = d.bal * (d.apr / 100 / 12);
        totalInterest += interest;
        d.bal += interest;
        const pay = Math.min(d.bal, d.minP);
        d.bal -= pay;
        if (d.bal <= 0.01) {
          freed += d.minP - pay;
          d.bal = 0;
        }
      }
      for (let i = 0; i < list.length && freed > 0.01; i++) {
        const d = list[i];
        if (d.bal <= 0.01) continue;
        const pay = Math.min(d.bal, freed);
        d.bal -= pay;
        freed -= pay;
      }
      for (const d of list) if (d.bal <= 0.01 && !gone.some((g) => g.id === d.id)) gone.push({ id: d.id, name: d.name, months, payment: d.minP });
    }
    return { months, totalInterest, order, gone };
  }

  /* The debt tagged as the mortgage, and every other debt (the payoff plan's list). */
  function isMortgage(d: Debt) {
    const id = C.state && C.state.profile && C.state.profile.mortgageDebtId;
    return !!(id && d && d.id === id);
  }
  function payoffDebts() {
    return (C.state.debts || []).filter((d) => !isMortgage(d));
  }

  function computeDebtPayoff(debts: Debt[], extraMonthly: number) {
    const avalanche = simulateDebtStrategy(debts, extraMonthly, "avalanche");
    const snowball = simulateDebtStrategy(debts, extraMonthly, "snowball");
    return {
      avalanche,
      snowball,
      interestSaved: Math.max(0, snowball.totalInterest - avalanche.totalInterest),
      monthsSaved: Math.max(0, snowball.months - avalanche.months)
    };
  }

  /* ---------- Social Security ----------
     SSA's benefit formula in today's dollars: average monthly earnings (pay up to the wage base, as if earned
     for 35 years) through the year's bend points, 90% / 32% / 15%. A figure from the person's own Social
     Security statement replaces the formula. Claiming before 67 cuts the benefit about 6% a year (70% at 62);
     waiting past 67 adds 8% a year. A spouse gets at least half of the other's benefit at 67. */
  /* SSA's monthly rules for claiming before or after full retirement age (67 for anyone born 1960 or
     later). Early, 20 CFR 404.410: a worker loses 5/9 of 1% for each of the first 36 months and 5/12 of 1% for
     each month beyond; a spouse loses 25/36 of 1%, then 5/12 of 1%. Late: 8% a year (2/3 of 1% a month) up to 70,
     on the worker's own benefit only; a spousal benefit stops growing at full retirement age. */
  // The 2026 Trustees report has the retirement fund running short in late 2032, with payroll taxes covering 78% of benefits after that.
  C.SS_SHORT = { from: 2033, payable: 78 };
  // Three years of assisted living at the national median, $74,400 a year (CareScout, Cost of Care Survey 2025), for one person.
  C.CARE = { cost: 74400, years: 3, from: 85 };
  function ssClaimFactor(claimAge: number, spouse?: boolean) {
    const a = clamp(Number(claimAge) || 67, 62, 70);
    const early = Math.round((67 - a) * 12);
    if (early > 0) {
      const first = Math.min(36, early);
      return 1 - first * (spouse ? 25 / 3600 : 5 / 900) - (early - first) * (5 / 1200);
    }
    return spouse ? 1 : 1 + -early * (2 / 3) / 100;
  }
  function ssPiaFromPay(income: number) {
    const irs = C.getActiveIrs();
    const aime = Math.min(Math.max(0, Number(income) || 0), irs.ssWageBase) / 12;
    return ssPia(aime);
  }
  function ssPia(aime: number) {
    const [b1, b2] = C.getActiveIrs().ssBend;
    return 0.9 * Math.min(aime, b1) + 0.32 * Math.max(0, Math.min(aime, b2) - b1) + 0.15 * Math.max(0, aime - b2);
  }
  /* Social Security averages your best 35 years of pay. A year with none counts as zero, and a statement's figure takes it that you keep
     earning until you claim, so stopping early lowers it. Cairn takes it that you started at 22: stop at 57 or later and nothing changes.
     The average is worked back from the benefit, cut to the years there will be, and put through the same formula. */
  const ssYears = (stop: number | null) => (stop == null ? 35 : clamp(stop - 22, 0, 35));
  function ssForYears(pia: number, stop: number | null) {
    const years = ssYears(stop); if (years >= 35 || !(pia > 0)) return pia;
    const [b1, b2] = C.getActiveIrs().ssBend, one = 0.9 * b1, two = one + 0.32 * (b2 - b1);
    const pay = pia <= one ? pia / 0.9 : pia <= two ? b1 + (pia - one) / 0.32 : b2 + (pia - two) / 0.15;
    return ssPia(pay * years / 35);
  }
  /* Each spouse claims at their own age, 62 to 70 (partnerSsClaimAge; blank means the same age as you).
     Spousal benefits (SSA, "Benefits for spouses"; 20 CFR 404.330 and 404.410): a spouse whose own benefit at 67
     is under half of the other's gets a top-up to half. It can't start until the other spouse has filed and the
     spouse is 62, it's reduced for the spouse's age when it starts (32.5% of the other's benefit at 62), and it
     doesn't grow past 67. Survivor benefits (20 CFR 404.338): after a death, the survivor keeps the
     larger of their own benefit or what the deceased was getting, with delayed credits; if the deceased claimed
     early, at least 82.5% of the deceased's benefit at 67. Cairn assumes the survivor is 67 or older. */
  function partnerClaimAge(p: Profile, yourClaim: number) {
    const v = Number(p.partnerSsClaimAge) || 0;
    return v > 0 ? clamp(v, 62, 70) : yourClaim;
  }
  function socialSecurity(p: Profile, claimAge?: number, partnerClaim?: number): SocialSecurity {
    const married = p.filingStatus === "mfj";
    const youStmt = Number(p.ssBenefitAt67) > 0;
    const partnerStmt = married && Number(p.partnerSsAt67) > 0;
    // Net self-employment earnings (92.35% of net profit) count toward Social Security like wages.
    // With a raise on its way, the estimate uses the pay after it.
    const coming = raiseAhead(p);
    // The age each of you stops at, while there's still pay. Without any, a statement already knows.
    const ageNow = clamp(Number(p.age) || 32, 18, 85), yourStop = Number(p.income) > 0 || Number(p.seIncome) > 0 ? stopAge(p, ageNow) : null;
    const partnerStop = !(Number(p.partnerIncome) > 0) ? null : Number(p.partnerRetireAge) > 0 ? Math.max(Number(p.partnerAge) || ageNow, Number(p.partnerRetireAge)) : stopAge(p, ageNow) + (Number(p.partnerAge) || ageNow) - ageNow;
    const youPia = ssForYears(youStmt ? Number(p.ssBenefitAt67) : ssPiaFromPay((coming ? coming.pay : Number(p.income) || 0) + Math.max(0, Number(p.seIncome) || 0) * 0.9235), yourStop);
    const partnerWorks = married && (Number(p.partnerIncome) > 0 || partnerStmt);
    const partnerPia = ssForYears(!married ? 0 : partnerStmt ? Number(p.partnerSsAt67) : (Number(p.partnerIncome) > 0 ? ssPiaFromPay(p.partnerIncome) : 0), partnerStop);
    const cY = clamp(Number(claimAge) || 67, 62, 70);
    const cP = married ? (partnerClaim != null ? clamp(Number(partnerClaim) || cY, 62, 70) : partnerClaimAge(p, cY)) : cY;
    const age = clamp(Number(p.age) || 32, 18, 85);
    const gap = married ? (Number(p.partnerAge) || age) - age : 0;    // partner's age minus yours
    const youOwn = youPia * 12 * ssClaimFactor(cY);
    const partnerOwn = partnerPia * 12 * ssClaimFactor(cP);
    // Top-ups start when both have filed: the partner's in the partner's age, yours in your age.
    const partnerTopUpStart = Math.max(cP, cY + gap);
    const youTopUpStart = Math.max(cY, cP - gap);
    const partnerTopUp = married ? Math.max(0, 0.5 * youPia - partnerPia) * 12 * ssClaimFactor(Math.min(70, partnerTopUpStart), true) : 0;
    const youTopUp = married ? Math.max(0, 0.5 * partnerPia - youPia) * 12 * ssClaimFactor(Math.min(70, youTopUpStart), true) : 0;
    const you = youOwn + youTopUp, partner = partnerOwn + partnerTopUp;
    // Household benefits in the year you're age a.
    // A cut someone wants to plan for starts in the first full year after the retirement fund is due to run short.
    const cut = clamp(Number(p.ssCutPct) || 0, 0, 100) / 100, cutFrom = age + Math.max(0, C.SS_SHORT.from - new Date().getFullYear()), kept = (a: number) => (a >= cutFrom ? 1 - cut : 1);
    const at = (a: number) => kept(a) * full(a);
    const full = (a: number) => (a >= cY ? youOwn : 0) + (youTopUp > 0 && a >= youTopUpStart ? youTopUp : 0) +
      (married && a + gap >= cP ? partnerOwn : 0) + (partnerTopUp > 0 && a + gap >= partnerTopUpStart ? partnerTopUp : 0);
    // Your age when each part starts, for the parts that pay anything.
    const starts = [];
    if (youOwn > 0) starts.push(cY);
    if (youTopUp > 0) starts.push(youTopUpStart);
    if (partnerOwn > 0) starts.push(cP - gap);
    if (partnerTopUp > 0) starts.push(partnerTopUpStart - gap);
    const survivorOf = (pia: number, own: number, claimed: number) => claimed < 67 ? Math.max(own, 0.825 * pia * 12) : own;
    const ifYouDie = married ? Math.max(partnerOwn, survivorOf(youPia, youOwn, cY)) : 0;
    const ifPartnerDies = married ? Math.max(youOwn, survivorOf(partnerPia, partnerOwn, cP)) : 0;
    return {
      you, partner, total: you + partner, youOwn, partnerOwn, youTopUp, partnerTopUp, youTopUpStart, partnerTopUpStart,
      claimAge: cY, partnerClaimAge: cP, ageGap: gap, at,
      firstAge: starts.length ? Math.min.apply(null, starts) : null, fullAge: starts.length ? Math.max.apply(null, starts) : null,
      youPia, partnerPia, fromStatement: youStmt, partnerFromStatement: partnerStmt,
      partnerSpousal: partnerTopUp > 0, youSpousal: youTopUp > 0, partnerWorks, married, ifYouDie, ifPartnerDies, kept, cutFrom, youYears: ssYears(yourStop), partnerYears: ssYears(partnerStop)
    };
  }
  // What a dollar today buys in a year's time, for amounts that stay the same in dollars.
  const keeps = () => 1 / (1 + (C.INFLATION_PCT || 0) / 100);
  /* What the plan's money is made of for tax purposes on the day you retire: the pre-tax share (traditional 401(k) and
     IRA money, taxed as income when withdrawn) and the brokerage share, where only the gain is taxed, as a long-term one.
     Today's money and each year's new money both grow at the plan's rate until then, as they do in the projection, so money
     already saved weighs more than its size today. Spare cash only keeps up with prices.
     What was paid for the brokerage account (its cost basis) is in dollars that don't rise with prices, so in today's dollars it
     shrinks every year and the gain is that much bigger. Until the person says what they paid, today's value stands in for it.
     Roth, HSA and spare cash come out untaxed. Tax on dividends along the way isn't counted. */
  /* A partner who stops before you: what they and their employer put in ends, and your pay carries the household. Whatever it can't cover
     comes out of what you'd have saved, and then out of savings. That part is known only once your spending is. */
  function partnerStopsFirst(p: Profile, tax: TaxProfile, age: number, retireAge: number): RetirementGoal["partnerFirst"] {
    const theirAge = Number(p.partnerAge) || age, stop = clamp(Number(p.partnerRetireAge) || 0, 40, 80), inYears = stop - theirAge;
    if (tax.status !== "mfj" || !(Number(p.partnerRetireAge) > 0) || !(tax.partnerIncome > 0) || inYears <= 0 || inYears >= retireAge - age) return null;
    const pre = tax.partnerK401PreTax + tax.partnerMatch + tax.partnerProfitSharing + tax.partnerIraDeduction, saving = pre - tax.partnerIraDeduction + tax.partnerK401Roth + tax.partnerIraContrib + tax.partnerHsaIn;
    const spend = Math.max(0, Number(p.totalMonthly) || 0) * 12, payNet = tax.estTakeHomeAnnual * (tax.partnerIncome / tax.householdIncome);
    const planned = Math.max(0, Number(p.planMonthlyContrib) || 0) * 12 + tax.iraContrib - tax.iraDeduction, over = Math.max(0, spend + planned + tax.partnerIraContrib - tax.partnerIraDeduction - tax.estTakeHomeAnnual);
    return { inYears, age: stop, yourAge: age + inYears, saving, pre, short: spend > 0 ? Math.max(0, spend + planned - (tax.estTakeHomeAnnual - payNet) - over) : 0 };
  }

  function retirementTaxMix(p: Profile, t: Totals, tax: TaxProfile, years: number, first: RetirementGoal["partnerFirst"]) {
    const k401 = Math.max(0, Number(p.k401Balance) || 0) + Math.max(0, Number(p.k457Balance) || 0);
    const roth = clamp(Number(p.k401RothPct) || 0, 0, 100) / 100;
    const joint = p.filingStatus === "mfj";
    // IraBalance is the traditional IRA; partner and extra accounts count where they're pre-tax.
    const tradIra = Math.max(0, Number(p.iraBalance) || 0) + extraSum(p, "trad_ira") + (joint ? Math.max(0, Number(p.partnerIraBalance) || 0) : 0);
    const partner401 = joint ? Math.max(0, Number(p.partnerK401Balance) || 0) : 0;
    const k401Pre = k401 * (1 - roth) + partner401 + extraSum(p, "k401");
    const preNow = k401Pre + tradIra;
    const contribPre = tax.saver.match + tax.k401PreTaxYou + tax.k457PreTax + tax.k401EmployerMatch + tax.partnerK401PreTax + tax.partnerMatch + tax.partnerProfitSharing + tax.profitSharing + tax.iraDeduction + tax.partnerIraDeduction + tax.seRetireDed;
    const extraIn = Math.max(0, Number(p.planMonthlyContrib) || 0) * 12;   // extra investing goes to the brokerage account
    const contribAll = Math.max(contribPre, tax.saver.match + tax.k401EmployeeAnnual + tax.k457Annual + tax.k401EmployerMatch + tax.partnerK401Employee + tax.partnerMatch + tax.partnerProfitSharing + tax.profitSharing +
      Math.max(0, Number(p.iraAnnualContrib) || 0) + (tax.hsaEligible ? Math.max(0, Number(p.hsaAnnualContrib) || 0) : 0) + tax.extraContrib + extraIn);
    const yrs = Math.max(0, years), r = netReturn(p);
    const grown = Math.pow(1 + r, yrs), added = r !== 0 ? (grown - 1) / r : yrs;   // a dollar held today, and a dollar a year
    // What a dollar a year for only the years after your partner stops comes to.
    const after = !first ? 0 : r !== 0 ? (Math.pow(1 + r, yrs - first.inYears) - 1) / r : yrs - first.inYears;
    const pre = preNow * grown + contribPre * added - (first ? first.pre * after : 0);
    const all = Math.max(pre, t.totalInvestments * grown + contribAll * added + t.spareCash - (first ? (first.saving + first.short) * after : 0));
    const share = all > 0 ? clamp(pre / all, 0, 1) : 0;
    const k401Share = pre > 0 ? clamp(1 - (tradIra * grown) / pre, 0, 1) : 1;
    // Dollars that stay the same: one paid before today, and one paid each year from now on.
    const q = keeps(), held = Math.pow(q, yrs), paidIn = q < 1 ? (1 - held) / (1 - q) : yrs;
    const brokerage = Math.max(0, t.brokerageVal * grown + extraIn * added - (first ? Math.min(extraIn, first.short) * after : 0)), paid = (t.brokeragePaid || t.brokerageVal) * held + extraIn * paidIn;
    const brokerageShare = all > 0 ? clamp(brokerage / all, 0, 1) : 0, paidShare = brokerage > 0 ? paid / brokerage : 1;
    // The share of a withdrawal that's gain, `n` years into retirement. Selling a bit of everything uses up what was paid in step.
    const gainShare = (n: number) => brokerageShare * clamp(1 - paidShare * Math.pow(q / (1 + r), n), 0, 1);
    return { preTaxShare: share, k401Share, brokerageShare, gainShare, brokerage, grown, added, held, paidIn, preTaxNow: preNow, contribPre };
  }

  /* Portfolio withdrawal that leaves `spend` after federal and state income tax, given Social Security and a
     pension. Solved by repeated substitution; tax rises slower than income, so it settles in a few rounds.
     Income above spending pays the tax first (need below 0), so only what it can't cover comes out of savings. */
  function retirementDraw(ctx: DrawContext, ss: number, pension: number): Draw {
    const need = ctx.spend - ss - pension;
    let draw = Math.max(0, need), r = null;
    if (!ctx.taxOn) return { draw, fed: 0, state: 0, local: 0, penalty: 0, total: 0, gross: draw + ss + pension };
    for (let i = 0; i < 14; i++) {
      r = retirementTaxes(ctx, draw, ss, pension);
      const next = Math.max(0, need + r.total + r.penalty);
      if (Math.abs(next - draw) < 1) { draw = next; break; }
      draw = next;
    }
    r = retirementTaxes(ctx, draw, ss, pension, true);
    return Object.assign(r, { draw, gross: draw + ss + pension });
  }
  function retirementTaxes(ctx: DrawContext, draw: number, ss: number, pension: number, withMarginal?: boolean) {
    const preTax = draw * ctx.preTaxShare, gains = draw * ctx.gainShare;
    const fed = federalRetirementTax({ status: ctx.status, ordinary: preTax + pension, ss, gains, over65: ctx.over65, yearsAhead: ctx.yearsAhead, withMarginal });
    let state = 0, st = null;
    if (ctx.stateCode) {
      st = computeStateTax(ctx.stateCode, {
        year: C.getActiveTaxYear(), status: ctx.status, kids: 0, fedAgi: fed.agi, fedTax: fed.tax, fedStd: fed.std, fedSenior: fed.senior,
        retire: { preTax, pension, ss, ssFedTaxable: fed.taxableSS, ages: ctx.ages, k401Share: ctx.k401Share },
        invest: { plain: 0, long: gains, short: 0, qualified: 0, favored: gains, loss: 0, carry: 0, total: gains }
      });
      state = st!.tax;
    } else if (ctx.placeholderState) {
      state = Math.max(0, fed.taxable) * 0.045;
    }
    const local = ctx.localPct > 0 && st && !C.STATE_TAX[ctx.stateCode].localPay ? st.income * ctx.localPct / 100 : 0;
    return { fed: fed.tax, state, local, penalty: C.EARLY_PENALTY * ctx.early * draw, gains, total: fed.tax + state + local, fedDetail: fed, stateDetail: st };
  }

  /* Health cover bought on the marketplace before Medicare. Up to four times the poverty line you pay a set share of the year's income
     and a tax credit covers the rest; past it there's no help (IRC 36B). Income under the poverty line is taken as at it, since drawing a
     little more from a pre-tax account gets you there. The price you enter stands in for the middle silver plan the credit is based on. */
  function povertyLine(people: number) { const [first, each] = C.getActiveIrs().marketplace.poverty; return first + each * (people - 1); }
  function marketplaceCost(price: number, income: number, people: number) {
    const line = povertyLine(people), times = Math.max(1, income / line), bands = C.getActiveIrs().marketplace.pays;
    const i = bands.findIndex(([upTo]) => times <= upTo + 1e-9); if (i < 0) return price;
    const [upTo, from, to] = bands[i], start = i ? bands[i - 1][0] : 0;
    return Math.min(price, times * line * (from + (to - from) * (times - start) / (upTo - start)) / 100);
  }

  /* A mortgage still being paid at retirement: when it ends, what it costs a year now, and what's due in the year you're age `a`,
     with any extra principal, as in Dates ahead. The payment never rises, so in today's dollars it shrinks. */
  function mortgageLater(p: Profile, age: number, retireAge: number) {
    const d = (C.state.debts || []).find(isMortgage); if (!d) return null;
    const owed = Math.max(0, Number(d.balance) || 0), rate = Math.max(0, Number(d.apr) || 0) / 1200, due = Number(d.minPayment != null ? d.minPayment : d.minMonthly) || 0, pay = due + Math.max(0, Number(p.mortgageExtraMonthly) || 0);
    if (!(owed > 0) || !(due > 0) || !(pay > owed * rate)) return null;   // nothing owed, or a payment that never clears it
    const endAge = age + (rate > 0 ? -Math.log(1 - owed * rate / pay) / Math.log(1 + rate) : owed / pay) / 12;
    return endAge <= retireAge + 0.05 ? null : { endAge, yearly: pay * 12, at: (a: number) => pay * 12 * clamp(endAge - a, 0, 1) * Math.pow(keeps(), Math.max(0, a - age)) };
  }

  /* The age a plan stops at. Someone past it with no pay of their own has already stopped, so it's this year and their money is
     being lived on now. Anyone still working stops next year at the soonest. */
  function stopAge(p: Profile, age: number) {
    const at = Number(p.retireAge) || 62;
    return at <= age && !(Number(p.income) > 0) && !(Number(p.seIncome) > 0) ? age : clamp(at, age + 1, 90);
  }
  /* A raise that's still to come: the new yearly pay, the year it starts, and how many plan years from now that is.
     One with no year, a year that has passed, or a start after you retire counts nowhere. */
  function raiseAhead(p: Profile) {
    const pay = Number(p.raisePay) || 0, yr = Math.round(Number(p.raiseYear) || 0), now = new Date().getFullYear();
    if (!(pay > 0) || yr < now) return null;
    const age = clamp(Number(p.age) || 32, 18, 85), inYears = Math.max(1, yr - now + 1);
    return inYears <= stopAge(p, age) - age ? { pay, year: yr, inYears } : null;
  }
  /* The same raise with the extra workplace-plan money a year it brings (deferral, match, profit sharing). */
  function knownRaise(p: Profile, tax: TaxProfile) {
    const ahead = raiseAhead(p);
    if (!ahead || ahead.pay === Number(p.income)) return null;
    const after = computeTaxProfile(Object.assign({}, p, { income: ahead.pay }));
    const workplace = (x: TaxProfile) => x.k401EmployeeAnnual + x.k457Annual + x.k401EmployerMatch + x.profitSharing;
    return { ...ahead, extra: workplace(after) - workplace(tax) };
  }

  function computeRetirementGoal(profile?: Profile, totals?: Totals): RetirementGoal {
    const p = profile || C.state.profile;
    const t = totals || computeTotals();
    const tax = computeTaxProfile(p);

    const age = clamp(Number(p.age) || 32, 18, 85);
    const retireAge = stopAge(p, age);
    const years = retireAge - age;    // 0 once you've stopped
    const r = netReturn(p);
    const wr = clamp(Number(p.withdrawalRatePct) || 4.0, 2.5, 6.5) / 100;

    const goalAnnualSpend = Math.max(12000, Number(p.goalAnnualSpend) || 60000);
    const ssClaimAge = clamp(Number(p.ssClaimAge) || 67, 62, 70);
    const ssInfo = socialSecurity(p, ssClaimAge);
    // Social Security by year, since each spouse can start at a different time; ssAnnual is the household
    // total once everything has started.
    const ssAnnual = p.includeSS ? ssInfo.total : 0;
    const ssAt = (a: number) => (p.includeSS ? ssInfo.at(a) : 0);
    const pensionAnnual = Math.max(0, Number(p.pensionMonthly) || 0) * 12;
    const pensionAge = clamp(Number(p.pensionAge) || retireAge, 30, 80);
    // Everything here is in today's dollars. A pension that doesn't rise with prices pays the same dollars every year,
    // so it's worth less each year from now on, at the inflation used for the other fixed-dollar amounts.
    const pensionFlat = pensionAnnual > 0 && p.pensionRises !== "yes";
    const penAt = (a: number) => (pensionAnnual > 0 && a >= pensionAge ? pensionAnnual * (pensionFlat ? Math.pow(1 + C.INFLATION_PCT / 100, -Math.max(0, a - age)) : 1) : 0);
    // What it averages from an age to the end of the plan, for the steady withdrawal the target is built on.
    const penOver = (from: number) => {
      if (!pensionFlat) return penAt(from);
      let sum = 0, n = 0;
      for (let a = from; n === 0 || a < C.planToAge(); a++) { sum += penAt(a); n++; }
      return sum / n;
    };

    // Taxes in retirement: where you'll live, who is 65 or older, and how much of the money is pre-tax.
    const status = tax.status;
    const married = status === "mfj";
    const partnerAgeNow = married ? (Number(p.partnerAge) || age) : 0;
    const ageGap = partnerAgeNow ? partnerAgeNow - age : 0;
    const retireCode = C.STATE_TAX && C.STATE_TAX[p.retireStateCode] ? p.retireStateCode : tax.stateCode;
    const partnerFirst = partnerStopsFirst(p, tax, age, retireAge);
    const mix = retirementTaxMix(p, t, tax, years, partnerFirst);
    const sameState = retireCode && retireCode === tax.stateCode;
    // A mortgage that outlasts work. When their spending leaves it out, the payment is added until it's paid off. When it's in there,
    // spending drops by the payment after that. Until they say which, spending stays as they typed it.
    const loan = mortgageLater(p, age, retireAge), loanIn = loan && (p.spendHasMortgage === "yes" || p.spendHasMortgage === "no") ? p.spendHasMortgage : "unknown";
    const besideLoan = loan && loanIn === "yes" ? Math.max(0, goalAnnualSpend - loan.yearly) : goalAnnualSpend;   // spending without the payment
    const livingAt = (a: number) => besideLoan + (loan && loanIn !== "unknown" ? loan.at(a) : 0);
    // The share of withdrawals before 59 1/2 that has to come from accounts still locked. Worked out once the draws are known, below.
    let earlyShort = 0;
    // Who is living on the plan in the year you're age `a`: both of you, or the one who's left after a death.
    const people = (a: number, left?: Survivor) => (!married || left === "you" ? [a] : left === "partner" ? [a + ageGap] : [a, a + ageGap]);
    // Each year gets its own ages and its distance from today, for the fixed-dollar tax amounts.
    const ctxFor = (code: string, atAge: number, left?: Survivor) => ({
      spend: goalAnnualSpend, taxOn: p.retireTaxes !== false, status: left ? "single" as Status : status, stateCode: code,
      placeholderState: !code && !tax.stateCode,
      localPct: code && code === tax.stateCode ? tax.localPct : 0,
      preTaxShare: mix.preTaxShare, k401Share: mix.k401Share, gainShare: mix.gainShare(Math.max(0, atAge - retireAge)),
      early: earlyShort * (atAge < 59 ? 1 : atAge < 60 ? 0.5 : 0),   // 59 1/2 comes halfway through the year you're 59
      ages: people(atAge, left),
      over65: people(atAge, left).filter((x) => x >= 65).length,
      yearsAhead: Math.max(0, atAge - age)
    });
    // Health coverage after you retire. Each person under 65 costs what you enter for
    // coverage before Medicare; from 65, Medicare Part B, plus the income-related surcharge (IRMAA) when the
    // withdrawal's income is above CMS's threshold. 2026 figures, held in today's dollars. Part B only:
    // drug plans, supplements and out-of-pocket costs belong in your spending.
    const healthOn = p.retireHealth !== false;
    const pre65 = Math.max(0, Number(p.preMedicareYearly) || 0);
    const med = C.MEDICARE;
    const healthAt = (a: number, left?: Survivor) => {
      if (!healthOn) return { cost: 0, pre: 0, n65: 0, people: 1 };
      const who = people(a, left), n65 = who.filter((x) => x >= 65).length, pre = pre65 * (who.length - n65);
      return { cost: pre + med.partB * 12 * n65, pre, n65, people: who.length };
    };
    const irmaaMonthly = (magi: number, left?: Survivor) => {
      if (status === "mfs") return (med.irmaaMfs.find((row) => magi <= row[0]) || [0, 0])[1];
      const col = married && !left ? 1 : 0;
      const tier = med.irmaa.find((row) => magi <= row[col]);
      return tier ? tier[2] : med.irmaa[med.irmaa.length - 1][2];
    };
    // A partner who retires after you keeps earning. Their share of today's take-home
    // pay covers part of each year's withdrawal until they stop. Their new savings in those years aren't added.
    const partnerRetire = married && Number(p.partnerRetireAge) > 0 ? clamp(Number(p.partnerRetireAge), 40, 80) : null;
    const partnerPayNet = married && tax.householdIncome > 0 ? tax.estTakeHomeAnnual * (tax.partnerIncome / tax.householdIncome) : 0;
    const partnerWorking = (a: number) => partnerRetire != null && partnerPayNet > 0 && a + ageGap < partnerRetire;
    // The withdrawal for the year you're age a: spending plus health costs and income tax, less Social Security,
    // the pension and a working partner's pay. Worked out for each age, since benefits, ages and the
    // fixed-dollar tax amounts change year by year.
    const drawMemo: Record<number, YearDraw> = {};
    const drawDetail = (a: number) => drawMemo[a] || (drawMemo[a] = drawWith(a, penAt(a)));
    const drawWith = (a: number, pen: number, left?: Survivor, share = 1): YearDraw => {
      const h = healthAt(a, left);
      const base = ctxFor(retireCode, a, left);
      // One person needs less than two, apart from the mortgage payment, which stays what it was.
      const living = livingAt(a) - besideLoan * (1 - share);
      // Tax-free income such as VA disability pay continues in retirement and isn't taxed. It's yours, so it ends with you.
      base.spend = Math.max(0, living + h.cost - (left === "partner" ? 0 : tax.taxFreeAnnual));
      const ss = !left ? ssAt(a) : p.includeSS ? ssInfo.kept(a) * (left === "partner" ? ssInfo.ifYouDie : ssInfo.ifPartnerDies) : 0;
      let res = retirementDraw(base, ss, pen), irmaa = 0, paid = h.pre, market: YearDraw["market"] = null;
      if (h.pre > 0 && base.taxOn && status !== "mfs" && !partnerWorking(a)) {
        // Cover bought before 65: what you pay depends on the year's income, and the income on what you have to take out to pay it.
        // Starting from none and working up finds the answer that holds together. Past the income limit it's the full price.
        const without = base.spend - h.pre, income = (x: Draw) => (x.fedDetail ? x.fedDetail.agi + ss - x.fedDetail.taxableSS : 0);
        paid = 0; res = retirementDraw(Object.assign({}, base, { spend: without }), ss, pen);
        for (let i = 0; i < 8; i++) {
          const next = marketplaceCost(h.pre, income(res), h.people); if (Math.abs(next - paid) < 1) break;
          paid = next; res = retirementDraw(Object.assign({}, base, { spend: Math.max(0, without + paid) }), ss, pen);
        }
        market = { full: h.pre, paid, income: income(res), limit: 4 * povertyLine(h.people), atLimit: marketplaceCost(h.pre, 4 * povertyLine(h.people), h.people) };
      }
      if (h.n65 && base.taxOn && res.fedDetail) {
        // One pass: the surcharge is set from the income of the withdrawal before it.
        irmaa = irmaaMonthly(res.fedDetail.agi, left) * 12 * h.n65;
        if (irmaa > 0) res = retirementDraw(Object.assign({}, base, { spend: base.spend + irmaa }), ss, pen);
      }
      const partnerPay = left !== "you" && partnerWorking(a) ? Math.min(res.draw, partnerPayNet) : 0;
      return Object.assign(res, { age: a, ss, pension: pen, draw: res.draw - partnerPay, partnerPay, mortgage: living - goalAnnualSpend * share, health: h.cost - h.pre + paid + irmaa, irmaa, partB: h.n65 * med.partB * 12, pre65: paid, market });
    };
    const drawForAge = (a: number) => drawDetail(a).draw;
    // The same year for the one who's left: the larger of the two Social Security benefits, their own tax brackets, one person's
    // health costs, and a share of the spending. A pension is yours, so after you it pays what you chose for a survivor.
    const aloneMemo: Record<string, YearDraw> = {};
    const drawAlone = (a: number, left: Survivor, share: number) => aloneMemo[left + a] || (aloneMemo[left + a] =
      drawWith(a, penAt(a) * (left === "partner" ? clamp(Number(p.pensionSurvivorPct) || 0, 0, 100) / 100 : 1), left, share));
    // The first year it can be worked out for: you've stopped, you're both 67 or older, and you've both claimed.
    const aloneFrom = married ? Math.max(retireAge, 67, 67 - ageGap, ssClaimAge, ssInfo.partnerClaimAge - ageGap) : null;

    // Stopping before 59 1/2: the 10% tax on early withdrawals falls on what the open money can't cover until then. Open means the
    // brokerage account, spare cash, what went into Roth IRAs (today's balance stands in for it), a 457(b), the plan at a job left at
    // 55 or later (IRS Topic 558), and the accounts of a partner who is already past 59 1/2.
    let early: RetirementGoal["early"] = null;
    if (retireAge < 60 && p.retireTaxes !== false) {
      const add = (now: unknown, yearly: number) => Math.max(0, Number(now) || 0) * mix.grown + Math.max(0, yearly) * mix.added;
      const at55 = Math.min(Number(p.retireAge) || 62, retireAge) >= 55 && tax.planType !== "simple" && tax.planType !== "sep";
      const partnerOpen = married && partnerAgeNow + years >= 59.5;
      const rothIn = (p.iraContribType === "traditional" ? 0 : tax.iraContrib) + (tax.partnerIraTraditional ? 0 : tax.partnerIraContrib);
      const reach = mix.brokerage + t.spareCash + rothIraHousehold(p) * mix.held + rothIn * mix.paidIn + add(p.k457Balance, tax.k457Annual) +
        (at55 || tax.planType === "457b" ? add(p.k401Balance, tax.k401EmployeeAnnual + tax.k401EmployerMatch + tax.profitSharing) : 0) +
        (partnerOpen ? add(p.partnerK401Balance, tax.partnerK401Employee + tax.partnerMatch + tax.partnerProfitSharing) + add(p.partnerIraBalance, 0) + extraSum(p, "k401", "partner") * mix.grown + extraSum(p, "trad_ira", "partner") * mix.grown : 0);
      let need = 0;
      for (let a = retireAge; a < 60; a++) need += drawForAge(a) * (a < 59 ? 1 : 0.5);
      earlyShort = need > 0 ? clamp(1 - reach / need, 0, 1) : 0;
      if (earlyShort > 0) { early = { short: earlyShort, need, reach }; for (const a in drawMemo) delete drawMemo[a]; }
    }

    const steady = drawDetail(retireAge);
    const netSpendFromPortfolio = steady.draw;
    // The age when every income source has started, Medicare covers everyone and a working partner has retired.
    const ssFullAge = p.includeSS && ssInfo.fullAge != null ? ssInfo.fullAge : null;
    const incomeStart = Math.max(retireAge, ssFullAge != null ? ssFullAge : retireAge, pensionAnnual > 0 ? pensionAge : retireAge);
    const medicareStart = healthOn ? Math.max(65, married ? 65 - ageGap : 65) : retireAge;
    const workEnd = partnerRetire != null && partnerPayNet > 0 ? partnerRetire - ageGap : retireAge;
    const loanEnd = loan && loanIn !== "unknown" ? Math.ceil(loan.endAge - 0.05) : retireAge;
    const settled = Math.min(Math.max(incomeStart, medicareStart, workEnd, loanEnd, early ? 60 : retireAge), Math.max(incomeStart, medicareStart, workEnd, C.planToAge() - 1));
    // When they count on less Social Security from a later year, savings have to cover the smaller benefit, so the steady year waits for it.
    const cutStart = ssAnnual > 0 && Number(p.ssCutPct) > 0 ? ssInfo.cutFrom : 0, stableAge = cutStart > settled && cutStart < C.planToAge() ? cutStart : settled;
    const late = pensionFlat ? drawWith(stableAge, penOver(stableAge)) : drawDetail(stableAge);
    const lateDraw = late.draw;
    // The target is the steady withdrawal at the withdrawal rate, plus the extra each earlier year needs
    // above it: the usual "bridge" to Social Security. v14 and v15 added the full withdrawal for those years on
    // top of the steady amount, counting the steady part of them twice. In today's dollars.
    let bridgeExtra = 0, bridgeYears = 0;
    for (let a = retireAge; a < stableAge; a++) {
      const extra = drawForAge(a) - lateDraw;
      if (extra >= 1) { bridgeExtra += extra; bridgeYears++; }
    }
    const targetNestEgg = lateDraw / wr + bridgeExtra;
    const bridgeBefore = bridgeYears === 0 ? "" : ssFullAge === settled ? "Social Security starts" : pensionAnnual > 0 && pensionAge === settled ? "your pension starts" : healthOn && medicareStart === settled ? "Medicare starts" :
      loanEnd === settled ? "your mortgage is paid off" : early && settled === 60 ? "your retirement accounts open up" : "all your income has started";
    // The same plan in your current state, to show what a move in retirement is worth. Every retirement
    // year to the plan-to age, figured the same way in both states (without a partner's pay or the Medicare
    // surcharge), and the target nest egg each state needs. Worked out only when a page asks for it.
    let moveMemo: ReturnType<RetirementGoal["moveCompare"]> | undefined;
    const moveCompare = () => {
      if (moveMemo !== undefined) return moveMemo;
      if (!(p.retireTaxes !== false && tax.stateCode && retireCode && !sameState)) return (moveMemo = null);
      const endAge = Math.max(retireAge + 1, C.planToAge());
      const steadyAge = Math.min(stableAge, endAge - 1);
      const run = (code: string) => {
        const draws: Record<number, number> = {};
        let taxSum = 0;
        for (let a = retireAge; a < endAge; a++) {
          const c = ctxFor(code, a);
          c.spend = Math.max(0, livingAt(a) + drawDetail(a).health - drawDetail(a).irmaa - tax.taxFreeAnnual);
          const res = retirementDraw(c, ssAt(a), penAt(a));
          draws[a] = res.draw;
          taxSum += res.total;
        }
        let steadyDraw = draws[steadyAge], extra = 0;
        if (pensionFlat) {
          const c = ctxFor(code, steadyAge);
          c.spend = Math.max(0, livingAt(steadyAge) + healthAt(steadyAge).cost - tax.taxFreeAnnual);
          steadyDraw = retirementDraw(c, ssAt(steadyAge), penOver(steadyAge)).draw;
        }
        for (let a = retireAge; a < steadyAge; a++) extra += Math.max(0, draws[a] - steadyDraw);
        return { target: steadyDraw / wr + extra, avgTax: taxSum / (endAge - retireAge) };
      };
      const move = run(retireCode), stay = run(tax.stateCode);
      return (moveMemo = { nest: move.target - stay.target, taxPerYear: move.avgTax - stay.avgTax });
    };
    const health = {
      on: healthOn, pre65PerPerson: pre65, partBMonthly: med.partB,
      atRetire: steady.health, later: late.health, irmaaLater: late.irmaa,
      preYears: healthOn ? Math.max(0, Math.min(65, stableAge) - retireAge) : 0,
      people: married ? 2 : 1, source: med.source
    };
    const partnerWork = { retireAge: partnerRetire, yourAgeThen: partnerRetire != null ? partnerRetire - ageGap : null, payNet: partnerPayNet, years: partnerRetire != null && partnerPayNet > 0 ? Math.max(0, partnerRetire - ageGap - retireAge) : 0 };

    const annualContrib =
      tax.k401EmployeeAnnual + tax.k457Annual +
      tax.k401EmployerMatch +
      tax.partnerK401Employee + tax.partnerMatch + tax.partnerProfitSharing + tax.profitSharing +
      Math.max(0, Number(p.iraAnnualContrib) || 0) +
      (tax.hsaEligible ? Math.max(0, Number(p.hsaAnnualContrib) || 0) : 0) +
      tax.extraContrib + tax.saver.match +
      Math.max(0, Number(p.planMonthlyContrib) || 0) * 12;

    // A known raise changes what goes into workplace plans from the year it starts (the deferral and
    // match are percentages of pay). Year y of the plan is the year from age + y - 1 to age + y.
    const raise = knownRaise(p, tax);
    // Once your partner stops, what they put in ends, along with what your pay alone can't keep up.
    const contribAt = (y: number) => annualContrib + (raise && y >= raise.inYears ? raise.extra : 0) - (partnerFirst && y > partnerFirst.inYears ? partnerFirst.saving + partnerFirst.short : 0);
    const trajectory = [];
    // Spare cash comes along at its value today: it's counted as keeping up with prices and no more.
    let bal = t.totalInvestments;
    for (let y = 0; y <= years; y++) {
      trajectory.push({ age: age + y, balance: bal + t.spareCash, invested: bal, target: targetNestEgg });
      bal = Math.max(0, bal * (1 + r) + contribAt(y + 1));
    }

    const projected = trajectory[trajectory.length - 1].balance;
    const shortfall = Math.max(0, targetNestEgg - projected);
    const surplus = Math.max(0, projected - targetNestEgg);
    const fvFactor = r > 0 ? (Math.pow(1 + r, years) - 1) / r : years;
    const extraAnnualNeeded = shortfall > 0 && fvFactor > 0 ? shortfall / fvFactor : 0;

    // Enough invested to stop saving (often called Coast FIRE): the amount invested today that grows to the target by retirement with no more contributions.
    const coastNumber = Math.max(0, targetNestEgg - t.spareCash) / Math.pow(1 + r, years);

    return {
      age,
      retireAge,
      years,
      coastNumber,
      coastReached: t.totalInvestments >= coastNumber,
      pensionAnnual,
      pensionAge,
      pensionFlat,
      realReturnPct: r * 100,
      withdrawalRatePct: wr * 100,
      goalAnnualSpend,
      ssAnnual,
      ssInfo,
      ssClaimAge,
      partnerSsClaimAge: ssInfo.partnerClaimAge,
      ssAt,
      ssFullAge,
      netSpendFromPortfolio,
      taxInRetirement: steady,
      lateDetail: late,
      retireTaxesOn: p.retireTaxes !== false,
      retireStateCode: retireCode,
      retireStateName: retireCode ? C.STATE_TAX[retireCode].n : "",
      moveCompare,
      preTaxShare: mix.preTaxShare,
      brokerageShare: mix.brokerageShare,
      spareCash: t.spareCash,
      mortgage: loan ? { endAge: loan.endAge, yearly: loan.yearly, counted: loanIn as "unknown" | "yes" | "no" } : null,
      early,
      contribPre: mix.contribPre,
      preTaxNow: mix.preTaxNow,
      drawForAge,
      drawDetail,
      drawAlone,
      aloneFrom,
      health,
      partnerWork,
      stableAge,
      cutAt: stableAge > settled ? stableAge : null,
      bridgeYears,
      bridgeExtra,
      bridgeBefore,
      lateDraw,
      incomeStart,
      targetNestEgg,
      annualContrib,
      contribAt,
      partnerFirst,
      raise,
      projected,
      shortfall,
      surplus,
      monthlyGap: extraAnnualNeeded / 12,
      fundedPct: targetNestEgg > 0 ? (projected / targetNestEgg) * 100 : 100,
      trajectory
    };
  }

  function seededRandom(seed: number) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /* Each simulated year's growth, run by run (index r * years + y - 1). The random draws depend only on the
     seed and the size of the run, and the growth only on those and the yearly mean and spread, so both are made
     once and reused: the safe-spending search runs the same simulations about 17 times with only spending
     changed. The numbers are the same ones a fresh run would draw. */
  const mcCache: { zKey: string; z: Float64Array | null; gKey: string; g: Float64Array | null } = { zKey: "", z: null, gKey: "", g: null };
  function mcGrowth(seed: number, nRuns: number, years: number, mu: number[], sigma: number[]) {
    const zKey = seed + ":" + nRuns + ":" + years;
    if (mcCache.zKey !== zKey) {
      const rand = seededRandom(seed), z = new Float64Array(nRuns * years);
      for (let i = 0; i < z.length; i++) {
        const u1 = Math.max(1e-7, rand());
        const u2 = rand();
        z[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      }
      Object.assign(mcCache, { zKey, z, gKey: "" });
    }
    const gKey = zKey + "|" + mu.join() + "|" + sigma.join();
    if (mcCache.gKey !== gKey) {
      const z = mcCache.z!, g = new Float64Array(z.length);
      for (let r = 0, i = 0; r < nRuns; r++) for (let y = 1; y <= years; y++, i++) g[i] = Math.exp(mu[y] + sigma[y] * z[i]);
      Object.assign(mcCache, { gKey, g });
    }
    return mcCache.g!;
  }

  function computeMonteCarlo(profile: Profile | undefined, totals: Totals | undefined, runs: number, opts: { quiet: true } & Pick<MonteCarloOptions, "alone" | "care">): SimulatedOdds;
  function computeMonteCarlo(profile?: Profile, totals?: Totals, runs?: number, opts?: MonteCarloOptions): MonteCarlo;
  function computeMonteCarlo(profile?: Profile, totals?: Totals, runs?: number, opts?: MonteCarloOptions): MonteCarlo | SimulatedOdds {
    const p = profile || C.state.profile;
    const t = totals || computeTotals();
    const goal = computeRetirementGoal(p, t);

    const nRuns = runs || 600;
    const endAge = C.planToAge();
    const totalYears = Math.max(5, endAge - goal.age);
    const fixedW = opts && Number.isFinite(opts.stockW) ? clamp(opts.stockW!, 0, 1) : null;
    // Centered on the real return the person sets (the same one the projection uses), so the
    // slider moves the odds too. Year-to-year swings still come from the stock/bond mix: a standard deviation
    // of about 4% a year for all bonds up to 17% for all stocks, after inflation.
    // Returns are lognormal, with the person's return as the typical (median) yearly growth. A typical run
    // then compounds at exactly that rate, as the straight-line projection does (swings pull compound growth
    // below a bell curve's average by about half the variance a year). The log standard deviation is solved so
    // that yearly returns have the stated spread.
    // The swings follow the model mix as it eases toward bonds (85% stocks far from retirement, 50% at
    // retirement, 45% after), instead of keeping today's mix for the whole plan. A fixed mix passed in opts
    // (the bad-year check uses what you hold) still applies to every year.
    // A fixed mix that holds more or less stock than the plan's mix that year earns more or less, by the
    // stock premium above.
    const meanRet = goal.realReturnPct / 100;
    const muByYear = [0], sigmaByYear = [0];
    for (let y = 1; y <= totalYears; y++) {
      const planW = modelStockPct(p, goal.age + y - 1) / 100;
      const w = fixedW != null ? fixedW : planW;
      const ret = Math.max(-0.02, meanRet + (w - planW) * STOCK_PREMIUM);
      const vol = 0.04 + w * 0.13;
      muByYear.push(Math.log(1 + ret));
      sigmaByYear.push(Math.sqrt(Math.log((1 + Math.sqrt(1 + 4 * Math.pow(vol / (1 + ret), 2))) / 2)));
    }
    const g = mcGrowth(104729 + (C.ui.mcRunNonce || 0) * 7919, nRuns, totalYears, muByYear, sigmaByYear);
    const quiet = !!(opts && opts.quiet);   // odds only, for the safe-spending search: no percentile bands
    const alone = opts && opts.alone;       // one of a couple living on it from an age on
    // Years of care late in life, on top of the usual spending. Tax on taking it out isn't added, since care costs are mostly deductible.
    const care = opts && opts.care, careFrom = care ? clamp(care.from, Math.max(goal.age, goal.retireAge), Math.max(goal.retireAge, endAge - care.years)) : 0;
    const byYear = Array.from({ length: totalYears + 1 }, (): number[] => []);
    let successCount = 0;

    for (let r = 0; r < nRuns; r++) {
      let bal = t.totalInvestments, cash = goal.spareCash;   // spare cash sits out the markets until it's needed
      let survived = true;
      if (!quiet) byYear[0].push(bal + cash);
      for (let y = 1; y <= totalYears; y++) {
        const curAge = goal.age + y;
        const growth = g[r * totalYears + y - 1];
        // The year runs from age curAge - 1 to curAge. Social Security and the pension count from the
        // year they start. A retirement year's withdrawal comes out at
        // its start, before that year's return, the cautious convention; savings go in at the end of the year.
        if (curAge <= goal.retireAge) {
          bal = Math.max(0, bal * growth + goal.contribAt(y));
        } else {
          const need = alone && curAge - 1 >= alone.at ? goal.drawAlone(curAge - 1, alone.left, alone.share).draw : goal.drawForAge(curAge - 1) + (care && curAge - 1 >= careFrom && curAge - 1 < careFrom + care.years ? care.cost : 0);
          // Investments go first, and spare cash covers what they can't.
          if (bal + cash < need) { bal = cash = 0; survived = false; }
          else { cash -= Math.max(0, need - bal); bal = Math.max(0, bal - need) * growth; }
        }
        if (!quiet) byYear[y].push(bal + cash);
      }
      if (survived) successCount++;
    }
    if (quiet) return { runs: nRuns, successRatePct: (successCount / nRuns) * 100, endAge };

    const ages = [];
    const p10: number[] = [];
    const p50: number[] = [];
    const p90: number[] = [];
    for (let y = 0; y <= totalYears; y++) {
      const arr = byYear[y].sort((a, b) => a - b);
      ages.push(goal.age + y);
      p10.push(arr[Math.floor(nRuns * 0.10)]);
      p50.push(arr[Math.floor(nRuns * 0.50)]);
      p90.push(arr[Math.floor(nRuns * 0.90)]);
    }

    // Sequence-of-returns stress test: -30% crash in year 1 of retirement
    let crashBal = goal.projected - goal.spareCash, crashCash = goal.spareCash;
    let crashDepleteAge = null;
    for (let curAge = goal.retireAge + 1; curAge <= endAge; curAge++) {
      const yrIdx = curAge - goal.retireAge;
      const shockRet = yrIdx === 1 ? -0.30 : (yrIdx === 2 ? -0.05 : meanRet);
      const need = goal.drawForAge(curAge - 1);
      if (crashDepleteAge === null && crashBal + crashCash < need) { crashDepleteAge = curAge; crashBal = crashCash = 0; }
      if (crashDepleteAge === null) { crashCash -= Math.max(0, need - crashBal); crashBal = Math.max(0, crashBal - need) * (1 + shockRet); }
    }

    const successRatePct = (successCount / nRuns) * 100;
    const result = {
      runs: nRuns,
      successRatePct,
      ages,
      p10,
      p50,
      p90,
      medianEnd: p50[p50.length - 1],
      p10End: p10[p10.length - 1],
      crashEndBalance: Math.max(0, crashBal + crashCash),
      crashDepleteAge,
      endAge
    };
    return result;
  }

  /* A couple's plan once one of them has died, both ways round. The odds everywhere else have you both living to the end, which
     counts two Social Security benefits and a joint return the whole way. A survivor keeps the larger benefit, files alone, and
     spends less, though not half. `at` is your age when it happens, whichever of you it is. */
  function computeSurvivor(profile?: Profile, totals?: Totals): SurvivorPlan | null {
    const p = profile || C.state.profile, t = totals || computeTotals();
    if (p.filingStatus !== "mfj") return null;
    const goal = computeRetirementGoal(p, t), from = goal.aloneFrom!, last = C.planToAge() - 1;
    if (from > last) return null;
    const at = clamp(Math.round(Number(p.survivorAge) || 80), from, last), share = clamp(Number(p.survivorSpendPct) || 80, 40, 100) / 100;
    const run = (left: Survivor) => ({ ...goal.drawAlone(at, left, share), left, odds: computeMonteCarlo(p, t, 600, { quiet: true, alone: { left, at, share } }).successRatePct });
    return { at, from, last, share, spend: goal.goalAnnualSpend * share, together: goal.drawForAge(at), taxTogether: goal.drawDetail(at).total, pensionTogether: goal.drawDetail(at).pension, ssTogether: goal.ssAt(at), partner: run("partner"), you: run("you") };
  }

  /* The yearly spending (after tax, today's dollars) that keeps `targetPct` odds in the same
     600 simulations. Odds fall as spending rises, so a bisection settles in about a dozen runs. */
  function computeSafeSpend(profile?: Profile, totals?: Totals, targetPct?: number) {
    const p = profile || C.state.profile;
    const t = totals || computeTotals();
    const want = targetPct || 90;
    const odds = (spend: number) => computeMonteCarlo(Object.assign({}, p, { goalAnnualSpend: spend }), t, 600, { quiet: true }).successRatePct;
    let lo = 12000, hi = Math.max(24000, (Number(p.goalAnnualSpend) || 60000) * 2);
    if (odds(lo) < want) return { spend: 0, below: lo, targetPct: want };
    for (let i = 0; i < 4 && odds(hi) >= want; i++) hi *= 2;
    for (let i = 0; i < 12 && hi - lo > 250; i++) {
      const mid = (lo + hi) / 2;
      if (odds(mid) >= want) lo = mid; else hi = mid;
    }
    return { spend: Math.floor(lo / 500) * 500, targetPct: want };
  }

  /* Your benefit at 62, 67, 70 and your own claiming age, with your partner's claiming age held where it is.
     Break-even: the age when total benefits from waiting catch up with claiming earlier, not counting interest
     or taxes. Married couples also get each spouse's amount and the survivor's. */
  function computeSocialSecurityComparison(profile?: Profile) {
    const p = profile || C.state.profile;
    const yours = clamp(Number(p.ssClaimAge) || 67, 62, 70);
    const chosen = socialSecurity(p, yours);
    const youAt = (age: number) => socialSecurity(p, age, chosen.partnerClaimAge).you;
    const a62 = youAt(62);
    const a67 = youAt(67);
    const a70 = youAt(70);
    // On your own benefit, where the cut and the credits set the answer (about 78.7 and 82.5).
    const f62 = ssClaimFactor(62), f70 = ssClaimFactor(70);
    const be67vs62 = Math.round(67 + (f62 * 5) / (1 - f62));
    const be70vs67 = Math.round(70 + 3 / (f70 - 1));
    return {
      a62, a67, a70, atYours: chosen.you,
      info: chosen,
      partnerAt: chosen.partner,
      household: chosen.total,
      be67vs62,
      be70vs67
    };
  }

  function computeRmdProjection(profile?: Profile, totals?: Totals) {
    const p = profile || C.state.profile;
    const t = totals || computeTotals();
    const curYear = C.getActiveTaxYear();
    const birthYear = curYear - (Number(p.age) || 32);
    const rmdStartAge = birthYear >= 1960 ? 75 : 73;

    // Only pre-tax money has required withdrawals (Roth 401(k) money stopped needing them in 2024).
    // The person's real return, and after retirement the pre-tax part of the same
    // withdrawals the projection uses, so spending from 60 to 75 shrinks the balance. Today's dollars.
    const goal = computeRetirementGoal(p, t);
    const r = goal.realReturnPct / 100;
    const age = Number(p.age) || 32;
    const preTaxDraw = (a: number) => (goal.drawForAge(a) || 0) * goal.preTaxShare;
    let preTaxBal = goal.preTaxNow;
    for (let a = age; a < rmdStartAge; a++) {
      preTaxBal = a < goal.retireAge ? preTaxBal * (1 + r) + goal.contribPre - (goal.partnerFirst && a >= goal.partnerFirst.yourAge ? goal.partnerFirst.pre : 0) : Math.max(0, preTaxBal * (1 + r) - preTaxDraw(a));
    }

    const schedule = [];
    let bal = preTaxBal;
    for (let a = rmdStartAge; a <= Math.min(90, rmdStartAge + 10); a++) {
      const div = C.IRS_TABLE_III[a] || 12.2;
      const rmd = bal / div;
      const out = a >= goal.retireAge ? Math.max(rmd, preTaxDraw(a)) : rmd;
      schedule.push({ age: a, divisor: div, balance: bal, rmd, spendingDraw: a >= goal.retireAge ? preTaxDraw(a) : 0 });
      bal = Math.max(0, (bal - out) * (1 + r));
    }
    return { birthYear, rmdStartAge, projectedPreTaxAtRmd: preTaxBal, schedule, realReturnPct: goal.realReturnPct, retireAge: goal.retireAge };
  }

  /* What cashing out an old 401(k) would cost this year. The whole amount is taxable income (federal,
     state and local, figured by running your return again with it added), plus the 10% additional tax before
     59 1/2 (IRC 72(t)) unless you left that employer in or after the year you turned 55; Cairn can't know when
     you left, so `penaltyMaybe` flags ages 55 to 59. The plan withholds 20% of it up front (IRS Topic 413),
     which counts toward the tax rather than adding to it. */
  function cashOutCost(p: Profile, amount: number) {
    const amt = Math.max(0, Number(amount) || 0);
    const base = computeTaxProfile(p);
    const withIt = computeTaxProfile(p, { other: amt });
    const incomeTax = Math.max(0, withIt.incomeTax - base.totalIncomeTax);
    const age = clamp(Number(p.age) || 32, 18, 95);
    const penalty = age < 60 ? 0.10 * amt : 0;
    return { amount: amt, incomeTax, penalty, penaltyMaybe: age >= 55 && age < 60, under59: age < 60, total: incomeTax + penalty,
      withheld: 0.20 * amt, keep: amt - incomeTax - penalty };
  }

  function computeFeeDrag(invested: number, feePct: number, lowFeePct: number, years: number, returnPct: number) {
    const bal = Math.max(0, Number(invested) || 0);
    const yrs = clamp(Number(years) || 25, 1, 50);
    const gross = clamp(Number(returnPct) || 6.5, 1, 14) / 100;
    const fHigh = clamp(Number.isFinite(Number(feePct)) ? Number(feePct) : 0.65, 0, 3) / 100;   // A 0% fee stays 0%
    const fLow = clamp(Number(lowFeePct) || 0.05, 0, 1) / 100;
    // A fund's fee comes out of its balance, so a year multiplies by (1 + return) x (1 - fee).
    const endHigh = bal * Math.pow((1 + gross) * (1 - fHigh), yrs);
    const endLow = bal * Math.pow((1 + gross) * (1 - fLow), yrs);
    return {
      years: yrs,
      endHigh,
      endLow,
      lifetimeCost: Math.max(0, endLow - endHigh)
    };
  }

  /* The same balance grown two ways: left in the plan's own funds, or moved to a brokerage window that holds index funds and
     charges a flat fee. The flat fee comes out as dollars at the end of each year. It's never turned into a percentage, because
     the same dollars are a smaller share of a bigger balance. Growth is after inflation, so the fee is taken to keep up with
     prices. A window can't fall below zero. `paysFrom` is the balance where a year of cheaper funds covers a year of the fee;
     below it, waiting beats opening one. It's Infinity when the window's funds aren't cheaper. */
  function computeWindowGain(moved: number, planFeePct: number, indexFeePct: number, flatFee: number, years: number, returnPct: number) {
    const bal = Math.max(0, Number(moved) || 0), flat = Math.max(0, Number(flatFee) || 0);
    const yrs = clamp(Math.round(Number(years) || 25), 1, 50);
    const gross = clamp(Number(returnPct) || 6.5, 1, 14) / 100;    // the same limits as computeFeeDrag
    const planFee = clamp(Number(planFeePct) || 0, 0, 100) / 100, indexFee = clamp(Number(indexFeePct) || 0, 0, 100) / 100;
    let endPlan = bal, endWindow = bal;
    for (let y = 0; y < yrs; y++) {
      endPlan *= (1 + gross) * (1 - planFee);
      endWindow = Math.max(0, endWindow * (1 + gross) * (1 - indexFee) - flat);
    }
    return { years: yrs, endPlan, endWindow, gain: endWindow - endPlan, paysFrom: planFee > indexFee ? flat / (planFee - indexFee) : Infinity };
  }

  /* One fee for everything invested. Accounts with fund fees entered under My funds use
     their blended fee; the rest (brokerage, accounts without fees) use the typed average fee. */
  function effectiveFee(profile?: Profile) {
    const p = profile || C.state.profile;
    const t = computeTotals();
    const port = computePortfolioBreakdown();
    const typed = clamp(Number(p.feePct) || 0, 0, 3);
    let covered = 0, cost = 0;
    (Object.keys(port.accounts) as AccountKey[]).forEach((k) => {
      const a = port.accounts[k]!;
      if (a.mix && a.mix.er != null) { const d = a.balance * a.mix.erCoverage!; covered += d; cost += d * a.mix.er; }
    });
    const invested = Math.max(t.totalInvestments, covered);
    if (!covered || invested <= 0) return { pct: typed, typed, fromFundsShare: 0 };
    return { pct: (cost + (invested - covered) * typed) / invested, typed, fromFundsShare: covered / invested };
  }

  /* "100% of the first 3% of pay, then 50% of the next 2%" */
  function matchText(p: Profile) {
    const r1 = Number(p.k401MatchRatePct) || 0, c1 = Number(p.k401MatchCapPct) || 0;
    const r2 = Number(p.k401Match2RatePct) || 0, c2 = Number(p.k401Match2CapPct) || 0;
    const r3 = Number(p.k401Match3RatePct) || 0, c3 = Number(p.k401Match3CapPct) || 0, max = Number(p.k401MatchMaxDollars) || 0;
    if (!r1 || !c1) return "No match entered";
    if (Number(p.k401MatchInDollars)) return r1 + "% of the first " + C.fmtMoney(c1) + " you put in" + (r2 > 0 && c2 > 0 ? ", then " + r2 + "% of the next " + C.fmtMoney(c2) : "") +
      (r3 > 0 && c3 > 0 ? ", then " + r3 + "% of the next " + C.fmtMoney(c3) : "") + (max > 0 ? ", up to " + C.fmtMoney(max) + " a year" : "");
    return (c1 >= 100 ? r1 + "% of what you put in" : r1 + "% of the first " + c1 + "% of pay") + (r2 > 0 && c2 > 0 ? ", then " + r2 + "% of the next " + c2 + "%" : "") +
      (r3 > 0 && c3 > 0 ? ", then " + r3 + "% of the next " + c3 + "%" : "") + (max > 0 ? ", up to " + C.fmtMoney(max) + " a year" : "");
  }

  function buildSixPagePlan(): PlanResult {
    const M = C.fmtMoney;
    // Percentage points of pay: "1 point", "1.5 points".
    const pts = (x: number) => { const r = Math.round(x * 10) / 10; return (r % 1 ? r.toFixed(1) : String(r)) + (r === 1 ? " point" : " points"); };
    const p = C.state.profile;
    const totals = computeTotals();
    const tax = computeTaxProfile(p);
    const liq = computeLiquidity("current"), cashNow: [string, string][] = [["Cash now", M(totals.cash)], ...(liq.forGoals > 0 ? [["Of that, for your goals", M(liq.forGoals)] as [string, string]] : [])];
    const alloc = computeTargetAllocation(p);
    const port = computePortfolioBreakdown();
    const debtOpt = computeDebtPayoff(payoffDebts(), p.debtExtraMonthly);
    const yearsToRetire = Math.max(1, (Number(p.retireAge) || 62) - (Number(p.age) || 32));
    const stoppedNow = stopAge(p, Number(p.age) || 32) <= (Number(p.age) || 32);    // fees are then counted for a year

    // High-APR rate is the balance-weighted APR of debts at 7% or more.
    let highW = 0;
    payoffDebts().forEach((d) => { const a = Number(d.apr) || 0; if (a >= 7) highW += (Number(d.balance) || 0) * a; });
    const highAprRate = totals.highAprDebt > 0 ? highW / totals.highAprDebt : 0;

    // Plan items shared by the Plan page and Overview
    const actions = [];
    if (tax.matchGap > 0) {
      actions.push({
        id: "act_match",
        math: [["Your pay", M(Number(p.income) || 0)], ["You put in", (Number(p.k401DeferralPct) || 0) + "% of pay"], ["Employer adds", matchText(p)], ["Match you get now", M(tax.k401EmployerMatch)], ["Full match available", M(tax.k401MaxMatch)], ["Difference", M(tax.matchGap) + " a year"]],
        priority: 1,
        title: "Get your full 401(k) match",
        impact: C.fmtMoney(tax.matchGap) + " a year left on the table",
        detail: "Raise your 401(k) contribution by " + pts(tax.k401NeedMoreDeferralPct) + " to reach the " + tax.k401FullMatchPct + "% of pay your employer matches.",
        tab: "taxes"
      });
    }
    if (tax.partnerMatchGap > 0) {
      actions.push({
        id: "act_partner_match",
        priority: 1,
        title: "Get your partner's full match",
        impact: C.fmtMoney(tax.partnerMatchGap) + " a year left on the table",
        detail: "Your partner can raise their " + tax.partnerPlanName + " contribution by " + pts(tax.partnerNeedMoreDeferralPct) + " to reach the full employer match.",
        math: [["Partner's pay", M(tax.partnerIncome)], ["They put in", (Number(p.partnerDeferralPct) || 0) + "% of pay"], ["Employer adds", (Number(p.partnerMatchRatePct) || 0) + "% of that, up to " + (Number(p.partnerMatchCapPct) || 0) + "% of pay"], ["Match now", M(tax.partnerMatch)], ["Full match", M(tax.partnerMaxMatch)], ["Difference", M(tax.partnerMatchGap) + " a year"]],
        tab: "taxes"
      });
    }
    if (liq.runwayMonths < 1) {
      actions.push({
        id: "act_starter_cash",
        math: [["Essential spending", M(liq.essUsed) + " a month"], ...cashNow, ["Still needed for one month", M(Math.max(0, liq.essUsed - liq.cash))]],
        priority: 2,
        title: "Build one month of cash first",
        impact: C.fmtMoney(Math.max(0, liq.essUsed - liq.cash)) + " to go",
        detail: "Keep one month of essential spending in cash before putting extra money toward debt or investing.",
        tab: "cash"
      });
    }
    // The government's half of the first $2,000, for whoever hasn't put that much in: you first, then your partner. Under 20 cents on the
    // dollar it isn't worth going ahead of debt and an emergency fund, so there's no step for it.
    if (tax.saver.rate >= 0.2) {
      const own = tax.k401EmployeeAnnual + tax.k457Annual + tax.iraContrib, theirs = tax.partnerK401Employee + tax.partnerIraContrib;
      const forYou = own < 2000 && tax.yourIncome + tax.seNet > 0, add = forYou ? 2000 - own : tax.partnerIncome > 0 ? Math.max(0, 2000 - theirs) : 0, key = forYou ? "iraAnnualContrib" : "partnerIraAnnualContrib";
      const next = add > 0 ? computeTaxProfile(Object.assign({}, p, { [key]: (forYou ? tax.iraContrib : tax.partnerIraContrib) + add })) : tax, gain = next.saver.match + next.saversCredit - tax.saver.match - tax.saversCredit;
      const match = !!C.getActiveIrs().saver.match;
      if (gain >= 50) actions.push({
        id: "act_savers",
        math: [["You put in" + (forYou ? "" : ", your partner"), M(forYou ? own : theirs)], ["Counted, at most", M(2000)], [match ? "Matched at your income" : "Credited at your income", C.fmtPct(tax.saver.rate * 100)], [match ? "Added by the government" : "Off your tax", M(gain) + " a year"]],
        priority: 2.2,
        title: match ? "Get the full Saver's Match" : "Get the full Saver's Credit",
        impact: M(gain) + " a year from the government",
        detail: (forYou ? "Put" : "Have your partner put") + " " + M(add) + " more into an IRA or a plan at work this year. " + (match ? "From 2027 the government adds up to half of the first $2,000, paid into the account after you file." : "The government takes up to half of the first $2,000 off your tax.") + " It isn't for full-time students or anyone claimed as a dependent.",
        tab: "accounts"
      });
    }
    if (totals.highAprDebt > 0) {
      actions.push({
        id: "act_high_apr",
        math: [["Balances at 7% APR or more", M(totals.highAprDebt)], ["Their average APR", C.fmtPct(highAprRate)], ["Interest they cost each year", "about " + M(totals.highAprDebt * highAprRate / 100)], ["Why first", "Paying them off earns that rate back with no market risk"]],
        priority: 3,
        title: "Pay off debt above 7% APR",
        impact: C.fmtMoney(totals.highAprDebt) + " at " + C.fmtPct(highAprRate) + " average APR",
        detail: "Every dollar paid toward this debt earns its interest rate back, risk-free. Pay the highest rate first.",
        tab: "debts"
      });
    }
    if (liq.cashGap > 0) {
      actions.push({
        id: "act_emergency_cash",
        math: [["Essential spending", M(liq.essUsed) + " a month"], ["Goal", liq.targetMonths + " months = " + M(liq.targetCash)], ...cashNow, ["Still needed", M(liq.cashGap)]],
        priority: 4,
        title: "Grow your emergency fund to " + liq.targetMonths + " months",
        impact: C.fmtMoney(liq.cashGap) + " to go",
        detail: "Aim for " + C.fmtMoney(liq.targetCash) + " in a high-yield savings account or 3-month T-bills (about " + liq.tbillPct.toFixed(2) + "% today).",
        tab: "cash"
      });
    }
    if (liq.idleCash > 3000) {
      actions.push({
        id: "act_idle_cash",
        math: [["Cash now", M(totals.cash)], ["Keep in checking (1.5 months)", M(liq.essUsed * 1.5)], ["Idle cash", M(liq.idleCash)], ["T-bill yield minus checking (0.10%)", C.fmtPct(liq.tbillPct - 0.10, 2)], ["Extra interest", M(liq.extraTbillYield) + " a year"]]
          .concat(tax.stateCode && tax.stateMarginalPct > 0 ? [["State tax T-bills avoid", "about " + M(liq.idleCash * liq.tbillPct / 100 * tax.stateMarginalPct / 100) + " a year at " + tax.stateName + "'s " + C.fmtPct(tax.stateMarginalPct, 2) + " rate"]] : []),
        priority: 5,
        title: "Put idle cash to work",
        impact: "About " + C.fmtMoney(liq.extraTbillYield) + " a year more interest",
        detail: "Keep about 1.5 months in checking and move " + C.fmtMoney(liq.idleCash) + " to a high-yield account or T-bills, which are free of state tax.",
        tab: "cash"
      });
    }
    if (tax.hsaEligible && tax.hsaGap > 0) {
      const hsaStateTaxed = tax.state && C.STATE_TAX[tax.stateCode].noHsa;
      // The whole return figured again with the extra contribution, not one rate times the amount.
      const hsaSaves = taxSavedBy(p, tax, { hsa: tax.hsaGap });
      actions.push({
        id: "act_hsa",
        math: [[tax.year + " HSA limit", M(tax.hsaLimit)], ["You put in", M(Number(p.hsaAnnualContrib) || 0)], ["Room left", M(tax.hsaGap)],
          ["Income tax it saves", "about " + M(hsaSaves) + (hsaStateTaxed ? ", federal only: " + tax.stateName + " taxes HSA money" : "")]],
        priority: 6,
        title: "Use the rest of your " + tax.year + " HSA room",
        impact: C.fmtMoney(tax.hsaGap) + " left",
        detail: "HSA money goes in, grows and comes out for health costs without tax. The " + tax.year + " limit is " + C.fmtMoney(tax.hsaLimit) + ".",
        tab: "taxes"
      });
    }
    if ((Number(p.iraAnnualContrib) || 0) < tax.iraLimit) {
      actions.push({
        id: "act_ira",
        math: [[tax.year + " IRA limit", M(tax.iraLimit)], ["You put in", M(Number(p.iraAnnualContrib) || 0)], ["Room left", M(Math.max(0, tax.iraLimit - (Number(p.iraAnnualContrib) || 0)))], ["Income counted for the Roth limit", M(tax.magiBeforeIra)], ["Roth phase-out range", M(tax.rothPhaseOut[0]) + " to " + M(tax.rothPhaseOut[1])]],
        priority: 7,
        title: tax.iraTraditional && tax.iraDeductShare > 0 ? "Fund your " + tax.year + " traditional IRA" : tax.rothStatus === "Backdoor Roth" ? "Do a backdoor Roth IRA for " + tax.year : "Fund your " + tax.year + " Roth IRA",
        impact: C.fmtMoney(Math.max(0, tax.iraLimit - (Number(p.iraAnnualContrib) || 0))) + " of room left",
        detail: tax.iraTraditional && tax.iraDeductShare > 0
          ? "You chose traditional, and " + (tax.iraDeductShare >= 1 ? "all" : Math.round(tax.iraDeductShare * 100) + "%") + " of it is deductible at your income. Growth is taxed only when you withdraw."
          : tax.proRataWarning
          ? "You have a traditional IRA balance, so check the pro-rata rule before converting."
          : "Growth is tax-free, and you can take out what you put in at any time without penalty.",
        tab: "taxes"
      });
    }
    // A retirement shortfall and a full 401(k) become moves too.
    const goal = computeRetirementGoal(p, totals);
    const mc = C.M ? C.M.mc() : computeMonteCarlo(p, totals, 600);
    const pay = Number(p.income) || 0;
    if (goal.shortfall > 0 && goal.monthlyGap >= 25) {
      const pctOfPay = pay > 0 ? (goal.monthlyGap * 12 / pay) * 100 : 0;
      actions.push({
        id: "act_retire_gap",
        math: [["Target at " + goal.retireAge, M(goal.targetNestEgg)], ["Projected at " + goal.retireAge, M(goal.projected)], ["Gap", M(goal.shortfall)],
          ["Years to grow", String(goal.years)], ["Real return", C.fmtPct(goal.realReturnPct, 1)], ["Monthly saving that closes it", M(goal.monthlyGap)],
          ["Odds now", Math.round(mc.successRatePct) + "% of simulations last to " + C.planToAge()]],
        priority: 7.5,
        title: "Save " + M(Math.ceil(goal.monthlyGap / 10) * 10) + " more a month for retirement",
        impact: M(goal.shortfall) + " short of your target at " + goal.retireAge,
        detail: "Your savings are on course for " + M(goal.projected) + " by " + goal.retireAge + ", short of the " + M(goal.targetNestEgg) + " target." +
          (pctOfPay > 0 ? " That's about " + pctOfPay.toFixed(1) + "% more of your pay." : "") + " Retiring later or spending less in retirement closes it too.",
        tab: "retirement"
      });
    }
    const k401Room = Math.max(0, tax.k401Limit - tax.k401EmployeeAnnual);
    // Above the Roth catch-up pay threshold only the base limit can be pre-tax, so the tax figure counts
    // just that part of the room.
    const preTaxRoom = tax.mandatoryRothCatchUp ? Math.max(0, Math.min(k401Room, tax.k401Limit - tax.k401CatchUp - tax.k401PreTaxYou)) : k401Room;
    const earlierRungsDone = tax.matchGap <= 0 && totals.highAprDebt <= 0 && liq.cashGap <= 0 &&
      !(tax.hsaEligible && tax.hsaGap > 0) && (Number(p.iraAnnualContrib) || 0) >= tax.iraLimit;
    if (pay > 0 && k401Room > 0 && earlierRungsDone && (goal.shortfall > 0 || mc.successRatePct < 85)) {
      actions.push({
        id: "act_401k_max",
        math: [[tax.year + " 401(k) limit for you", M(tax.k401Limit)], ["You put in", M(tax.k401EmployeeAnnual) + " (" + (Number(p.k401DeferralPct) || 0) + "% of pay)"], ["Room left", M(k401Room)],
          ["Percent of pay to max it", C.fmtPct(Math.min(100, (tax.k401Limit / pay) * 100), 1)], ["Income tax it defers now", "about " + M(taxSavedBy(p, tax, { k401: preTaxRoom })) + (preTaxRoom < k401Room ? ", on the " + M(preTaxRoom) + " that can go in pre-tax" : "")]],
        priority: 7.6,
        title: "Max out your 401(k)",
        impact: M(k401Room) + " of room left in " + tax.year,
        detail: "Your match, cash cushion, HSA and IRA are covered, and retirement still needs more. The 401(k) is the next place for it: raise your contribution toward " + C.fmtPct(Math.min(100, (tax.k401Limit / pay) * 100), 0) + " of pay. A Roth 401(k), if your plan has one, works for the same room.",
        tab: "taxes"
      });
    }
    if (port.concentrated.length > 0) {
      actions.push({
        id: "act_concentration",
        math: port.concentrated.map((c) => [c.symbol, M(c.value) + ", " + c.pct.toFixed(1) + "% of your investments"]).concat([["Guideline", "No single stock above 15%"]]),
        priority: 8,
        // A risk flag on the person's own holding, not an instruction to sell it.
        title: "Review how much is in " + port.concentrated.map((c) => c.symbol).join(" and "),
        impact: port.concentrated[0].pct.toFixed(1) + "% of your investments in " + port.concentrated[0].symbol,
        detail: "Consider keeping each individual stock below 15% of your investments. A large holding can hurt your portfolio if that company has a bad year. If you decide to reduce a position, you can do it gradually. Selling inside a tax-advantaged account generally does not create a current tax bill.",
        tab: "investments"
      });
    }
    const fee = effectiveFee();
    // No fee move from the 0.65% placeholder; only once the person has entered a fee (or a fund list).
    const feeKnown = !C.state.answered || C.state.answered["profile.feePct"] || fee.fromFundsShare > 0;
    if (fee.pct > 0.20 && feeKnown) {
      const fd = computeFeeDrag(totals.totalInvestments, fee.pct, 0.05, yearsToRetire, planReturn(p) * 100);
      actions.push({
        id: "act_fees",
        math: [["Invested today", M(totals.totalInvestments)], ["Your average fee", C.fmtPct(fee.pct, 2) + (fee.fromFundsShare > 0 ? ", blended from the funds you entered" : "")], ["Broad index fund fee", "0.05%"], ["Years to retirement", stoppedNow ? "0, so this is one year" : String(yearsToRetire)], ["Value with your fees", M(fd.endHigh)], ["Value at 0.05%", M(fd.endLow)], ["Difference", M(fd.lifetimeCost)]],
        priority: 9,
        title: "Cut your fund fees below 0.10%",
        impact: C.fmtMoney(fd.lifetimeCost) + (stoppedNow ? " more within a year" : " more by retirement"),
        detail: "Moving from " + C.fmtPct(fee.pct, 2) + " average fees to broad index funds at 0.03% to 0.05% keeps more of your growth.",
        tab: "investments"
      });
    }

    /* A brokerage window: a self-directed account inside a 401(k), 403(b) or 457(b) where you choose your own
       funds by asset class. Listed while the plan may have one (Yes or Not sure) and nothing is held there yet, when
       either (a) the plan's fee is known and above 0.20%, the balance is big enough that broad index funds at 0.05%
       already save more than a flat $100 yearly window fee (the top of the usual range, ERISA Advisory Council 2021),
       and that comes to $1,000 or more by retirement, or (b) the plan is in a target-date fund, or
       Cairn assumes one, its fee isn't known or its stocks are 10 or more points off the person's target, and the
       plan holds $50,000 or more, where a $100 window fee is 0.20% a year or less. Asset classes only, no funds. */
    const kBal = Math.max(0, Number(p.k401Balance) || 0);
    if (({ "401k": 1, "403b": 1, "457b": 1 } as Partial<Record<PlanType, number>>)[p.planType] && kBal > 0 && p.planWindow !== "no" && !(windowHoldings(p).total > 0)) {
      const km = port.accounts.k401 && port.accounts.k401.mix;
      const ownFee = km && km.er != null && km.erCoverage! >= 0.5 ? km.er : null;
      const typedKnown = !C.state.answered || C.state.answered["profile.feePct"];
      const planFee = ownFee != null ? ownFee : typedKnown ? fee.typed : null;
      const wg = planFee != null && planFee > 0.20 ? computeWindowGain(kBal, planFee, 0.05, 100, yearsToRetire, planReturn(p) * 100) : null;
      const feeCase = !!wg && wg.gain >= 1000 && kBal >= wg.paysFrom;
      const inTdf = !!km && (km.kind === "tdf" || km.kind === "assumed");
      const stocksNow = km ? Math.round((km.us + km.intl) * 100) : 0, target = port.target.stocks;
      const off = inTdf && Math.abs(stocksNow - target) >= 10;
      if (feeCase || (inTdf && kBal >= 50000 && (planFee == null || off))) {
        const yes = p.planWindow === "yes", pn = C.planName(p), P = (x: number) => C.fmtPct(x, 2);
        // Why it's listed, when that isn't the fee (the fee is the first benefit below).
        const why = !feeCase && off
          ? " " + (km.kind === "assumed" ? "Cairn assumes a target-date fund here, which would hold" : "Your target-date fund holds") + " about " + stocksNow + "% stocks, set by its year alone. Your " + C.riskLabel(p.risk) + " risk level targets " + target + "%."
          : "";
        actions.push({
          id: "act_window",
          math: feeCase
            ? [["In your " + pn, M(kBal)], [ownFee != null ? "Fee on the funds you entered" : "Your average fee", P(planFee!)], ["Broad index fund fee", "0.05%"],
               ["Window fee assumed", "$100 a year"], ["Years to retirement", String(yearsToRetire)], ["Difference by retirement", M(wg.gain)]]
            : [["In your " + pn, M(kBal)], [km!.kind === "assumed" ? "Stocks in a typical target-date fund" : "Stocks in your fund", stocksNow + "%"], ["Your target", target + "% stocks"],
               ["Your fund's fee", planFee != null ? P(planFee) : "Not entered yet"], ["Broad index fund fees", "0.09% on average, many under 0.05%"], ["Window fees, usual range", "$40 to $100 a year"]],
          priority: feeCase ? 6.4 : 6.9,
          title: yes ? (feeCase ? "Use your brokerage window for lower-cost funds" : "Consider your brokerage window") : "Check if your " + pn + " has a brokerage window",
          impact: feeCase ? "Up to " + M(wg.gain) + " more by retirement, after window fees"
            : off ? (km.kind === "assumed" ? "A typical target-date fund holds" : "Your fund holds") + " about " + stocksNow + "% stocks against your " + target + "% target"
              : "Lower fees and a mix you choose" + (yes ? "" : ", if your plan has one"),
          detail: (yes ? "Your plan has a brokerage window, a self-directed account inside it where you choose your own funds." : "Many plans include a brokerage window, a self-directed account inside the plan where you choose your own funds (Fidelity calls it BrokerageLink, Schwab calls it PCRA). Your plan's website or fee disclosure says if yours has one.") +
            why + " The plan's own index funds, if it offers them, can set your mix too, with no window fee." +
            (yes ? " Add what you hold there under your " + pn + " on Accounts, so it counts in your mix." : ""),
          weigh: {
            pros: [
              ["Lower fees", "Broad index funds averaged 0.09% a year in 2025, and many charge under 0.05% (Morningstar, 2026)" + (planFee != null ? ", against " + P(planFee) + " now." : ". Your plan's fee disclosure shows what yours costs.")],
              ["A mix that fits you", "A target-date fund sets its stocks and bonds by its year alone. Choosing asset classes yourself lets the mix follow your own risk level."],
              ["One plan across accounts", "Keep assets in the accounts that suit them. For example, you could hold bonds here and stocks in a Roth IRA."]
            ],
            cons: [
              ["You do the upkeep", "Rebalance at least once a year and move toward bonds as retirement nears. A target-date fund does both, which makes it a reasonable hands-off default."],
              ["Window fees", "Plans often charge about $40 to $100 a year for the window, and some trades cost extra (ERISA Advisory Council, 2021)."],
              ["Plan rules", "Contributions usually go to the plan's own funds first, so you move money over yourself, and some plans cap the window, often at half the balance."],
              ["Less oversight", "The plan's fiduciaries don't routinely monitor what you buy in the window."]
            ]
          },
          tab: "accounts"
        });
      }
    }

    // Moves from life.js (insurance, estate, goals, home, health, college, review), then one order.
    if (C.lifeMoves) C.lifeMoves(actions, { p, totals, tax, liq, goal, mc, port });
    actions.sort((x, y) => x.priority - y.priority);

    const doneCount = actions.filter((a) => !!C.state.completedActions[a.id]).length;

    return {
      actions,
      doneCount,
      tax,
      liq,
      alloc,
      port,
      debtOpt,
      totals,
      yearsToRetire
    };
  }

  /* Age the plan must last to (default 95, the common 30-years-past-65 horizon). */
  C.planToAge = () => clamp(Math.round(Number(C.state && C.state.profile && C.state.profile.planToAge) || 95), 85, 105);
  Object.assign(C, {
    classifySymbol,
    matchText, fundClass, computeTaxProfile, stateSummary, computeTargetAllocation, planReturn, netReturn, cashOutCost, modelStockPct,
    getHoldingQuote, computeTotals, computePortfolioBreakdown, tdfYearForAge, glideEquity, stressTest, scoreRisk,
    computeLiquidity, computeDebtPayoff, isMortgage, gainsCost, gainsRoom, interestSaves, stopAge, extraAccounts, preTaxIraYou, tradIraHousehold, rothIraHousehold,
    payoffDebts, socialSecurity, computeRetirementGoal, computeMonteCarlo, computeSocialSecurityComparison,
    computeRmdProjection, computeSafeSpend, computeSurvivor, computeFeeDrag, computeWindowGain, effectiveFee, buildSixPagePlan,
    // Not used by the pages; kept so tax tests can call them directly.
    earnedIncomeCredit, saverHelp, marketplaceCost, seniorDeduction, ssClaimFactor, computeStateTax, federalRetirementTax, fedBracketTax
  } satisfies Partial<Cairn>);
  /* Risk levels in plain words: the model mix for a level at your age, and what $10,000 in it would have
     been worth after 2008's returns (STRESS above: Callan Periodic Table). */
  C.RISK_LEVELS = [["conservative", "Conservative"], ["moderate", "Balanced"], ["growth", "Growth"]];
  C.riskLabel = (r: string) => (C.RISK_LEVELS.find((x) => x[0] === r) || C.RISK_LEVELS[1])[1];
  C.riskPlain = function (p: Profile, risk: Risk) {
    const eq = modelStockPct(Object.assign({}, p, { risk }), clamp(Number(p.age) || 32, 18, 95));
    const intl = Math.round(eq * 0.3), y = STRESS[0];
    const ret = ((eq - intl) * y.us + intl * y.intl + (100 - eq) * y.bond) / 100;
    return { stocks: eq, after: Math.round(10000 * (1 + ret) / 100) * 100 };
  };
})();
