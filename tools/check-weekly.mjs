// Local-only fixtures. This check does not write to disk or call the network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { buildEdition } from "./weekly-edition.mjs";

const date = "2026-12-20";
const old = [{ id: "prior", title: "Prior image", image: "https://example.org/prior.jpg" }];
const approved = [{ title: "Already approved", image_url: "https://example.org/approved.jpg" }];
const cases = Array.from({ length: 10 }, (_, index) => {
  const medium = ["photograph", "painting", "photograph", "woodcut", "photograph", "drawing",
    "photograph", "engraving", "photograph", "lithograph"][index];
  const record = `https://museum.example.org/records/${index}`;
  return {
    title: `Test object ${index}`, medium, image_url: `https://museum.example.org/images/${index}.jpg`,
    year: 1861, year_range: "4 March 1861", date_precision: "exact_day",
    year_basis: medium === "photograph" ? "exposure" : "artwork_creation",
    location_name: `Building ${index}`, lat: 41 + index, lng: 5, location_precision: "landmark",
    case_note: "Study the doors along the riverbank.",
    historical_record: "The fixture represents a building. This long description exists to check the required minimum record length.",
    source: "Example institutional catalogue", rights: "Public domain test record", license: "public-domain",
    rights_url: record, source_urls: [record, "https://maps.example.net/buildings/" + index],
    difficulty: "medium", tags: [medium, "architecture"], date_evidence: "Exact date in the original catalogue",
    image_evidence: "Matched to the collection record", location_evidence: "Identified the exact depicted building",
    date_confidence: 0.95, location_confidence: 0.98, rights_confidence: 1, audit_passed: true,
  };
});
const valid = buildEdition(date, cases, old, approved);
assert.deepEqual(valid.slice(0, old.length), old);
assert.equal(valid.length, 11);
assert.equal(new Set(valid.map((item) => item.id)).size, 11);
assert.throws(() => buildEdition(date, cases, valid, approved), /already published/);
assert.throws(() => buildEdition(date, cases.slice(1), old, approved), /ten cases/);
assert.throws(() => buildEdition("2026-12-21", cases, old, approved), /Sunday/);
assert.throws(() => buildEdition(date, cases, old, []), /approved/);
for (const patch of [
  { medium: "painting" }, { medium: "scan" }, { source_urls: [] }, { date_precision: "circa" },
  { year_range: "c. 1861" }, { year_range: "31 February 1861" }, { location_precision: "city" },
  { lat: null }, { rights: "Unknown" }, { audit_passed: false }, { date_confidence: 0.89 },
  { location_confidence: undefined }, { rights_confidence: NaN }, { license: "unknown" },
  { case_note: "This was photographed in 1861." }, { image_url: old[0].image },
  { title: approved[0].title }, { image_url: cases[1].image_url },
]) assert.throws(() => buildEdition(date, [{ ...cases[0], ...patch }, ...cases.slice(1)], old, approved));

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const api = runInNewContext(read("script.js") + `
  ({state, normalizeImageEntry, mergePublicImageData, addWeeklyEditions, getPublicQuestionSet,
    getArchiveVisibleImages, getArchiveMedium, resolveImagesByIds})`, { document: { addEventListener() {} } });
const merged = api.mergePublicImageData([], valid.slice(1));
api.state.staticImages = merged.map(api.normalizeImageEntry);
api.addWeeklyEditions();
api.addWeeklyEditions();
const edition = api.getPublicQuestionSet("weekly-" + date);
assert.equal(api.state.publicQuestionSets.length, 1);
assert.equal(api.getArchiveVisibleImages().length, 10);
const playable = api.resolveImagesByIds(edition.imageIds);
assert.equal(playable.length, 10);
assert.equal(playable.filter((image) => api.getArchiveMedium(image) === "Photograph").length, 5);
assert.equal(api.getArchiveMedium(playable[5]), "Drawing");
assert.equal(playable[2].clue, cases[2].case_note);
assert.ok(playable.every((image) => image.dataOrigin === "weekly" && image.archiveVisible));

const live = JSON.parse(read("data/images.json"));
const weekly = live.filter((image) => image.dataOrigin === "weekly");
assert.equal(new Set(weekly.map((image) => image.id)).size, weekly.length);
api.state.staticImages = api.mergePublicImageData([], live).map(api.normalizeImageEntry);
api.state.publicQuestionSets = [];
api.addWeeklyEditions();
for (const key of new Set(weekly.map((image) => image.weeklyDate))) {
  const set = api.getPublicQuestionSet("weekly-" + key);
  assert.ok(set && set.imageIds.length === 10, `Invalid edition ${key}`);
}
console.log("Passed 5/5 split, evidence, date and rights checks, duplicate prevention, archive and playability.");
