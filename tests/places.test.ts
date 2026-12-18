import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { manualStore } from '../src/places/types';
import { searchNearby } from '../src/places/api';
import { distanceMeters, formatDistance } from '../src/places/distance';

const require = createRequire(import.meta.url);
const { createServer, FIELD_MASK } = require('../places-proxy/server.cjs');
let upstreamRequest: { url: string; options: RequestInit } | undefined;
const server = createServer({
  apiKey: 'server-test-key',
  fetchImpl: async (url: string, options: RequestInit) => {
    upstreamRequest = { url, options };
    return new Response(JSON.stringify({ places: [
      { id: 'place-1', displayName: { text: 'Market' }, location: { latitude: 51.5, longitude: -0.1 }, formattedAddress: 'High Street', extra: 'ignored' },
      { id: 'invalid' },
    ] }), { status: 200 });
  },
});
let base: string;
before(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => { await new Promise<void>((resolve, reject) => server.close((error: Error | undefined) => error ? reject(error) : resolve())); });

test('nearby distance is straight-line from the search coordinates', () => {
  const origin = { latitude: 0, longitude: 0 };
  assert.equal(formatDistance(distanceMeters(origin, origin)), '0 m');
  assert.equal(formatDistance(distanceMeters(origin, { latitude: 0.001, longitude: 0 })), '111 m');
  assert.equal(formatDistance(distanceMeters(origin, { latitude: 0.01, longitude: 0 })), '1.1 km');
  assert.equal(formatDistance(distanceMeters(
    { latitude: 0, longitude: 179.999 },
    { latitude: 0, longitude: -179.999 },
  )), '222 m');
  assert.equal(formatDistance(999.6), '1.0 km');
  assert.ok(Number.isFinite(distanceMeters(origin, { latitude: 0, longitude: 180 })));
});

test('proxy sends distance-ranked nearby request and returns only allowed fields', async () => {
  const result = await searchNearby(base, 51.5, -0.1);
  assert.deepEqual(result, [{ id: 'place-1', name: 'Market', latitude: 51.5, longitude: -0.1, address: 'High Street' }]);
  assert.equal(upstreamRequest?.url, 'https://places.googleapis.com/v1/places:searchNearby');
  assert.equal(upstreamRequest?.options.redirect, 'error');
  const headers = upstreamRequest?.options.headers as Record<string, string>;
  assert.equal(headers['X-Goog-FieldMask'], FIELD_MASK);
  const body = JSON.parse(upstreamRequest?.options.body as string);
  assert.deepEqual(body.includedTypes, ['supermarket', 'grocery_store']);
  assert.equal(body.rankPreference, 'DISTANCE');
  assert.equal(body.locationRestriction.circle.radius, 5000);
  assert.equal(JSON.stringify(result).includes('server-test-key'), false);
});

test('proxy rejects invalid input and extra data without forwarding', async () => {
  upstreamRequest = undefined;
  for (const body of [{ latitude: 91, longitude: 0 }, { latitude: 1, longitude: 2, frame: 'data' }]) {
    const response = await fetch(`${base}/nearby`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
  }
  const tooLarge = await fetch(`${base}/nearby`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ' '.repeat(1025),
  });
  assert.equal(tooLarge.status, 413);
  const badType = await fetch(`${base}/nearby`, {
    method: 'POST', headers: { 'Content-Type': 'application/jsonp' }, body: '{}',
  });
  assert.equal(badType.status, 415);
  assert.equal(upstreamRequest, undefined);
});

test('missing configuration and manual store fallback are explicit', async () => {
  await assert.rejects(searchNearby(undefined, 51.5, -0.1), /not configured/);
  await assert.rejects(searchNearby('http://example.com', 51.5, -0.1), /HTTPS/);
  const store = manualStore(' My shop ', 51.5, -0.1);
  assert.equal(store.name, 'My shop');
  assert.match(store.id, /^manual:/);
  assert.deepEqual(manualStore('My shop', 51.5, -0.1), store);
  assert.throws(() => manualStore('', 51.5, -0.1));
  assert.throws(() => manualStore('Shop', NaN, 0));
});

test('upstream errors never expose server credentials', async () => {
  const failing = createServer({
    apiKey: 'secret-server-key',
    fetchImpl: async () => new Response('secret-server-key', { status: 403 }),
  });

  test('proxy limits requests per socket IP despite spoofed forwarding headers', async () => {
    let upstreamCount = 0;
    const limited = createServer({
      apiKey: 'key',
      fetchImpl: async () => { upstreamCount++; return new Response('{}'); },
    });
    await new Promise<void>(resolve => limited.listen(0, '127.0.0.1', resolve));
    try {
      const url = `http://127.0.0.1:${(limited.address() as AddressInfo).port}/nearby`;
      for (let i = 0; i < 31; i++) {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `192.0.2.${i}` },
          body: JSON.stringify({ latitude: 0, longitude: 0 }),
        });
        assert.equal(response.status, i < 30 ? 200 : 429);
      }
      assert.equal(upstreamCount, 30);
    } finally {
      await new Promise<void>(resolve => limited.close(resolve));
    }
  });

  test('proxy caps simultaneous upstream requests', async () => {
    let started = 0;
    let release!: () => void;
    let allStarted!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { allStarted = resolve; });
    const limited = createServer({
      apiKey: 'key',
      fetchImpl: async () => {
        if (++started === 10) allStarted();
        await pending;
        return new Response('{}');
      },
    });
    await new Promise<void>(resolve => limited.listen(0, '127.0.0.1', resolve));
    try {
      const url = `http://127.0.0.1:${(limited.address() as AddressInfo).port}/nearby`;
      const request = () => fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: 0, longitude: 0 }),
      });
      const running = Array.from({ length: 10 }, request);
      await ready;
      assert.equal((await request()).status, 503);
      release();
      assert.ok((await Promise.all(running)).every(response => response.status === 200));
    } finally {
      release();
      await new Promise<void>(resolve => limited.close(resolve));
    }
  });
  await new Promise<void>(resolve => failing.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${(failing.address() as AddressInfo).port}/nearby`;
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 0, longitude: 0 }),
    });
    assert.equal(response.status, 502);
    assert.equal((await response.text()).includes('secret-server-key'), false);
  } finally {
    await new Promise<void>(resolve => failing.close(resolve));
  }
});
