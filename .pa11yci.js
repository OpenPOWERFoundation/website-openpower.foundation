// pa11y-ci configuration: WCAG 2.1 AA scan over a representative page set,
// run in CI against the built site (see .github/workflows/hugo_build.yml).
// The scan is advisory until the existing pages are fixed.
//
// Two runners, both fully enabled (no ignored rules): axe and htmlcs
// analyze differently and each catches things the other misses. See the
// README for how this scan is used in CI.
module.exports = {
  defaults: {
    standard: "WCAG2AA",
    runners: ["axe", "htmlcs"],
    timeout: 30000,
    chromeLaunchConfig: {
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
    // axe reports two kinds of result: "violations" (it proved a failure)
    // and "incomplete" (it could not decide and a human must look). pa11y
    // folds both into errors by default, which would fail the build on
    // things axe merely could not measure — notably contrast anywhere an
    // image sits behind or on the element: the hero's photo, and the
    // chevron background-image Bootstrap draws on every .form-select.
    //
    // Capping needs-review at "warning" keeps every rule enabled on every
    // element and still fails the build on proven violations, while the
    // undecidable ones stay visible in the CI output instead of blocking
    // it. This replaces hiding those elements: hideElements drops the
    // element from the DOM both runners see, so it silently deletes ALL
    // coverage of it (an unlabeled select would have gone undetected).
    // What axe cannot measure needs a manual check.
    levelCapWhenNeedsReview: "warning",
    hideElements: [
      // Cloudflare Turnstile widget internals: a third-party, cross-origin
      // iframe we cannot modify (it also ships a hidden input). Cloudflare
      // provides its own accessible challenge inside the widget. Unlike the
      // cases above, this is not a "cannot measure" — it is a "cannot fix",
      // so it stays hidden.
      // NOTE: these exceptions are specific to the managed widget. If the
      // forms move to the invisible mode, remove these, re-run the scan,
      // and re-add only what still fires.
      ".cf-turnstile",
      "iframe[src*='challenges.cloudflare.com']",
      "input[name='cf-turnstile-response']",
    ].join(", "),
  },
  // The URL list is generated from the built site so new pages are
  // scanned automatically instead of relying on someone extending a
  // hand-written list. Alias redirect stubs (Hugo's internal
  // meta-refresh template, no real content) are always skipped.
  //
  // By default, blog posts, tag, member, OpenPOWER Ready and person pages are sampled by one
  // representative each: they are hundreds of instances of one template,
  // and scanning them all costs ~4 minutes on every CI run. Set
  // PA11Y_FULL=1 to sweep every rendered page instead — worth doing
  // before a launch or after touching the blog template.
  urls: (() => {
    const fs = require("fs");
    const path = require("path");
    const site = path.join(__dirname, "public");
    const base = "http://localhost:8080";
    const full = !!process.env.PA11Y_FULL;

    if (!fs.existsSync(site)) {
      throw new Error(".pa11yci.js: build the site first (hugo)");
    }

    const urls = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          walk(path.join(dir, entry.name));
        } else if (entry.name === "index.html") {
          const page = fs.readFileSync(path.join(dir, entry.name), "utf8");
          // Alias stub: CI builds with --minify, which strips the
          // attribute quotes, so match both forms.
          if (/http-equiv=["']?refresh/i.test(page)) {
            continue;
          }
          const url = path.relative(site, dir).replaceAll(path.sep, "/");
          if (!full && /^(blog|tags|members|ready|persons)\/.+/.test(url)) {
            continue;
          }
          const target = `${base}/${url && url + "/"}`;
          // The form sections fade in with WOW.js. axe measures contrast
          // on the first frame, while the section is still partly
          // transparent, and reports failures that are gone a moment
          // later. Give pages with a form time to finish animating.
          urls.push(/<form[\s>]/i.test(page) ? { url: target, wait: 2000 } : target);
        }
      }
    };
    walk(site);

    if (!full) {
      // One representative of each repeated page type the walk above skips.
      urls.push(
        `${base}/blog/openroad-microwatt-for-low-power-applications/`,
        `${base}/members/21unity/`,
        `${base}/ready/alphadataadmpcie7v3/`,
        `${base}/persons/allancantle/`,
      );
    }
    // Sorted so the scan log is deterministic and easy to grep: the walk
    // emits directory-traversal order, and POSIX leaves readdir ordering
    // unspecified. Costs ~0.03ms — the scan itself is minutes.
    const key = (entry) => (typeof entry === "string" ? entry : entry.url);
    return urls
      .concat([`${base}/404.html`])
      .sort((a, b) => key(a).localeCompare(key(b)));
  })(),
};
