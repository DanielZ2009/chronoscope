// Run with node tools/check-game.mjs. Optional argument: a local JSON array
// of approved public image rows to check coverage and simulate complete games.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, "Duplicate element ID");
const storage = new Map();
function element() {
  return {
    classList: { add() {}, remove() {}, toggle() {} },
    style: {}, dataset: {}, validity: { valid: true }, children: [],
    querySelector: lookup, append(item) { this.children.push(item); },
    replaceChildren() { this.children = []; }, reportValidity: () => true, getBoundingClientRect: () => ({ bottom: 0 }),
    setAttribute() {}, focus() {}, reset() {}, scrollIntoView() {},
  };
}
const nodes = new Map();
function lookup(selector) {
  if (selector.startsWith("#")) assert.ok(ids.includes(selector.slice(1)), selector);
  if (!nodes.has(selector)) nodes.set(selector, element());
  return nodes.get(selector);
}
const document = {
  body: element(), querySelector: lookup, querySelectorAll: () => [],
  createElement: element, addEventListener() {},
};
const requestAnimationFrame = (fn) => fn();
const window = { history: { replaceState(_state, _title, url) { this.url = url; } }, location: { pathname: "/" }, requestAnimationFrame, setTimeout() {}, scrollTo() {}, matchMedia: () => ({ matches: false }) };
const localStorage = { getItem: (key) => storage.get(key), setItem: (key, val) => storage.set(key, val) };
const api = runInNewContext([read("editions.js"), read("script.js"), `
  ({ state, PLACE_CLUES, FEATURED_SETS, normalizeSupabaseImageRow, selectDailyRoundPool,
     getLocalDateKey, timeError, scoreRound, timelineRatioFromYear, yearFromTimelineRatio,
     getPlayerRecordSummary, dailyRounds, practiceRounds, practiceToken, addFeaturedSets,
     startGame, getCurrentRound, takeHint, submitGuess, advanceRound, getTotalScore,
     startPracticeGame, startSharedGame, startQuestionSet, renderPlayOptions, replaceUnavailableImage,
     setYearGuess, readPlayerRecord })`].join("\n"), {
  document, window, localStorage, setTimeout() {}, requestAnimationFrame, URL, console,
});
const { state, selectDailyRoundPool, getLocalDateKey, dailyRounds, scoreRound } = api;
// Every map must use exactly one OpenStreetMap layer, even after a tile failure.
{
  const events = {};
  let retry, redraw = 0, layerCount = 0;
  const layer = {
    on(event, fn) { events[event] = fn; },
    addTo() { layerCount++; },
    redraw() { redraw++; },
  };
  const L = {
    DomEvent: { disableClickPropagation() {} },
    tileLayer(url, options) {
      assert.equal(url, "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
      assert.match(options.attribution, /OpenStreetMap/);
      return layer;
    },
  };
  const mapDocument = {
    addEventListener() {},
    createElement: () => ({ addEventListener(event, fn) { this[event] = fn; } }),
  };
  const map = {
    getContainer: () => ({ append(button) { retry = button; } }),
    on(event, fn) { events[event] = fn; },
  };
  runInNewContext(read("script.js") + "\naddOpenStreetMap(map);", { document: mapDocument, L, map });
  assert.equal(retry.hidden, true);
  events.loading();
  events.tileerror();
  events.load();
  assert.equal(retry.hidden, false);
  retry.click();
  assert.equal(redraw, 1);
  events.loading();
  events.tileload();
  events.load();
  assert.equal(retry.hidden, true);
  assert.equal(layerCount, 1);
}
const today = getLocalDateKey();
const synthetic = Object.keys(api.PLACE_CLUES).map((id) => ({
  id, title: "A <record>", lat: 42, lng: 30, year: 1900, year_range: "1890–1910",
  image_url: "https://example.org/image.jpg", location_name: "Sample place",
}));
const rows = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : synthetic;
const images = rows.map(api.normalizeSupabaseImageRow);
state.staticImages = images;
state.publicSettings = { randomizeRounds: true, roundsPerGame: 10 };
assert.equal(new Set(images.map(api.practiceToken)).size, images.length);
api.addFeaturedSets();
api.renderPlayOptions();
assert.equal(state.publicQuestionSets.length, 4);
for (const set of state.publicQuestionSets) {
  assert.equal(new Set(set.imageIds).size, 5);
  assert.ok(api.startQuestionSet(set.id));
  assert.deepEqual(Array.from(state.rounds, (image) => image.id), Array.from(set.imageIds));
}
const deals = [];
for (let day = 0; day < 370; day++) {
  const date = getLocalDateKey(new Date(2026, 11, 1 + day, 12));
  const deal = selectDailyRoundPool(images, 3, {}, date);
  assert.deepEqual(deal, selectDailyRoundPool([...images].reverse(), 3, {}, date));
  deals.push(...deal);
}
for (let i = 0; i <= deals.length - images.length; i++) {
  assert.equal(new Set(deals.slice(i, i + images.length)).size, images.length);
}
assert.deepEqual(selectDailyRoundPool(images, 3, { randomizeRounds: false }), images.slice(0, 3));
assert.equal(selectDailyRoundPool(images.slice(0, 2), 3, {}).length, 2);
assert.equal(dailyRounds(today).length, 3);
assert.equal(dailyRounds("2025-02-31").length, 0);
assert.equal(dailyRounds("9999-12-31").length, 0);
state.dailyChallenges = [{ date: today, roundCount: 4, imageIds: images.slice(4, 8).map((image) => image.id) }];
assert.deepEqual(dailyRounds(today), images.slice(4, 8));
state.dailyChallenges = [];
assert.equal(api.timeError({ year: 1900, yearRange: "1896–1904" }, 1896), 0);
assert.equal(api.timeError({ year: 1900, yearRange: "1896–1904" }, 1907), 3);
assert.equal(api.timeError({ year: 1900, yearRange: "5 May 1900" }, 1904), 4);
for (const round of images) {
  assert.equal(scoreRound(round, round, round.year).roundScore, 5000);
  assert.equal(scoreRound(round, round, round.year, new Set(["place", "time"])).roundScore, 4500);
  assert.ok(scoreRound(round, { lat: 10, lng: -155 }, 0, new Set(["time", "place"])).roundScore >= 0);
}
for (const min of [0, 1600]) {
  state.timelineMin = min;
  for (let year = min; year <= 2100; year++) {
    assert.equal(api.yearFromTimelineRatio(api.timelineRatioFromYear(year)), year);
  }
}
const day = new Date();
day.setDate(day.getDate() - 1);
const yesterday = getLocalDateKey(day);
assert.equal(api.getPlayerRecordSummary([{ type: "daily", challengeDate: yesterday, completedDate: yesterday }]).streak, 1);
assert.equal(api.getPlayerRecordSummary([{ type: "daily", challengeDate: yesterday, completedDate: today }]).streak, 0);
function finish() {
  const count = state.rounds.length;
  for (let i = 0; i < count; i++) {
    const round = api.getCurrentRound();
    assert.equal(state.hints.size, 0);
    if (!i) {
      api.takeHint("place");
      api.takeHint("place");
      api.takeHint("time");
      assert.equal(lookup("#clueText").children.length, 2);
    }
    api.setYearGuess(round.year);
    state.guess = { lat: round.lat, lng: round.lng };
    api.submitGuess();
    api.submitGuess();
    assert.equal(state.results.length, i + 1);
    assert.ok(lookup("#revealPanel").innerHTML.includes("Full record"));
    api.advanceRound();
  }
  assert.equal(state.activeView, "results");
  assert.equal(api.getTotalScore(), 5000 * count - 500);
  assert.ok(lookup("#shareText").value.endsWith(state.activeChallenge.shareUrl));
}
api.startGame();
const daily = new Set(state.rounds);
finish();
assert.equal(api.getPlayerRecordSummary().streak, 1);
api.startPracticeGame();
assert.ok(state.rounds.every((image) => !daily.has(image)));
const practice = state.rounds.slice();
finish();
assert.equal(state.rounds.length, 10);
assert.ok(api.startSharedGame(new URL(state.activeChallenge.shareUrl).searchParams.get("play")));
assert.deepEqual(Array.from(state.rounds), Array.from(practice));
api.startPracticeGame();
assert.ok(state.rounds.every((image) => !practice.includes(image)));
api.startGame();
const first = api.getCurrentRound();
lookup("#imageImage").onerror();
api.replaceUnavailableImage();
assert.notEqual(first, api.getCurrentRound());
assert.equal(state.activeChallenge.type, "practice");
assert.equal(api.readPlayerRecord().sessions.length, 2);
assert.equal(window.history.url, "/" + new URL(state.activeChallenge.shareUrl).search);
console.log("Passed rotation over 370 dates, curated games, scoring, timeline, clues, sharing, image failure, records and complete daily + practice games.");
console.log(images.length, "cases tested,", images.filter((r) => api.PLACE_CLUES[r.id]).length, "authored place clues.");
