const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const nudges = require("../weekly-nudges.js");

function londonMs(iso) {
  return Date.parse(iso);
}

test("next Sunday 10:00 Europe/London fires later the same morning, then next week after it passes", () => {
  const sundayMorning = londonMs("2026-12-27T09:15:00Z"); // 09:15 GMT
  const next = nudges.nextWeeklyFire({
    nowMs: sundayMorning,
    weekday: 0,
    hour: 10,
    minute: 0,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(next).toISOString(), "2026-12-27T10:00:00.000Z");

  const after = nudges.nextWeeklyFire({
    nowMs: londonMs("2026-12-27T10:00:00Z"),
    weekday: 0,
    hour: 10,
    minute: 0,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(after).toISOString(), "2027-01-03T10:00:00.000Z");
});

test("next-fire uses local London time across the March BST start", () => {
  // Saturday 28 March 2026 is still GMT. Sunday 29 March 10:00 is BST (UTC+1).
  const next = nudges.nextWeeklyFire({
    nowMs: londonMs("2026-03-28T12:00:00Z"),
    weekday: 0,
    hour: 10,
    minute: 0,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(next).toISOString(), "2026-03-29T09:00:00.000Z");
  const parts = nudges.partsInZone(next, "Europe/London");
  assert.equal(parts.weekday, 0);
  assert.equal(parts.hour, 10);
  assert.equal(parts.minute, 0);
});

test("next-fire uses local London time across the October GMT return", () => {
  // Saturday 24 October 2026 is still BST. Sunday 25 October 10:00 is GMT.
  const next = nudges.nextWeeklyFire({
    nowMs: londonMs("2026-10-24T12:00:00Z"),
    weekday: 0,
    hour: 10,
    minute: 0,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(next).toISOString(), "2026-10-25T10:00:00.000Z");
  const parts = nudges.partsInZone(next, "Europe/London");
  assert.equal(parts.hour, 10);
});

test("changing day or time moves the next fire", () => {
  const nowMs = londonMs("2026-12-30T12:00:00Z"); // Wednesday
  const sunday = nudges.nextWeeklyFire({
    nowMs,
    weekday: 0,
    hour: 10,
    minute: 0,
    timeZone: "Europe/London",
  });
  const mondayEvening = nudges.nextWeeklyFire({
    nowMs,
    weekday: 1,
    hour: 18,
    minute: 30,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(sunday).toISOString(), "2027-01-03T10:00:00.000Z");
  assert.equal(new Date(mondayEvening).toISOString(), "2027-01-04T18:30:00.000Z");
  assert.notEqual(sunday, mondayEvening);

  const laterSameDay = nudges.nextWeeklyFire({
    nowMs,
    weekday: 3,
    hour: 17,
    minute: 0,
    timeZone: "Europe/London",
  });
  assert.equal(new Date(laterSameDay).toISOString(), "2026-12-30T17:00:00.000Z");
});

test("copy rotation never repeats the previous line and stays dry", () => {
  for (const kind of ["plan", "cook"]) {
    const pool = nudges.COPY[kind];
    assert.ok(pool.length >= 6 && pool.length <= 8);
    for (const line of pool) {
      assert.equal(line.includes("!"), false);
      assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(line), false);
      assert.equal(/look at you go/i.test(line), false);
      assert.equal(/\btea\b/i.test(line), false);
      assert.match(line, /dinner/i);
      assert.equal((line.match(/dinner/gi) || []).length, 1);
      if (kind === "cook") assert.equal(/skip the takeaway/i.test(line), false);
    }
    let last = "";
    for (let i = 0; i < 40; i++) {
      const next = nudges.pickRotatingLine(kind, last);
      assert.ok(pool.includes(next));
      if (last) assert.notEqual(next, last);
      last = next;
    }
  }
});

test("nudges default on, auto-enable with permission, and ask once after the first shop", () => {
  const defaults = nudges.defaultPrefs();
  assert.equal(defaults.plan.enabled, true);
  assert.equal(defaults.cook.enabled, true);
  assert.equal(defaults.plan.weekday, 0);
  assert.equal(defaults.plan.hour, 10);
  assert.equal(defaults.cook.weekday, 3);
  assert.equal(defaults.cook.hour, 17);

  assert.equal(nudges.shouldAutoEnable("granted"), true);
  assert.equal(nudges.shouldAutoEnable("default"), false);

  assert.equal(nudges.shouldAskPermissionPrompt({
    nativeSupported: true,
    firstShopDone: false,
    permission: "default",
    permissionPrompted: false,
  }), false);

  assert.equal(nudges.shouldAskPermissionPrompt({
    nativeSupported: true,
    firstShopDone: true,
    permission: "default",
    permissionPrompted: false,
  }), true);

  assert.equal(nudges.shouldAskPermissionPrompt({
    nativeSupported: true,
    firstShopDone: true,
    permission: "default",
    permissionPrompted: true,
  }), false);

  assert.equal(nudges.shouldAskPermissionPrompt({
    nativeSupported: true,
    firstShopDone: true,
    permission: "granted",
    permissionPrompted: false,
  }), false);

  assert.equal(nudges.shouldAskPermissionPrompt({
    nativeSupported: false,
    firstShopDone: true,
    permission: "default",
    permissionPrompted: false,
  }), false);

  const granted = nudges.applyPermissionGrant(defaults);
  assert.equal(granted.plan.enabled, true);
  assert.equal(granted.cook.enabled, true);

  const disabledPlan = nudges.setNudgeEnabled(granted, "plan", false);
  const afterGrant = nudges.applyPermissionGrant(disabledPlan);
  assert.equal(afterGrant.plan.enabled, false);
  assert.equal(afterGrant.cook.enabled, true);
});

test("weekly reminder wiring stays Android-local, uses weekly_nudges, and keeps settings low-key", () => {
  const features = read("aislemate-features.js");
  const html = read("index.html");
  const sw = read("sw.js");
  const privacy = read("privacy-policy.html");
  const manifest = read("shopguide-android/app/src/main/AndroidManifest.xml");
  const mainJava = read("shopguide-android/app/src/main/java/app/aisleagent/shopping/MainActivity.java");
  const scheduler = read("shopguide-android/app/src/main/java/app/aisleagent/shopping/WeeklyNudgeScheduler.java");
  const gradle = read("shopguide-android/app/build.gradle");

  assert.ok(html.includes('script src="weekly-nudges.js"'));
  assert.ok(sw.includes("./weekly-nudges.js"));
  assert.match(sw, /const CACHE = "aislemate-v129";/);
  assert.ok(features.includes("Asks what’s for dinner before the big shop."));
  assert.ok(features.includes("weekly dinner reminders"));
  assert.equal(features.includes("what’s for tea"), false);
  assert.equal(features.includes("weekly tea reminders"), false);
  assert.ok(scheduler.includes("This week's dinners"));
  assert.ok(scheduler.includes("Skip the takeaway this week"));
  assert.equal(scheduler.includes("Dinner tonight"), false);
  assert.ok(features.includes('makeNudgeBlock("cook", "Skip the takeaway this week"'));
  assert.equal(scheduler.includes("This week's teas"), false);
  assert.equal(scheduler.includes("Tea tonight"), false);
  assert.ok(features.includes("amWeeklyRemindersDetails"));
  assert.ok(features.includes("Weekly reminders"));
  assert.ok(features.includes("Turn on notifications"));
  assert.equal(features.includes("Turn both on"), false);
  assert.ok(privacy.includes("optional weekly reminders"));
  assert.ok(manifest.includes("weekly_nudges") || scheduler.includes("weekly_nudges"));
  assert.ok(scheduler.includes("Weekly reminders"));
  assert.ok(manifest.includes("RECEIVE_BOOT_COMPLETED"));
  assert.ok(manifest.includes("WeeklyNudgeReceiver"));
  assert.equal(manifest.includes("SCHEDULE_EXACT_ALARM"), false);
  assert.ok(mainJava.includes("scheduleWeeklyNudges"));
  assert.ok(gradle.includes("weekly-nudges.js"));
  assert.ok(gradle.includes("minSdk 24"));
  assert.equal(features.includes("Look at you go"), false);
});
