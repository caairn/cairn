/* Cairn: state income tax tables.
   Sources (checked Dec 16, 2026):
   - Brackets, standard deductions, exemptions and average local rates: Tax Foundation, "State Individual
     Income Tax Rates and Brackets, 2026" (J. Fritts and K. Loughead, Feb 17, 2026), law as of Jan 1, 2026.
     Where the Tax Foundation shows 2025 bracket widths because 2026 indexing wasn't out (AR, CA, MA, ND, VT),
     those are what Cairn uses.
   - Retirement income exclusions: Kiplinger, "Retirement Taxes: How All 50 States Tax Retirees" (updated
     Jul 6, 2026) and "States That Won't Tax Your Retirement Income in 2026" (updated Jul 25, 2026).
   - Social Security: Kiplinger, "States That Tax Social Security Benefits in 2026" (updated Aug 12, 2026).
   - Long-term gains: Tax Foundation, "State Capital Gains Tax Rates, 2026"; Missouri DOR, "Capital Gains Subtraction FAQs";
     Mass.gov, "Massachusetts Tax Rates" (2026);
     Montana Code 15-30-2103; Vermont, 32 V.S.A. 5811(21)(B)(ii) and Schedule IN-153; North Dakota, 2025 individual income tax
     booklet, lines 6 and 13; Massachusetts, 2025 Schedule B, lines 20 and 32. Georgia DOR, "Retirement Income Exclusion", for the income it covers.
   - 2026 laws passed after that table, each retroactive to January 1, 2026: Arkansas HB 1001 (top rate
     3.9% to 3.7%), Georgia HB 463 (5.19% to 4.99%), South Carolina Act 110 (H.4216; SC DOR Information Letter
     26-20: 1.99% and 5.21%, and the SC income adjusted deduction), Utah SB 60 (4.5% to 4.45%), West Virginia SB 392
     (WV Tax Division rate table). EY Tax News alerts, March to June 2026.
   Shape, per state:
     n name; t "none" | "flat" | "grad"
     s single brackets [[start, rate]]; j joint brackets (defaults to s). Head of household uses s.
     sd standard deduction [single, joint]; utahCredit: Utah's taxpayer credit, set to its dependent exemption
     ex personal exemption [single, joint, per dependent]; exCredit: exemptions are credits; depCredit: only
       the dependent amount is a credit
     exOff [single, joint]: income where exemptions stop (IL, OR); exFade [[from, to] single, [from, to] joint]
     exSteps [single, joint]: [[agi up to, share of each exemption kept], ...], zero above the last step (MD, Tax-General 10-211)
     ret.any: the exclusion also covers investment income (GA, DE, VA)
     fedDed: federal income tax is deductible (AL)
     no401k: 401(k) deferrals are taxed (PA); noHsa: HSA contributions are taxed (CA, NJ); noPremium:
       health premiums taken from pay are taxed (NJ, Technical Bulletin TB-39(R))
     payroll {rate, cap}: state payroll tax on wages that the Tax Foundation names (CA SDI, MA PFML, WA Cares)
     ret: retirement income. "exempt" (with minAge) or excl [[minAge, amount per person]]; k401Only: the
       exclusion covers employer plans, not IRAs; pensionExempt: employer pensions are untaxed
     ss: how Social Security is taxed (see engine.js stateTaxableSS); omitted = not taxed
     gains: long-term gains, where they aren't taxed like pay. off: share left out; free: dollars left out, up to freeCap of federal taxable income;
       dividends: share of qualified dividends left out; none: no tax on any gain; cap: the top rate on them; rates: their own [low, high] rates, split where the second bracket starts
       short: added to the rate on short-term gains (MA, 8.5% against 5%)
     noLoss: a net loss from selling doesn't come off other income (NJ, PA); lossOn: only off interest and dividends, up to this much (MA)
     localPay: cities and counties tax pay alone, so not investment income or retirement money
     local: average local income tax, percent of AGI (Tax Foundation footnote, 2023 data)
     notes: what Cairn leaves out for this state */
import type { Bracket, StateRule, Cairn } from "./types";
(function () {
  "use strict";
  const C = (window.Cairn = window.Cairn || {} as Cairn);

  const NONE = (n: string, notes?: string[]): StateRule => ({ n, t: "none", notes: notes || [] });
  const flat = (rate: number): Bracket[] => [[0, rate]];

  const STATES: Record<string, StateRule> = {
    AL: { n: "Alabama", t: "grad", s: [[0, .02], [500, .04], [3000, .05]], j: [[0, .02], [1000, .04], [6000, .05]], sd: [3000, 8500], ex: [1500, 3000, 1000], fedDed: true, ret: { excl: [[65, 6000]], pensionExempt: true }, localPay: true, local: 0.07,
      notes: ["Federal income tax you pay is deductible in Alabama, and Cairn subtracts it.", "The standard deduction shrinks at higher incomes; Cairn uses the full amount."] },
    AK: NONE("Alaska"),
    AZ: { n: "Arizona", t: "flat", s: flat(.025), sd: [8350, 16700], ex: [0, 0, 100], depCredit: true, gains: { off: .25 } },
    AR: { n: "Arkansas", t: "grad", s: [[0, .02], [4600, .037]], sd: [2470, 4940], ex: [29, 58, 29], exCredit: true, gains: { off: .5 }, ret: { excl: [[59.5, 6000]] },
      notes: ["Arkansas uses separate tables below about $92,000 of income. Cairn uses the main table, so low incomes run slightly high."] },
    CA: { n: "California", t: "grad", s: [[0, .01], [11079, .02], [26264, .04], [41452, .06], [57542, .08], [72724, .093], [371479, .103], [445771, .113], [742953, .123], [1000000, .133]],
      j: [[0, .01], [22158, .02], [52528, .04], [82904, .06], [115084, .08], [145448, .093], [742958, .103], [891542, .113], [1000000, .123], [1485906, .133]],
      sd: [5540, 11080], ex: [153, 306, 153], exCredit: true, noHsa: true, payroll: { rate: .013, cap: Infinity, name: "State disability insurance" },
      notes: ["California taxes HSA contributions.", "Brackets are the 2025 widths; 2026 indexing wasn't published when the Tax Foundation table came out."] },
    CO: { n: "Colorado", t: "flat", s: flat(.044), sd: "fed", senior: true, ret: { excl: [[55, 20000], [65, 24000]], lessSS: "taxed" }, ss: "CO" },
    CT: { n: "Connecticut", t: "grad", s: [[0, .02], [10000, .045], [50000, .055], [100000, .06], [200000, .065], [250000, .069], [500000, .0699]],
      j: [[0, .02], [20000, .045], [100000, .055], [200000, .06], [400000, .065], [500000, .069], [1000000, .0699]],
      sd: [0, 0], ex: [15000, 24000, 0], exFade: [[30000, 45000], [48000, 72000]], ss: "CT",
      notes: ["Connecticut's personal tax credits and its recapture of lower brackets at high incomes aren't modeled.", "Connecticut exempts some pension and IRA income below income limits; Cairn taxes all of it, so retirement figures run high."] },
    DE: { n: "Delaware", t: "grad", s: [[0, 0], [2000, .022], [5000, .039], [10000, .048], [20000, .052], [25000, .0555], [60000, .066]], sd: [3250, 6500], ex: [110, 220, 110], exCredit: true, ret: { excl: [[60, 12500]], any: true }, localPay: true },
    DC: { n: "District of Columbia", t: "grad", s: [[0, .04], [10000, .06], [40000, .065], [60000, .085], [250000, .0925], [500000, .0975], [1000000, .1075]], sd: "fed" },
    FL: NONE("Florida"),
    GA: { n: "Georgia", t: "flat", s: flat(.0499), sd: [12000, 24000], ex: [0, 0, 4000], ret: { excl: [[62, 35000], [65, 65000]], any: true } },
    HI: { n: "Hawaii", t: "grad", s: [[0, .014], [9600, .032], [14400, .055], [19200, .064], [24000, .068], [36000, .072], [48000, .076], [125000, .079], [175000, .0825], [225000, .09], [275000, .10], [325000, .11]],
      j: [[0, .014], [19200, .032], [28800, .055], [38400, .064], [48000, .068], [72000, .072], [96000, .076], [250000, .079], [350000, .0825], [450000, .09], [550000, .10], [650000, .11]],
      sd: [4400, 8800], ex: [1144, 2288, 1144], gains: { cap: .0725 }, ret: { pensionExempt: true },
      notes: ["Hawaii doesn't tax employer-funded pensions; 401(k) and IRA withdrawals are taxed."] },
    ID: { n: "Idaho", t: "flat", s: [[0, 0], [4811, .053]], j: [[0, 0], [9622, .053]], sd: "fed" },
    IL: { n: "Illinois", t: "flat", s: flat(.0495), sd: [0, 0], ex: [2925, 5850, 2925], exOff: [250000, 500000], ret: { exempt: true, minAge: 0 } },
    IN: { n: "Indiana", t: "flat", s: flat(.0295), y2027: flat(.029), sd: [0, 0], ex: [1000, 2000, 1500], local: 0.35,
      notes: ["Indiana's rate drops to 2.9% for 2027 under current law.", "Indiana counties add their own income tax. Enter yours under local income tax."] },
    IA: { n: "Iowa", t: "flat", s: flat(.038), sd: "fed", ex: [40, 80, 40], exCredit: true, ret: { exempt: true, minAge: 55 }, local: 0.08 },
    KS: { n: "Kansas", t: "grad", s: [[0, .052], [23000, .0558]], j: [[0, .052], [46000, .0558]], sd: [3605, 8240], ex: [9160, 18320, 2320] },
    KY: { n: "Kentucky", t: "flat", s: flat(.035), sd: [3360, 3360], ret: { excl: [[0, 31110]] }, localPay: true, local: 0.93,
      notes: ["Many Kentucky cities and counties tax wages. Enter yours under local income tax."] },
    LA: { n: "Louisiana", t: "flat", s: flat(.03), sd: [12875, 25750], ret: { excl: [[65, 12000]] } },
    ME: { n: "Maine", t: "grad", s: [[0, .058], [27399, .0675], [64849, .0715]], j: [[0, .058], [54849, .0675], [129749, .0715]], sd: [8350, 16700], ex: [5300, 10600, 305], depCredit: true,
      notes: ["Maine's pension deduction, the phase-out of deductions at high incomes and its 2026 surcharge on income over $1 million aren't modeled."] },
    MD: { n: "Maryland", t: "grad", s: [[0, .02], [1000, .03], [2000, .04], [3000, .0475], [100000, .05], [125000, .0525], [150000, .055], [250000, .0575], [500000, .0625], [1000000, .065]],
      j: [[0, .02], [1000, .03], [2000, .04], [3000, .0475], [150000, .05], [175000, .0525], [225000, .055], [300000, .0575], [600000, .0625], [1200000, .065]],
      sd: [3350, 6700], ex: [3200, 6400, 3200], exSteps: [[[100000, 1], [125000, .5], [150000, .25]], [[150000, 1], [175000, .5], [200000, .25]]], ret: { excl: [[65, 40600]], k401Only: true, lessSS: "all" }, local: 2.4,
      notes: ["Every Maryland county adds an income tax, about 2.4% on average. Enter your county's rate under local income tax.", "Maryland's pension exclusion covers employer plans like a 401(k), not IRAs.", "The extra 2% on gains when income is over $350,000 isn't modeled."] },
    MA: { n: "Massachusetts", t: "grad", s: [[0, .05], [1083150, .09]], sd: [0, 0], ex: [4400, 8800, 1000], gains: { short: .035 }, lossOn: 2000, payroll: { rate: .0046, cap: "ss", name: "Paid family and medical leave" },
      notes: ["Bracket widths are 2025's; 2026 indexing wasn't published when the Tax Foundation table came out."] },
    MI: { n: "Michigan", t: "flat", s: flat(.0425), sd: [0, 0], ex: [5900, 11800, 5900], ret: { excl: [[0, 65897]] }, local: 0.16,
      notes: ["Michigan leaves out up to $65,897 of retirement income a person. That's the 2025 limit, since 2026's wasn't out.", "Some Michigan cities tax income. Enter yours under local income tax."] },
    MN: { n: "Minnesota", t: "grad", s: [[0, .0535], [33310, .068], [109430, .0785], [203150, .0985]], j: [[0, .0535], [48700, .068], [193480, .0785], [337930, .0985]], sd: [15300, 30600], ex: [0, 0, 5300], ss: "MN",
      notes: ["Minnesota's standard deduction shrinks above about $244,000 of income; Cairn uses the full amount.", "The extra 1% on investment income over $1 million isn't modeled."] },
    MS: { n: "Mississippi", t: "flat", s: [[0, 0], [10000, .04]], sd: [2300, 4600], ex: [6000, 12000, 1500], ret: { exempt: true, minAge: 0 } },
    MO: { n: "Missouri", t: "grad", s: [[0, 0], [1348, .02], [2696, .025], [4044, .03], [5392, .035], [6740, .04], [8088, .045], [9436, .047]], sd: "fed", gains: { none: true }, localPay: true, local: 0.18,
      notes: ["Missouri lets lower incomes deduct part of their federal tax; Cairn leaves that out, so its estimate can run a little high."] },
    MT: { n: "Montana", t: "grad", s: [[0, .047], [47500, .0565]], j: [[0, .047], [95000, .0565]], sd: "fed", gains: { rates: [.03, .041] }, ret: { excl: [[65, 5500]] }, ss: "MT" },
    NE: { n: "Nebraska", t: "grad", s: [[0, .0246], [4130, .0351], [24760, .0455]], j: [[0, .0246], [8250, .0351], [49530, .0455]], sd: [8850, 17700], ex: [176, 352, 176], exCredit: true },
    NV: NONE("Nevada"),
    NH: NONE("New Hampshire", ["New Hampshire's tax on interest and dividends ended in 2025."]),
    NJ: { n: "New Jersey", t: "grad", s: [[0, .014], [20000, .0175], [35000, .035], [40000, .0553], [75000, .0637], [500000, .0897], [1000000, .1075]],
      j: [[0, .014], [20000, .0175], [50000, .0245], [70000, .035], [80000, .0553], [150000, .0637], [500000, .0897], [1000000, .1075]],
      sd: [0, 0], ex: [1000, 2000, 1500], noHsa: true, noPremium: true, noLoss: true, ret: { excl: [[62, 75000, 100000]], njTest: true },
      notes: ["New Jersey taxes HSA contributions.", "New Jersey's retirement exclusion depends on income; Cairn applies it in full up to $100,000 and partly up to $150,000, an approximation."] },
    NM: { n: "New Mexico", t: "grad", s: [[0, .015], [5500, .032], [16500, .043], [33500, .047], [66500, .049], [210000, .059]], j: [[0, .015], [8000, .032], [25000, .043], [50000, .047], [100000, .049], [315000, .059]], sd: "fed", gains: { free: 2500 }, ex: [0, 0, 4000], ss: "NM" },
    NY: { n: "New York", t: "grad", s: [[0, .039], [8500, .044], [11700, .0515], [13900, .054], [80650, .059], [215400, .0685], [1077550, .0965], [5000000, .103], [25000000, .109]],
      j: [[0, .039], [17150, .044], [23600, .0515], [27900, .054], [161550, .059], [323200, .0685], [2155350, .0965], [5000000, .103], [25000000, .109]],
      sd: [8000, 16050], ex: [0, 0, 1000], ret: { excl: [[59.5, 20000]] }, local: 1.6,
      notes: ["New York City and Yonkers add their own income tax. Enter it under local income tax.", "New York's recapture of lower brackets above about $107,000 of income isn't modeled, so high incomes run a little low."] },
    NC: { n: "North Carolina", t: "flat", s: flat(.0399), sd: [12750, 25500] },
    ND: { n: "North Dakota", t: "grad", s: [[0, 0], [48475, .0195], [244825, .025]], j: [[0, 0], [80975, .0195], [298075, .025]], sd: "fed", senior: true, gains: { off: .4, dividends: .4 } },
    OH: { n: "Ohio", t: "grad", s: [[0, 0], [26050, .0275]], sd: [0, 0], ex: [2400, 4800, 2400], ohioEx: true, localPay: true, local: 1.2,
      notes: ["Most Ohio cities tax wages, often 1% to 2.5%. Enter yours under local income tax."] },
    OK: { n: "Oklahoma", t: "grad", s: [[0, 0], [3750, .025], [4900, .035], [7200, .045]], j: [[0, 0], [7500, .025], [9800, .035], [14400, .045]], sd: [6350, 12700], ex: [1000, 2000, 1000], ret: { excl: [[65, 10000]] } },
    OR: { n: "Oregon", t: "grad", s: [[0, .0475], [4550, .0675], [11400, .0875], [125000, .099]], j: [[0, .0475], [9100, .0675], [22800, .0875], [250000, .099]], sd: [2910, 5820], ex: [256, 512, 256], exCredit: true, exOff: [100000, 200000], local: 0.18,
      notes: ["Oregon lets you deduct part of your federal tax; Cairn leaves that out, so its estimate runs a little high."] },
    PA: { n: "Pennsylvania", t: "flat", s: flat(.0307), sd: [0, 0], no401k: true, noLoss: true, localPay: true, ret: { exempt: true, minAge: 0 }, local: 0.99,
      notes: ["Pennsylvania taxes your 401(k) contributions when you make them and doesn't tax the withdrawals in retirement.", "Most Pennsylvania towns tax wages, about 1% on average. Enter yours under local income tax."] },
    RI: { n: "Rhode Island", t: "grad", s: [[0, .0375], [82050, .0475], [186450, .0599]], sd: [11200, 22400], ex: [5250, 10500, 5250], allFade: [261000, 290800], ret: { excl: [[67, 50000]], k401Only: true, under: [107000, 133750] }, ss: "RI",
      notes: ["Rhode Island's exclusion of up to $50,000 from 67 covers pensions and employer plans like a 401(k), not IRAs, and ends above $107,000 of income, or $133,750 for couples."] },
    SC: { n: "South Carolina", t: "grad", s: [[0, .0199], [30000, .0521]], sd: [15000, 30000], sdFade: [[40000, 95000], [80000, 190000]], sdFadeFed: true, ex: [0, 0, 4930], gains: { off: .44 }, ret: { excl: [[0, 15000]] } },
    SD: NONE("South Dakota"),
    TN: NONE("Tennessee"),
    TX: NONE("Texas"),
    UT: { n: "Utah", t: "flat", s: flat(.0445), sd: [0, 0], utahCredit: 2111, ex: [0, 0, 0], ss: "UT",
      notes: ["Utah's $450 retirement credit and its Social Security credit aren't modeled, so retirement figures run a little high."] },
    VT: { n: "Vermont", t: "grad", s: [[0, .0335], [49400, .066], [119700, .076], [249700, .0875]], j: [[0, .0335], [82500, .066], [199450, .076], [304000, .0875]], sd: [7650, 15300], ex: [5300, 10600, 5300], gains: { free: 5000, freeCap: .4 }, vtMin: true, ss: "VT",
      notes: ["Above $150,000 of federal AGI, Vermont charges at least 3% of it, and Cairn applies that."] },
    VA: { n: "Virginia", t: "grad", s: [[0, .02], [3000, .03], [5000, .05], [17000, .0575]], sd: [8750, 17500], ex: [930, 1860, 930], ret: { excl: [[65, 12000]], vaTest: true, any: true } },
    WA: { n: "Washington", t: "none", payroll: { rate: .0058, cap: Infinity, name: "WA Cares" },
      notes: ["Washington taxes capital gains above $278,000 a year, which Cairn doesn't model. A 9.9% tax on income over $1 million is approved from 2028."] },
    WV: { n: "West Virginia", t: "grad", s: [[0, .0211], [10000, .0281], [25000, .0316], [40000, .0422], [60000, .0458]], sd: [0, 0], ex: [2000, 4000, 2000] },
    WI: { n: "Wisconsin", t: "grad", s: [[0, .035], [15110, .044], [51950, .053], [332720, .0765]], j: [[0, .035], [20150, .044], [69260, .053], [443630, .0765]], sd: [13960, 25840], sdFade: [[20119, 136453], [29039, 159690]], ex: [700, 1400, 700], gains: { off: .3 }, ret: { excl: [[67, 24000]] } },
    WY: NONE("Wyoming")
  };

  C.STATE_TAX = STATES;
  C.STATE_TAX_SOURCE = "Tax Foundation, State Individual Income Tax Rates and Brackets, 2026 (Feb 17, 2026)";
  C.STATE_RETIRE_SOURCE = "Kiplinger state retirement tax guides, updated July and August 2026";
  /* [[code, name]] sorted by name, for select fields */
  C.STATE_OPTIONS = Object.keys(STATES).map((k) => [k, STATES[k].n]).sort((a, b) => a[1].localeCompare(b[1]));
})();
