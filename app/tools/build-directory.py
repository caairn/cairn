"""Builds data/plan-directory.tsv.gz, the searchable list of employer plans, from the Labor Department's public
Form 5500 filings. Run it once a year, then build.

  python3 -I tools/build-directory.py F_5500_2025.zip F_5500_2024.zip F_SCH_H_2025.zip F_SCH_H_2024.zip

The files are on the "Form 5500 Datasets" page at dol.gov (EBSA, Public Disclosure), "Latest" version. Give the last two
years: the newest filing wins, and a plan that hasn't filed yet keeps last year's. SCH_H has the money: what the employer
and the employees put in. Filings say whether a plan has a match and a brokerage window. They don't say the formula.
Standard library only.

Kept: 401(k) and 403(b) plans with 100 or more active people and money in them at year end.
Columns, tab separated: employer, city, state, plan name (blank when it's just the employer's 401(k) plan), people,
flags, employer dollars per person, employer cents per employee dollar, plan year (two digits).
Flags: M match, B brokerage window, A automatic enrollment, 3 a 403(b), L listed in employer-matches.csv."""
import csv, gzip, io, os, re, statistics, sys, zipfile

csv.field_size_limit(10_000_000)
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../data/")
SMALL = {"and", "of", "the", "for", "in", "at", "de", "on", "to", "by", "dba"}
UPPER = set("LLC LLP LP PLC USA US NA PC PA II III IV VI VII AT&T UPS HCA ADP GE HP BP UBS AAA AARP ABB ACE AIG AMC ASML BAE BASF BMO BMW CACI CBIZ CBRE CDW CGI CNA CNO COPE CSAA DHL DISH ESPN EY GEICO GEO GKN GSK HEB HNTB HUB IBM IQVIA ITT KIPP LA NASA NCR NEC NOV NRG NVR NXP NY OMNI PBS PNC QBE REI RELX RTX SAIC SAP SAS SEI SEIU SGS SMBC TCF TD TIAA TJX TTEC UAW UCLA USAA UT VF VIP WEC YMCA YWCA ZF".split())
WORDS = set("CO INC CORP LTD ST MT FT DR MR MRS MS JR SR CTR MFG DBA BY MY".split())
NAMES = {"JPMORGAN": "JPMorgan", "FEDEX": "FedEx", "UNITEDHEALTH": "UnitedHealth", "PAYPAL": "PayPal", "BLACKROCK": "BlackRock", "PEPSICO": "PepsiCo", "ABBVIE": "AbbVie", "EXXONMOBIL": "ExxonMobil", "AUTOZONE": "AutoZone", "CARMAX": "CarMax", "LINKEDIN": "LinkedIn", "GITHUB": "GitHub", "SPACEX": "SpaceX", "DOORDASH": "DoorDash", "WESTROCK": "WestRock", "METLIFE": "MetLife", "TRUGREEN": "TruGreen", "SERVICENOW": "ServiceNow", "UOFL": "UofL", "DBA": "dba"}
LEGAL = re.compile(r"(,?\s+(inc|incorporated|llc|l\.l\.c|llp|l\.l\.p|lp|l\.p|ltd|plc|corp|pc|p\.c|n\.a|na)\.?)+$", re.I)   # "Wegmans Food Markets Inc." reads better without it
GENERIC = re.compile(r"\b(401|403|457|k|b|m|a|an|and|of|the|for|its|inc|incorporated|corp|corporation|co|company|companies|llc|llp|lp|ltd|pc|pa|plc|usa|us|plan|plans|savings?|retirement|retire|profit|sharing|employees?|deferred|defined|contribution|compensation|salary|deferral|reduction|trust|tax|annuity|investment|incentive|thrift|group|associates|safe|harbor|matching|match|dba|ps|psp|affiliates|affiliated|subsidiaries|participating|employers?|holdings?|services?|staff|team|member|members|eligible|qualified|amended|restated)\b")


def rows(path):
    with zipfile.ZipFile(path) as z:
        name = max((n for n in z.namelist() if n.lower().endswith(".csv")), key=lambda n: z.getinfo(n).file_size)
        with z.open(name) as f:
            yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8", errors="replace", newline=""))


def check(row, path, names):
    gone = [n for n in names if n not in row]
    if gone:
        sys.exit(f"{path} has changed: no column called {', '.join(gone)}. Check the data dictionary on the same page.")


def word(w, first):
    bare = w.strip(".,()'\"")
    if bare in NAMES:
        return w.replace(bare, NAMES[bare])
    if bare in UPPER or (2 <= len(bare) <= 5 and bare.isalpha() and bare not in WORDS and not re.search("[AEIOUY]", bare)) or re.search(r"\d", bare) or "&" in bare or re.fullmatch(r"(?:[A-Z]\.)+[A-Z]?", bare):
        return w
    if not first and w.lower() in SMALL:
        return w.lower()
    w = re.sub(r"[A-Za-z]+(?:'[A-Za-z]+)?", lambda m: m[0][:1].upper() + m[0][1:].lower(), w)
    w = re.sub(r"\bMc([a-z])(?=[a-z]{2})", lambda m: "Mc" + m[1].upper(), w)
    return re.sub(r"\bO'([a-z])(?=[a-z]{2})", lambda m: "O'" + m[1].upper(), w)


def nice(text):
    """Filings are mostly in capitals. Mixed-case names are left alone."""
    text = re.sub(r"\s+", " ", (text or "").replace("<", "").replace("\ufffd", "")).strip(" ,")
    text = re.sub(r"\bD[\s/.]*B[\s/.]*A\b\.?", "DBA", re.sub(r",(?=[A-Za-z])", ", ", text))
    if text != text.upper():
        return text
    text = " ".join(word(w, i == 0) for i, w in enumerate(text.split(" ")))
    return re.sub(r"\b(401|403|457)\s?\(?([kb])\)?(?=\W|$)", lambda m: f"{m[1]}({m[2].lower()})", text, flags=re.I)


def plain_name(plan, sponsor):
    """The plan's name, or nothing when it only repeats the employer's."""
    fold = lambda s: re.sub(r"[^a-z0-9]+", " ", s.lower().replace("'", ""))
    left = set(GENERIC.sub(" ", fold(plan)).split()) - set(fold(sponsor).split())
    return nice(plan) if left else ""


def whole(x):
    try:
        return int(float(x or 0))
    except ValueError:
        return 0


def two(n):
    """Two significant digits: 12,345 becomes 12000. Enough to recognize a plan, and it packs smaller."""
    p = 10 ** max(0, len(str(abs(n))) - 2)
    return int(round(n / p) * p)


def main():
    money = [a for a in sys.argv[1:] if "SCH_H" in os.path.basename(a).upper()]
    forms = [a for a in sys.argv[1:] if a not in money]
    if not forms or not money:
        sys.exit(__doc__)
    best = {}
    for path in forms:
        for i, r in enumerate(rows(path)):
            if not i:
                check(r, path, ["SPONSOR_DFE_NAME", "SPONS_DFE_DBA_NAME", "PLAN_NAME", "SPONS_DFE_EIN", "SPONS_DFE_PN", "TYPE_PENSION_BNFT_CODE", "TOT_ACTIVE_PARTCP_CNT", "SPONS_DFE_MAIL_US_CITY", "SPONS_DFE_MAIL_US_STATE", "FORM_PLAN_YEAR_BEGIN_DATE", "FINAL_FILING_IND", "ACK_ID"])
            text = re.sub(r"[^0-9A-Z]", "", (r["TYPE_PENSION_BNFT_CODE"] or "").upper())
            codes = {text[j:j + 2] for j in range(0, len(text), 2)}   # run together two at a time: 2E2F2J2K
            key, year = f'{r["SPONS_DFE_EIN"]}-{r["SPONS_DFE_PN"]}', r["FORM_PLAN_YEAR_BEGIN_DATE"][:4]
            if not codes & {"2J", "2L", "2M"} or (key in best and best[key]["year"] >= year):
                continue
            best[key] = dict(r=r, year=year, codes=codes, ack=r["ACK_ID"], people=whole(r["TOT_ACTIVE_PARTCP_CNT"]), final=r["FINAL_FILING_IND"] == "1")
    want = {p["ack"]: p for p in best.values()}
    for path in money:
        for i, r in enumerate(rows(path)):
            if not i:
                check(r, path, ["ACK_ID", "NET_ASSETS_EOY_AMT", "EMPLR_CONTRIB_INCOME_AMT", "PARTICIPANT_CONTRIB_AMT"])
            if r["ACK_ID"] in want:
                want[r["ACK_ID"]].update(assets=whole(r["NET_ASSETS_EOY_AMT"]), theirs=whole(r["EMPLR_CONTRIB_INCOME_AMT"]), yours=whole(r["PARTICIPANT_CONTRIB_AMT"]))
    with open(DATA + "employer-matches.csv", encoding="utf-8", newline="") as f:
        listed = {r["filing"]: r["employer"] for r in csv.DictReader(f) if r["filing"]}
    usual, lines, seen, stats = int(statistics.mode(p["year"] for p in best.values())), [], set(), dict(M=0, B=0, people=0)
    for key, p in best.items():
        # Out: plans that ended, emptied out, stopped filing, are small, or have an impossible head count.
        if p["people"] < 100 or p["final"] or p.get("assets", 0) <= 0 or int(p["year"]) < usual - 1 or p["assets"] / p["people"] < 50:
            continue
        r, codes = p["r"], p["codes"]
        name, dba = (LEGAL.sub("", nice(r[k])) for k in ("SPONSOR_DFE_NAME", "SPONS_DFE_DBA_NAME"))
        fold = lambda s: set(re.sub(r"[^a-z0-9]+", " ", s.lower().replace("'", "")).split())
        if key in listed:
            name = listed.pop(key)
            mark = "L"
        else:
            mark = ""
            if dba and not GENERIC.sub("", " ".join(fold(dba) - fold(name))).strip() == "":
                name += f" ({dba})"
        flags = "".join(f for f, code in (("M", "2K"), ("B", "2R"), ("A", "2S")) if code in codes) + ("" if "2J" in codes else "3") + mark
        each = two(round(max(0, p["theirs"]) / p["people"]))
        cents = round(100 * p["theirs"] / p["yours"]) if p["yours"] > 0 and 0 <= p["theirs"] < 10 * p["yours"] else ""
        state = r["SPONS_DFE_MAIL_US_STATE"].strip()
        # An employer with several plans needs each one named apart, and the app tells plans apart by these three.
        names = (plain_name(r["PLAN_NAME"], r["SPONSOR_DFE_NAME"] + " " + r["SPONS_DFE_DBA_NAME"]), nice(r["PLAN_NAME"]), f'{nice(r["PLAN_NAME"])} ({key})')
        plan = next(n for n in names if re.sub(r"[^a-z0-9]+", "-", f"{name} {n} {state}".lower()) not in seen)
        seen.add(re.sub(r"[^a-z0-9]+", "-", f"{name} {plan} {state}".lower()))
        lines.append("\t".join([name, nice(r["SPONS_DFE_MAIL_US_CITY"]), state, plan, str(two(p["people"])), flags, str(each), str(cents), p["year"][2:]]))
        stats["M"] += "M" in flags
        stats["B"] += "B" in flags
        stats["people"] += p["people"]
    lines.sort(key=str.lower)   # neighbours look alike, which packs better
    data = gzip.compress(("\n".join(lines) + "\n").encode(), 9, mtime=0)
    with open(DATA + "plan-directory.tsv.gz", "wb") as f:
        f.write(data)
    print(f'{len(lines):,} plans covering {stats["people"]:,} people, {stats["M"]:,} with a match, {stats["B"]:,} with a brokerage window, {len(data) / 1024:,.0f} KB')
    if listed:
        print("Listed employers whose filing wasn't found:", ", ".join(listed.values()))


main()
