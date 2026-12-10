/**
 * End-to-end checks against the demo instance (HEA-116).
 *
 *   node demo/e2e.mjs            # assert against a house that is already built
 *   node demo/run-e2e.mjs        # build one, assert, and do it again in Spanish
 *
 * ## Why a third test stack earns its keep
 *
 * The card unit tests mount a card against a double written from the same
 * belief as the card. A double like that cannot disagree, and HEA-84 shipped
 * broken past 501 green tests because of it. These checks load the real
 * dashboard in a real Home Assistant and read what a household would see, which
 * is the only kind of test here that can tell us we were wrong.
 *
 * They also reach things a unit test structurally cannot: the dashboard
 * strategy Lovelace resolves at runtime, the card picker's registry, the single
 * bundle the integration serves, and entity ids Home Assistant translated.
 *
 * ## What it asserts, and what it refuses to
 *
 * Figures, never pixels. A screenshot comparison rots against Home Assistant's
 * own UI within a release or two and then trains everyone to ignore it.
 *
 * ## Not one of the gates
 *
 * Deliberately outside the five. It is slow, it needs Docker, and Home
 * Assistant ships monthly and will break it periodically. Run it when the
 * answer matters - before a release, or after a change to the cards.
 */

import { chromium } from "playwright";

import {
  BASE_URL,
  browserTokens,
  entityIdForUniqueId,
  freshAuth,
} from "./ha-client.mjs";
import { BATTERIES, DEVICES } from "./house.mjs";
import {
  cardText as textOnPage,
  chartSeriesNames as seriesOnPage,
  periodShown,
  showCard,
  stepBackOneDay,
  strandedCards,
} from "./browser.mjs";
import {
  CARD_TOLERANCE,
  RECONCILIATION_TOLERANCE,
  engineTotals,
} from "./engine.mjs";

const DASHBOARD_PATH = "home-energy-advisor";
const VIEWPORT = { width: 1600, height: 1200 };

/**
 * A card's text and chart series, read on the tab it lives on (HEA-257). Every
 * check reads through these, so none can conclude a card is empty because it
 * looked on the wrong tab.
 */
const cardText = async (page, card) => {
  await showCard(page, DASHBOARD_PATH, card);
  return textOnPage(page, card);
};

const chartSeriesNames = async (page, card) => {
  await showCard(page, DASHBOARD_PATH, card);
  return seriesOnPage(page, card);
};

/** A phone in portrait, below the width at which the cards turn narrow. */
const PHONE = { width: 390, height: 844 };

/** Long enough for a cold module load, which is the slow path (HEA-114). */
const PATIENCE_MS = 30000;

/** Every card the dashboard strategy lays out, by its custom element name. */
const CARDS = [
  "hea-totals-card",
  "hea-devices-card",
  "hea-device-costs-card",
  "hea-cost-over-time-card",
  "hea-sources-card",
  "hea-distribution-card",
  "hea-self-sufficiency-card",
  "hea-installation-card",
  "hea-filter-card",
];

/**
 * What the served bundle should weigh, and how far it may drift before someone
 * looks. One request of about 92 KB is right (it was 51 KB before the plan
 * comparison and its bills); 25 requests means a deploy left the old modules
 * behind, which has happened and looked fine.
 */
const BUNDLE_KB = { min: 30, max: 120 };

const results = [];

/** Run one check, record the outcome, and never let a throw end the suite. */
async function check(name, body) {
  try {
    await body();
    results.push({ name, ok: true });
    console.log(`  ok    ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log(`  FAIL  ${name}`);
    console.log(`        ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * Engine mode: assert what the engine computed, not what a seed invented.
 *
 * Set by `run-e2e.mjs --engine`, which skips the seed and waits the engine out.
 * The figure checks below are skipped in that mode - they are written against
 * the seeded week's shape, and a house an hour old has a much smaller one.
 */
const ENGINE_MODE = process.argv.includes("--engine");

async function main() {
  const auth = await freshAuth();
  const tokens = JSON.stringify(browserTokens(auth));
  const browser = await chromium.launch();

  try {
    const context = await browser.newContext({ viewport: VIEWPORT });
    await context.addInitScript(
      `window.localStorage.setItem("hassTokens", ${JSON.stringify(tokens)});`,
    );
    const page = await context.newPage();

    const language = await coreLanguage(auth.access_token);
    console.log(`Home Assistant language: ${language}`);
    console.log("");

    await addDashboardChecks(page, auth.access_token);

    await page.goto(`${BASE_URL}/${DASHBOARD_PATH}`);
    await page
      .locator("hea-totals-card")
      .first()
      .waitFor({ state: "visible", timeout: PATIENCE_MS });
    // Give the cards time before believing what they show. One caught mid-fetch
    // has every figure empty and reads exactly like a broken deploy.
    await page.waitForTimeout(6000);

    await dashboardChecks(page);
    await periodChecks(page);
    if (ENGINE_MODE) {
      await engineChecks(page, auth.access_token, await engineTotals(auth.access_token));
    } else {
      await figureChecks(page);
    }
    await bundleChecks(page);
    await entityIdChecks(page, auth.access_token, language);
    await cardPickerChecks(page);
  } finally {
    await browser.close();
  }

  report();
}

/**
 * The product's actual claim, asserted against figures the engine computed.
 *
 * Runs only in engine mode, where nothing was seeded. See `engine.mjs` for why
 * it costs an hour and why that cost cannot be removed honestly.
 */
async function engineChecks(page, token, totals) {
  console.log("The engine's own figures, computed in the container:");

  await check("the engine published figures at all", async () => {
    assert(
      totals !== null,
      "no engine figures after the wait - either the demo's meters are not " +
        "advancing, or the accounting never started",
    );
    assert(
      totals.wholeHome.cost > 0,
      `the whole home cost ${totals.wholeHome.cost}, so nothing was accounted`,
    );
  });
  // Stop here rather than assert against zeros. Every reconciliation below
  // holds trivially when nothing has been accounted - 0 equals 0 - so running
  // them on an engine that published nothing would turn the one failure that
  // matters into three passes and a failure.
  if (!totals || totals.wholeHome.cost <= 0) {
    console.log("        the checks below need figures and were not run");
    console.log("");
    return;
  }

  // The central claim, and the one thing a household would never forgive being
  // wrong: what the devices cost, plus what was left over, is what the house
  // cost. "We cannot say 1 + 1 = 3" (ADR-0002). Asserted on the engine's own
  // sensors rather than on anything a card draws, because it is the engine's
  // claim and not the dashboard's.
  await check("device costs plus Untracked reconcile to the whole home", async () => {
    const summed = totals.devices.reduce((total, device) => total + device.cost, 0);
    const residual = Math.abs(summed - totals.wholeHome.cost);
    assert(
      residual <= RECONCILIATION_TOLERANCE,
      `devices and Untracked sum to ${summed.toFixed(4)} against a whole-home ` +
        `figure of ${totals.wholeHome.cost.toFixed(4)}, a residual of ${residual.toFixed(4)}`,
    );
  });

  await check("device energy reconciles to the whole home too", async () => {
    const summed = totals.devices.reduce((total, device) => total + device.energy, 0);
    const residual = Math.abs(summed - totals.wholeHome.energy);
    assert(
      residual <= RECONCILIATION_TOLERANCE,
      `devices and Untracked sum to ${summed.toFixed(4)} kWh against a whole-home ` +
        `figure of ${totals.wholeHome.energy.toFixed(4)} kWh`,
    );
  });

  // The seam nothing else reaches: engine, sensor, recorder, statistics, card.
  // The instance was built an hour ago and has no history behind it, so the
  // engine's lifetime total *is* the figure for today - which is what makes the
  // two directly comparable.
  await check("the card shows the figure the engine computed", async () => {
    const figures = await moneyIn(page, "hea-totals-card");
    assert(figures.length > 0, "the totals card rendered no figure to compare");
    const paid = figures[0];
    const residual = Math.abs(paid - totals.wholeHome.cost);
    assert(
      residual <= CARD_TOLERANCE,
      `the card says ${paid} and the engine says ${totals.wholeHome.cost.toFixed(4)}. ` +
        "The recorder, the statistics compiler and the card's own totalling are " +
        "all in that gap",
    );
  });
  console.log("");
}

/** The instance's own language, which is what decides entity ids (ADR-0018). */
async function coreLanguage(token) {
  const response = await fetch(`${BASE_URL}/api/config`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const config = await response.json();
  return config.language ?? "en";
}

/**
 * The route a household actually takes, driven rather than assumed.
 *
 * The integration registers a dashboard strategy, and what that buys is an
 * entry in Home Assistant's own Add dashboard dialog - no resource to register
 * and nothing to install (ADR-0020). If our entry is not in that list the route
 * silently does not exist, so the dialog is opened and read rather than the
 * dashboard being created behind its back over the websocket.
 *
 * Creating it that way would also have hidden the failure this catches: a
 * strategy that never registers still resolves perfectly well from a config
 * saved by hand.
 */
async function addDashboardChecks(page, token) {
  console.log("Home Assistant offers the dashboard itself:");

  const devicesSensor = await entityIdForUniqueId(token, "_devices");
  assert(devicesSensor, "the integration is not set up on this instance");

  await page.goto(`${BASE_URL}/config/lovelace/dashboards`);
  await page.waitForTimeout(2500);

  const already = await page.locator(`a[href="/${DASHBOARD_PATH}"]`).count();
  await page.getByRole("button", { name: "Add dashboard" }).first().click();
  await page.waitForTimeout(2000);

  await check("Home Energy Advisor is offered in Add dashboard", async () => {
    const offered = await page
      .getByText("Home Energy Advisor", { exact: false })
      .count();
    assert(
      offered > 0,
      "the strategy is not in the Add dashboard dialog, so a household has no " +
        "way to install the dashboard at all",
    );
  });

  if (already > 0) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1000);
    console.log("");
    return;
  }

  await page.getByText("Home Energy Advisor", { exact: false }).last().click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Create" }).first().click({ timeout: 20000 });
  await page.waitForTimeout(3000);
  console.log("  ok    the dashboard was created from the dialog");
  console.log("");
}

async function dashboardChecks(page) {
  console.log("The dashboard a household installs:");

  await check("the generated dashboard renders", async () => {
    const title = await page.title();
    assert(title.length > 0, "the page has no title, so nothing rendered");
  });

  for (const card of CARDS) {
    await check(`${card} is laid out by the strategy`, async () => {
      await showCard(page, DASHBOARD_PATH, card);
      const count = await page.locator(card).count();
      assert(count > 0, `no <${card}> on its tab of the dashboard`);
    });
  }
  // Back to the summary, where the period checks start, as a household lands.
  await showCard(page, DASHBOARD_PATH, "hea-totals-card");
  console.log("");
}

/**
 * Every card follows the dashboard's own period picker.
 *
 * A card that cannot find the picker falls back to a range of its own and says
 * so on its face. That is the fault which produces a page looking entirely
 * reasonable and being wrong - every figure real, and for the wrong dates - and
 * it is what HEA-119 was. Nothing in the unit tests can see it, because the
 * picker is Home Assistant's and the collection is shared through a connection
 * a double does not have.
 *
 * The step back to yesterday belongs here rather than in the fixture: the
 * dashboard opening on a part-finished today is correct behaviour, and a device
 * that runs in the evening reading zero at ten in the morning is not a defect
 * to assert against.
 */
async function periodChecks(page) {
  console.log("The cards follow the dashboard's period picker:");

  await check("no card is stranded on a fallback period", async () => {
    const stranded = await strandedCards(page);
    assert(
      stranded === 0,
      `${stranded} cards never found the period picker, so their figures are ` +
        "for a range of their own choosing",
    );
  });

  // Only when the figures are the seeded week's. In engine mode the data is
  // today - the instance is an hour old - and stepping back would land on a day
  // that has never existed, which would read as the engine having computed
  // nothing.
  if (ENGINE_MODE) {
    console.log("  ok    staying on today, where the engine's figures are");
  } else {
    await stepBackOneDay(page);
    console.log("  ok    stepped back to the last complete day");
  }

  // The picker keys its period to the dashboard, not the tab (HEA-257). A tab
  // that started again on today would show a household figures for a day other
  // than the one it picked, every one of them real.
  await check("the period picked on the summary carries to the devices tab", async () => {
    const onSummary = await periodShown(page, "hea-totals-card");
    await showCard(page, DASHBOARD_PATH, "hea-devices-card");
    // The devices tab was opened once already, before the step back, so its
    // card says "ready" for the period it had then and catches up a moment after
    // it is shown again. Waited for, with a deadline: a card that never catches
    // up is the failure this check exists for.
    let onDevices = await periodShown(page, "hea-devices-card");
    for (let waited = 0; onDevices !== onSummary && waited < 10000; waited += 500) {
      await page.waitForTimeout(500);
      onDevices = await periodShown(page, "hea-devices-card");
    }
    assert(
      onSummary && onSummary === onDevices,
      `the summary shows ${JSON.stringify(onSummary)}, the devices tab ` +
        `${JSON.stringify(onDevices)}`,
    );
    const stranded = await strandedCards(page);
    assert(stranded === 0, `${stranded} cards on the devices tab never found the picker`);
  });
  console.log("");
}

/**
 * The check this suite exists for.
 *
 * HEA-84 rendered cards that were structurally perfect and completely empty,
 * and every unit test passed because each asserted what its own card claimed
 * and none asked what a card must never do. A card showing no figure at all is
 * the failure mode, so it is the thing asserted.
 */
async function figureChecks(page) {
  console.log("Cards carry figures, not just structure:");

  await check("the totals card shows money", async () => {
    const figures = await moneyIn(page, "hea-totals-card");
    assert(figures.length > 0, "the totals card rendered no currency figure at all");
    assert(
      figures.some((amount) => amount > 0),
      `every figure on the totals card is zero: ${figures.join(", ")}`,
    );
  });

  await check("the device costs card draws a bar for every device it should", async () => {
    // Asked of the card rather than of the screen: with a dozen devices the
    // legend collapses its overflow behind a "more" chip (HEA-100), so reading
    // the rendered text reports devices missing that were drawn.
    const drawn = new Set(await chartSeriesNames(page, "hea-device-costs-card"));

    // A circuit holding metered devices gets **no bar of its own**: one for it
    // and one for each device inside it would draw the same energy twice, and a
    // bar chart is where a reader adds them up. It gets a bar for the part of it
    // nothing else accounts for, and the table carries the subtotal (HEA-153).
    const containers = DEVICES.filter((device) => device.contains?.length);
    const containerNames = new Set(containers.map((device) => device.name));

    const missing = DEVICES.filter(
      (device) => !containerNames.has(device.name) && !drawn.has(device.name),
    ).map((device) => device.name);
    assert(missing.length === 0, `no bar drawn for: ${missing.join(", ")}`);

    for (const container of containers) {
      assert(
        drawn.has(`${container.name} Untracked`),
        `expected a bar named "${container.name} Untracked"; drawn: ${[...drawn].join(", ")}`,
      );
      assert(
        !drawn.has(container.name),
        `"${container.name}" has its own bar as well as the devices inside it, ` +
          `which draws that energy twice`,
      );
    }
  });

  await check("each battery's loss has a bar, and the pool's is not drawn again", async () => {
    // The pool's Battery Losses holds every battery's share (ADR-0031), so a bar
    // for it beside theirs would draw the loss twice. Matched on the battery's
    // own name in brackets, which is the part of the row's name that is not
    // translated.
    const drawn = [...new Set(await chartSeriesNames(page, "hea-device-costs-card"))];
    const shares = BATTERIES.map((battery) =>
      drawn.find((name) => name.endsWith(`(${battery.name})`)),
    );
    assert(
      shares.every(Boolean),
      `no bar for a battery's loss; drawn: ${drawn.join(", ")}`,
    );
    const pool = shares[0].slice(0, shares[0].lastIndexOf(" ("));
    assert(
      !drawn.some(
        (name) => name === pool || (name.startsWith(`${pool} `) && !shares.includes(name)),
      ),
      `"${pool}" is drawn as well as the batteries inside it; drawn: ${drawn.join(", ")}`,
    );
  });

  await check("the devices card shows a figure for every device", async () => {
    const figures = await moneyIn(page, "hea-devices-card");
    // Four money columns a row - paid, would have paid, saved - plus the
    // Untracked remainder alongside the tracked devices.
    assert(
      figures.length >= DEVICES.length,
      `${figures.length} figures for ${DEVICES.length} devices`,
    );
  });

  await check("a device that lost money shows it as a loss", async () => {
    const figures = await moneyIn(page, "hea-devices-card");
    // The demo house runs its car charger off stored energy that cost more than
    // the tariff it displaced, which is a real outcome of battery arbitrage and
    // the one figure a household is most likely to disbelieve. If it renders as
    // a positive the sign has been lost somewhere between the engine and the
    // screen, and every saving on the page is then suspect.
    assert(
      figures.some((amount) => amount < 0),
      "no negative figure anywhere on the card, though the seeded house has one",
    );
  });

  await check("self-sufficiency counts the solar the battery stored", async () => {
    // The seeded battery holds stored sunshine (ADR-0033), so the headline
    // counts it and says so. Missing, the new statistic never reached the card,
    // and the headline is quietly leaving the battery out. Either language,
    // because card strings follow the instance's.
    const text = await cardText(page, "hea-self-sufficiency-card");
    assert(
      /including stored generation|incluida la generación almacenada/.test(text),
      "the headline does not say it includes stored solar",
    );
  });

  await check("what the installation earned shows all three parts", async () => {
    // The seeded house has panels, a battery and an export price, so every part
    // applies (ADR-0034). A part missing means its statistic never reached the
    // card: the whole home's savings, the battery's share of them, or the
    // Energy Dashboard's own compensation for the exports.
    const text = await cardText(page, "hea-installation-card");
    for (const [part, pattern] of [
      ["generation saved", /Generation saved|Ahorrado con generación/],
      ["battery saved", /Battery saved|Ahorrado con la batería/],
      ["exports earned", /Exports earned|Ganado exportando/],
    ]) {
      assert(pattern.test(text), `the card does not show ${part}`);
    }
  });

  await check("no card on either tab renders the empty-period message", async () => {
    for (const card of ["hea-totals-card", "hea-devices-card"]) {
      await showCard(page, DASHBOARD_PATH, card);
      const empty = await page.getByText("No cost recorded in this period").count();
      assert(empty === 0, `a card beside ${card} reported an empty period against a seeded week`);
    }
  });
  console.log("");

  await costRangeChecks(page);
}

/**
 * The cost range: that it can be reached, and that reaching it holds still.
 *
 * Both of these are checks only a browser can make, and the absence of either
 * has already cost a release.
 *
 * The range column could never appear at all for as long as it existed, because
 * the condition gating it could not be satisfied, and the unit test asserted the
 * same wrong condition (HEA-194). Then the rollover that replaced it was shown
 * by switching `display` from `none` to `inline`, which puts the text into the
 * cell and re-sizes every column in the table (HEA-203). `happy-dom` has no
 * layout engine, so a markup test passes whichever way the element displays, and
 * there was no house with a bound figure on it to point a real browser at
 * (HEA-204).
 */
async function costRangeChecks(page) {
  console.log("The cost range:");
  await showCard(page, DASHBOARD_PATH, "hea-devices-card");

  // Where the table has room the range is a column of its own, and where it has
  // not it moves behind Paid (HEA-224). The heading is matched by its shape -
  // "Paid (min-max)", "Pagado (mín-máx)" - because the run is in two languages.
  const rangeHeadings = () =>
    page
      .locator("hea-devices-card")
      .first()
      .evaluate((card) =>
        [...card.shadowRoot.querySelectorAll("thead th")]
          .map((cell) => cell.textContent.trim())
          .filter((heading) => /\(.+-.+\)/.test(heading)),
      );

  await check("on a wide screen the cost range is a column of its own", async () => {
    const headings = await rangeHeadings();
    assert(
      headings.length === 1,
      `expected one range column at ${VIEWPORT.width}px, found ${JSON.stringify(headings)}`,
    );
  });

  // A phone's width, below Home Assistant's own breakpoint, for the reduced
  // table. The card redraws when the screen crosses it.
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1500);

  await check("on a phone the range moves behind Paid", async () => {
    const headings = await rangeHeadings();
    assert(headings.length === 0, `a range column at phone width: ${headings}`);
  });

  await check("the devices card offers a cost range to reveal", async () => {
    const reveals = await page
      .locator("hea-devices-card")
      .first()
      .locator(".reveal")
      .count();
    assert(
      reveals > 0,
      "no figure on the devices card offers a range. Either the option is off " +
        "on this house, or the range is unreachable again (HEA-194).",
    );
  });

  await check("revealing the range does not move the table", async () => {
    const widths = () =>
      page
        .locator("hea-devices-card")
        .first()
        .evaluate((card) => {
          const cells = card.shadowRoot.querySelectorAll(
            "tbody tr:first-child th, tbody tr:first-child td",
          );
          return [...cells].map((cell) => Math.round(cell.getBoundingClientRect().width));
        });

    // Any row's cells give the table's column widths, so the first is as good
    // as any to measure. What is hovered is the first figure that actually
    // offers a range, which is not the first row: the untracked remainder
    // publishes no bounds and so carries no reveal to hover.
    const closed = await widths();
    await page.locator("hea-devices-card").first().locator(".reveal").first().hover();
    await page.waitForTimeout(400);
    const open = await widths();

    const moved = closed
      .map((width, index) => [index, width, open[index]])
      .filter(([, was, now]) => was !== now);
    assert(
      moved.length === 0,
      "revealing the range re-laid the table out: " +
        moved.map(([index, was, now]) => `column ${index} ${was} -> ${now}`).join(", "),
    );

    // On screen as well as out of flow. An overlay positioned off the left edge
    // would satisfy the check above and be unreadable.
    const box = await page
      .locator("hea-devices-card")
      .first()
      .evaluate((card) => {
        const shown = [...card.shadowRoot.querySelectorAll(".revealed")]
          .map((element) => element.getBoundingClientRect())
          .filter((rect) => rect.width > 0);
        return shown.length ? { left: shown[0].left, width: shown[0].width } : null;
      });
    assert(box !== null, "nothing became visible when the range was revealed");
    assert(box.left >= 0, `the revealed range sits off the left edge at ${box.left}px`);
  });

  // Back to the width every other check expects.
  await page.setViewportSize(VIEWPORT);
  await page.waitForTimeout(1500);
  console.log("");
}

/**
 * Every currency figure a card rendered, as numbers.
 *
 * Read from the rendered text rather than from any internal state, because what
 * the household sees is the claim being tested. Parsed for both separators: the
 * demo runs in Europe/Madrid and a Spanish instance formats 1.234,56 where an
 * English one formats 1,234.56.
 */
async function moneyIn(page, card) {
  const text = await cardText(page, card);
  // The minus can fall either side of the symbol: a card renders -€0.29 and a
  // locale may render €-0.29. Reading only one of them turns a loss into a
  // saving, which is the single figure on the page it matters most to get right.
  const matches = text.match(/-?[€$£]\s?-?[\d.,]+|-?[\d.,]+\s?[€$£]/g) ?? [];
  return matches
    .map((raw) => {
      const negative = raw.trimStart().startsWith("-") || raw.includes("-");
      const digits = raw.replace(/[^\d.,]/g, "");
      // Whichever separator comes last is the decimal one.
      const normalised =
        digits.lastIndexOf(",") > digits.lastIndexOf(".")
          ? digits.replace(/\./g, "").replace(",", ".")
          : digits.replace(/,/g, "");
      const amount = Number.parseFloat(normalised);
      return negative ? -amount : amount;
    })
    .filter((amount) => Number.isFinite(amount));
}

/**
 * What the page actually fetched from the integration.
 *
 * Stale modules left beside the bundle are still served, and a screenshot cannot
 * tell them apart from a good load. Asking the page what it fetched is the only
 * reliable answer, so it is checked here rather than by eye.
 */
async function bundleChecks(page) {
  console.log("The bundle the integration serves:");

  const requests = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/home_energy_advisor/"))
      .map((entry) => ({ name: entry.name, size: entry.transferSize || entry.encodedBodySize })),
  );

  await check("the cards arrive as a single request", async () => {
    assert(requests.length > 0, "the page fetched nothing from /home_energy_advisor/");
    assert(
      requests.length === 1,
      `${requests.length} requests, so old module files are still being served:\n` +
        requests.map((request) => `          ${request.name}`).join("\n"),
    );
  });

  await check("the bundle is the expected size", async () => {
    const kb = Math.round(requests[0].size / 1024);
    assert(
      kb >= BUNDLE_KB.min && kb <= BUNDLE_KB.max,
      `the bundle is ${kb} KB, outside the expected ${BUNDLE_KB.min}-${BUNDLE_KB.max} KB`,
    );
  });

  await check("the url carries a content digest", async () => {
    assert(
      /\/home_energy_advisor\/[^/]+-[0-9a-f]{6,}\/hea-cards\.js/.test(requests[0].name),
      `no version and digest in ${requests[0].name}`,
    );
  });
  console.log("");
}

/**
 * The bug class that cannot be reproduced on an English instance at all.
 *
 * Home Assistant builds an entity id from the entity's *translated* name in 41
 * languages, Spanish among them. A card composing `sensor.<key>_actual_cost`
 * asks for something that exists only in English, and every card on a Spanish
 * install renders empty (ADR-0018). The integration publishes the real ids on
 * its devices sensor precisely so nothing has to guess.
 *
 * On a Spanish instance this asserts the ids really did move - otherwise the
 * whole Spanish run could pass while proving nothing, which is the shape of
 * failure this project has already met once.
 */
async function entityIdChecks(page, token, language) {
  console.log("Entity ids come from Home Assistant, not from a template:");

  // Resolved by unique_id, which is the rule this check exists to enforce. The
  // first version of this suite composed the English id and reported that a
  // Spanish instance had published no devices - the bug, in the test for it.
  const devicesSensor = await entityIdForUniqueId(token, "_devices");
  assert(devicesSensor, "no devices sensor is registered on this instance");
  const devices = await fetch(`${BASE_URL}/api/states/${devicesSensor}`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((response) => response.json());
  const rows = devices?.attributes?.devices ?? [];

  await check("the devices sensor publishes a statistic id per device", async () => {
    assert(rows.length > 0, "the devices sensor published no devices");
    for (const row of rows) {
      assert(
        typeof row.statistics?.actual_cost === "string",
        `${row.key} publishes no actual_cost statistic id`,
      );
    }
  });

  if (language === "en") {
    console.log("        (the translated-id check needs a Spanish instance)");
    console.log("");
    return;
  }

  await check("a translated instance really did move the entity ids", async () => {
    const composed = rows.filter((row) => row.statistics.actual_cost.endsWith("_actual_cost"));
    assert(
      composed.length === 0,
      "entity ids still end in the English suffix, so this instance is not " +
        `translated and the run proves nothing: ${composed[0]?.statistics.actual_cost}`,
    );
  });

  await check("the cards still render against translated ids", async () => {
    const figures = await moneyIn(page, "hea-totals-card");
    assert(
      figures.some((amount) => amount > 0),
      "the totals card is empty on a translated instance - the exact failure " +
        "ADR-0018 exists to prevent",
    );
  });
  console.log("");
}

/**
 * That a household can find the cards at all.
 *
 * The dashboard strategy is one of three routes HEA-94 ships; this is the one
 * for somebody who already has a dashboard they like. If the cards are not in
 * the picker, that route silently does not exist.
 */
async function cardPickerChecks(page) {
  console.log("The cards are offered in the card picker:");

  await check("the picker lists Home Energy Advisor's cards", async () => {
    const registered = await page.evaluate(() =>
      Object.keys(window.customCards ?? {}).length > 0
        ? window.customCards.map((card) => card.type)
        : (window.customCards ?? []).map((card) => card.type),
    );
    const ours = registered.filter((type) => type.startsWith("hea-"));
    assert(
      ours.length >= CARDS.length - 1,
      `only ${ours.length} cards registered with the picker: ${ours.join(", ")}`,
    );
  });
  console.log("");
}

function report() {
  const failed = results.filter((result) => !result.ok);
  console.log("");
  console.log(`${results.length - failed.length} of ${results.length} checks passed.`);
  if (failed.length > 0) {
    console.log("");
    console.log("Failed:");
    for (const result of failed) console.log(`  ${result.name}`);
    process.exitCode = 1;
  }
}

await main();
