import assert from "node:assert/strict";
import test from "node:test";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

const hotels = [
  "KP Belek",
  "Kaya Belek",
  "Kaya Side",
  "Kaya İzmir",
  "Kaya Artemis",
  "KP Girne",
  "Kaya İstanbul",
  "Palazzo Mansions",
  "Golf Club",
  "Kaya GNH",
];

test("renders default TRY and Expedia budget inputs for every hotel", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /Aylık otel bütçeleri/);
  assert.match(html, /Bütçe sağlığı ve aksiyonlar/);

  for (const hotel of hotels) {
    assert.ok(html.includes(`aria-label="${hotel} bütçesi"`), `${hotel} TRY bütçe girişi eksik`);
    assert.ok(html.includes(`aria-label="${hotel} Expedia bütçesi"`), `${hotel} Expedia bütçe girişi eksik`);
  }
});

test("renders the campaigns route", async () => {
  const response = await render("/kampanyalar");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /KAMPANYA PERFORMANSI/);
  assert.match(html, /Rapor verileri hazırlanıyor/);
  assert.match(html, /Bütçe özeti/);
});

test("does not expose local build paths in rendered HTML", async () => {
  const response = await render();
  const html = await response.text();
  assert.doesNotMatch(html, /\/Users\//);
  assert.doesNotMatch(html, /\.vinext\/fonts/);
});
