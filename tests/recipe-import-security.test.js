const test = require("node:test");
const assert = require("node:assert/strict");
const dns = require("node:dns").promises;
const http = require("node:http");
const https = require("node:https");
const { EventEmitter } = require("node:events");
const { Readable } = require("node:stream");
const zlib = require("node:zlib");
const { assertSafePublicUrl, fetchPublicHtml } = require("../server.js");

function fakeRequest(t, transport, responses, inspect) {
  let count = 0;
  t.mock.method(transport, "request", (url, options, onResponse) => {
    const index = count++;
    if (inspect) inspect(url, options, index);
    const request = new EventEmitter();
    request.end = () => {
      const { status = 200, headers = { "content-type": "text/html" }, body = "<html>Recipe</html>" } = responses[index];
      const response = Readable.from([Buffer.from(body)]);
      response.statusCode = status;
      response.headers = headers;
      queueMicrotask(() => onResponse(response));
    };
    return request;
  });
  return () => count;
}

test("recipe fetch pins validated DNS address while retaining the original HTTPS hostname", async (t) => {
  let lookups = 0;
  t.mock.method(dns, "lookup", async () => {
    lookups++;
    return [{ address: lookups === 1 ? "93.184.216.34" : "127.0.0.1", family: 4 }];
  });
  const count = fakeRequest(t, https, [{}], (url, options) => {
    assert.equal(url.hostname, "recipe.example");
    assert.equal(url.protocol, "https:");
    assert.equal(options.agent, false);
    options.lookup("recipe.example", { all: false }, (err, address, family) => {
      assert.ifError(err);
      assert.equal(address, "93.184.216.34");
      assert.equal(family, 4);
    });
    options.lookup("recipe.example", { all: true }, (err, addresses) => {
      assert.ifError(err);
      assert.deepEqual(addresses, [{ address: "93.184.216.34", family: 4 }]);
    });
  });
  assert.equal(await fetchPublicHtml("https://recipe.example/dinner"), "<html>Recipe</html>");
  assert.equal(count(), 1);
  assert.equal(lookups, 1);
});

test("redirects are revalidated and cannot connect to private addresses", async (t) => {
  t.mock.method(dns, "lookup", async (hostname) =>
    [{ address: hostname === "start.example" ? "93.184.216.34" : "127.0.0.1", family: 4 }]);
  const count = fakeRequest(t, http, [{ status: 302, headers: { location: "http://private.example/admin" } }]);
  await assert.rejects(fetchPublicHtml("http://start.example/"), /restricted address/);
  assert.equal(count(), 1);
});

test("public redirects use a fresh pinned address for each hop", async (t) => {
  const resolvedHosts = [];
  t.mock.method(dns, "lookup", async (hostname) => {
    resolvedHosts.push(hostname);
    return [{ address: hostname === "start.example" ? "93.184.216.34" : "1.1.1.1", family: 4 }];
  });
  const count = fakeRequest(t, http, [
    { status: 302, headers: { location: "http://next.example/recipe" } },
    { body: "<html>Redirected recipe</html>" },
  ], (url, options, index) => {
    assert.equal(url.hostname, index === 0 ? "start.example" : "next.example");
    options.lookup(url.hostname, { all: false }, (err, address) => {
      assert.ifError(err);
      assert.equal(address, index === 0 ? "93.184.216.34" : "1.1.1.1");
    });
  });
  assert.equal(await fetchPublicHtml("http://start.example/"), "<html>Redirected recipe</html>");
  assert.equal(count(), 2);
  assert.deepEqual(resolvedHosts, ["start.example", "next.example"]);
});

test("DNS answers containing any private address and special IPv6 addresses are rejected", async (t) => {
  t.mock.method(dns, "lookup", async () => [
    { address: "93.184.216.34", family: 4 },
    { address: "10.0.0.1", family: 4 },
  ]);
  await assert.rejects(assertSafePublicUrl("https://mixed.example/"), /restricted address/);
  for (const address of ["::1", "::ffff:7f00:1", "2002:7f00:1::", "2001:db8::1"]) {
    await assert.rejects(assertSafePublicUrl(`http://[${address}]/`), /Private IP/);
  }
  const safe = await assertSafePublicUrl("https://[2606:4700:4700::1111]/");
  assert.equal(safe.family, 6);
});

test("recipe fetch retains content-type and size limits", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  fakeRequest(t, http, [
    { headers: { "content-type": "application/json" } },
    { body: "x".repeat(2 * 1024 * 1024 + 1) },
  ]);
  await assert.rejects(fetchPublicHtml("http://recipe.example/"), { publicStatus: 400 });
  await assert.rejects(fetchPublicHtml("http://recipe.example/"), { publicStatus: 413 });
});

test("compressed HTML is decoded and its expanded size is limited", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  const headers = { "content-type": "text/html", "content-encoding": "gzip" };
  fakeRequest(t, http, [
    { headers, body: zlib.gzipSync("<html>Recipe</html>") },
    { headers, body: zlib.gzipSync("x".repeat(2 * 1024 * 1024 + 1)) },
  ]);
  assert.equal(await fetchPublicHtml("http://recipe.example/"), "<html>Recipe</html>");
  await assert.rejects(fetchPublicHtml("http://recipe.example/"), { publicStatus: 413 });
});
