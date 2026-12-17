// Prepare exactly one Sunday batch locally. Never pushes, writes to Supabase
// or contacts a paid research API. Research and visual review precede this check.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isIP } from "node:net";

const catalogue = fileURLToPath(new URL("../data/images.json", import.meta.url));
const normal = (s) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
const objectKey = (url) => {
  const u = new URL(url);
  return u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
};

function webLink(value) {
  assert.equal(typeof value, "string", "Expected a public HTTPS link");
  const u = new URL(value);
  assert(u.protocol === "https:" && !u.username && !u.password && !u.port &&
    u.hostname.includes(".") && !isIP(u.hostname) && !u.hostname.includes(":") &&
    !/\.(local|internal|localhost|test)$/.test(u.hostname), "Use public HTTPS links");
  assert(!/[?&](token|key|api_key|signature|x-amz-signature|access_token)=/i.test(u.search), "No signed or credential-bearing URLs");
  return u;
}

function checkDate(date) {
  const day = new Date(`${date}T00:00:00Z`);
  assert(Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === date &&
    day.getUTCDay() === 0, "Use the Sunday edition date YYYY-MM-DD");
}

export function buildEdition(date, batch, saved, approved, now = new Date()) {
  checkDate(date);
  assert(Array.isArray(saved) && Array.isArray(approved) && approved.length, "Current approved catalogue required");
  assert(Array.isArray(batch) && batch.length === 10, "A complete edition has ten cases");
  assert.equal(batch.filter((c) => c.medium === "photograph").length, 5, "Need five photographs and five artworks");
  const previous = [...saved, ...approved];
  const prefix = `weekly-${date}-`;
  assert(!previous.some((c) => c.weeklyDate === date || c.id?.startsWith(prefix)), "Sunday already published");
  const titles = new Set(previous.map((c) => normal(c.title)));
  const images = new Set(previous.map((c) => c.image_url || c.image));
  const catalogues = new Set(previous.flatMap((c) => (c.source || "").match(/https:\/\/[^\s|]+/g) || []));
  const sites = new Set(previous.map((c) => `${c.year}:${Number(c.lat).toFixed(4)}:${Number(c.lng).toFixed(4)}`));
  const accepted = [];
  for (const c of batch) {
    assert(["photograph", "painting", "print", "woodcut", "woodblock", "engraving", "etching", "lithograph", "drawing"].includes(c.medium), "Unknown medium");
    const photo = c.medium === "photograph";
    assert(photo ? ["exposure", "event"].includes(c.year_basis) : c.year_basis === "artwork_creation", "Wrong date basis for medium");
    assert(["exact_year", "exact_day"].includes(c.date_precision) && Number.isInteger(c.year) &&
      c.year > 0 && c.year <= Number(date.slice(0, 4)), "Exact calendar year required");
    assert(["camera_position", "event_site", "landmark", "street_segment"].includes(c.location_precision), "Specific site required");
    assert(Number.isFinite(c.lat) && Math.abs(c.lat) <= 85.051129 && Number.isFinite(c.lng) && Math.abs(c.lng) <= 180, "Invalid map point");
    for (const key of ["date_confidence", "location_confidence", "rights_confidence"]) {
      assert(Number.isFinite(c[key]) && c[key] >= 0.9 && c[key] <= 1, `Insufficient ${key}`);
    }
    for (const [key, min, max] of [
      ["title", 4, 140], ["location_name", 4, 180], ["case_note", 15, 320],
      ["historical_record", 80, 900], ["source", 12, 900], ["rights", 12, 500],
      ["date_evidence", 20, 700], ["location_evidence", 20, 700], ["image_evidence", 20, 700],
    ]) {
      assert(typeof c[key] === "string" && c[key].trim().length >= min && c[key].length <= max, `Invalid ${key}`);
    }
    assert(c.year_range === String(c.year) || (c.date_precision === "exact_day" &&
      new RegExp(`^(?:[1-9]|[12][0-9]|3[01]) (?:January|February|March|April|May|June|July|August|September|October|November|December) ${c.year}$`).test(c.year_range) &&
      new Date(c.year_range + " UTC").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) === c.year_range), "Ambiguous or invalid date");
    assert(!c.case_note.includes(String(c.year)) && !normal(c.case_note).includes(normal(c.location_name)) &&
      !normal(c.case_note).includes(normal(c.title)), "Clue reveals the answer");
    assert(["easy", "medium", "hard"].includes(c.difficulty), "Difficulty required");
    assert(Array.isArray(c.tags) && c.tags.length >= 2 && c.tags.length <= 10 &&
      c.tags.every((tag) => typeof tag === "string" && tag.trim()) && c.tags.includes(c.medium), "Tag the medium and subject");
    assert(Array.isArray(c.source_urls) && c.source_urls.length >= 2 && c.source_urls.length <= 8, "Evidence links required");
    const links = c.source_urls.map(webLink);
    assert(links[0].hostname.replace(/^www\./, "") !== links[1].hostname.replace(/^www\./, ""), "Separate institutional and corroborating sources required");
    assert(!/wikimedia\.org$|wikipedia\.org$/.test(links[0].hostname), "Begin with the original collection record");
    assert(["public-domain", "CC0", "CC-BY", "CC-BY-SA"].includes(c.license) &&
      /public[ -]domain|CC0|CC[ -]BY|Creative Commons/i.test(c.rights) &&
      !/uncertain|permission required|unknown|all rights reserved/i.test(c.rights), "Explicit open reuse terms required");
    assert(c.source_urls.includes(c.rights_url), "Include the rights record in source_urls");
    assert(c.audit_passed === true, "A second evidence review is required");
    const image = webLink(c.image_url).href;
    const site = `${c.year}:${c.lat.toFixed(4)}:${c.lng.toFixed(4)}`;
    const primary = links[0].href;
    assert(!images.has(image) && !titles.has(normal(c.title)) && !catalogues.has(primary) && !sites.has(site),
      `Duplicate image, title, collection record or site/year for ${c.title}`);
    titles.add(normal(c.title));
    images.add(image);
    catalogues.add(primary);
    sites.add(site);
    const id = prefix + createHash("sha256").update(objectKey(primary)).digest("hex").slice(0, 16);
    accepted.push({
      id, weeklyDate: date, dataOrigin: "weekly", createdAt: now.toISOString(), archiveVisible: true,
      title: c.title, image, locationName: c.location_name, lat: c.lat, lng: c.lng,
      year: c.year, yearRange: c.year_range, clue: c.case_note, explanation: c.historical_record,
      medium: c.medium, difficulty: c.difficulty, tags: c.tags,
      source: [c.source, ...new Set(links.map((link) => link.href))].join(" | "),
      rights: c.rights, license: c.license, rightsUrl: c.rights_url,
      evidence: { date: c.date_evidence, place: c.location_evidence, image: c.image_evidence,
        yearBasis: c.year_basis, locationPrecision: c.location_precision },
    });
  }
  return [...saved, ...accepted];
}

export async function approvedCases() {
  const source = await readFile(new URL("../script.js", import.meta.url), "utf8");
  const read = (name) => source.match(new RegExp(`const ${name} = "([^"]+)"`))?.[1];
  const base = read("SUPABASE_URL");
  assert(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base), "Missing public catalogue URL");
  const all = [];
  for (let offset = 0; ; offset += 500) {
    const response = await fetch(base + "/rest/v1/images?approved=eq.true&select=id,title,image_url,year,source,lat,lng&order=id&limit=500&offset=" + offset, {
      headers: { apikey: read("SUPABASE_ANON_KEY") }, signal: AbortSignal.timeout(25000), redirect: "error",
    });
    assert(response.ok, "Could not verify the approved collection");
    const rows = await response.json();
    assert(Array.isArray(rows), "Invalid public collection");
    all.push(...rows);
    if (rows.length < 500) break;
  }
  assert(all.length, "Empty approved collection");
  return all;
}

async function verifyImage(link) {
  const response = await fetch(webLink(link), {
    headers: { Accept: "image/*", "User-Agent": "Chronoscope/1.0 (https://chronoscope.world/; case verification)" },
    signal: AbortSignal.timeout(30000), redirect: "error",
  });
  assert(response.ok && /^image\/(jpe?g|png|webp)(;|$)/i.test(response.headers.get("content-type") || ""),
    "Use a direct working JPEG, PNG or WebP image link");
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert(size <= 30 * 1024 * 1024, "Select a web-sized image");
    hash.update(chunk);
  }
  assert(size > 2048, "Image too small or unavailable");
  return hash.digest("hex");
}

async function main() {
  const [date, input, mode] = process.argv.slice(2);
  checkDate(date);
  assert(input && (!mode || mode === "--write"), "Usage: node tools/weekly-edition.mjs YYYY-MM-DD batch.json [--write]");
  const raw = await readFile(catalogue, "utf8");
  const saved = JSON.parse(raw);
  const batch = JSON.parse(await readFile(input, "utf8"));
  const entries = buildEdition(date, batch, saved, await approvedCases());
  const hashes = new Set(saved.map((row) => row.imageSha256).filter(Boolean));
  for (const row of entries.slice(saved.length)) {
    row.imageSha256 = await verifyImage(row.image);
    assert(!hashes.has(row.imageSha256), "Duplicate image content");
    hashes.add(row.imageSha256);
  }
  if (mode === "--write") {
    assert(raw === await readFile(catalogue, "utf8"), "Catalogue changed during verification");
    const tmp = catalogue + "." + process.pid + ".tmp";
    try {
      await writeFile(tmp, JSON.stringify(entries, null, 2) + "\n", { flag: "wx" });
      await rename(tmp, catalogue);
    } finally {
      await rm(tmp, { force: true });
    }
  }
  console.log(`${mode ? "Appended" : "Validated"} ${date}: 5 photos and 5 artworks, ${entries.length} static cases total.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
