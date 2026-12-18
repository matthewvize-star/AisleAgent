'use strict';

const http = require('node:http');

const FIELD_MASK = 'places.id,places.displayName,places.location,places.formattedAddress';
const MAX_BODY_BYTES = 1024;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;
const MAX_GLOBAL_REQUESTS = 120;
const MAX_IN_FLIGHT = 10;

function validCoordinates(latitude, longitude) {
  return typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
}

function createServer({ apiKey, fetchImpl = globalThis.fetch } = {}) {
  const clients = new Map();
  let globalWindow = { count: 0, reset: 0 };
  let inFlight = 0;
  function send(res, status, value) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end(JSON.stringify(value));
  }

  const server = http.createServer(async (req, res) => {
    if (req.url !== '/nearby') return send(res, 404, { error: 'Not found' });
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const now = Date.now();
    if (now >= globalWindow.reset) globalWindow = { count: 0, reset: now + WINDOW_MS };
    if (++globalWindow.count > MAX_GLOBAL_REQUESTS) return send(res, 429, { error: 'Too many requests' });
    for (const [key, client] of clients) if (now >= client.reset) clients.delete(key);
    const clientId = req.socket.remoteAddress || 'unknown';
    const client = clients.get(clientId) || { count: 0, reset: now + WINDOW_MS };
    if (!clients.has(clientId) && clients.size >= 10000) return send(res, 503, { error: 'Service busy' });
    client.count++;
    clients.set(clientId, client);
    if (client.count > MAX_REQUESTS) return send(res, 429, { error: 'Too many requests' });
    if (!apiKey) return send(res, 503, { error: 'Search unavailable' });
    if ((req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return send(res, 415, { error: 'JSON required' });
    }
    if (Number(req.headers['content-length']) > MAX_BODY_BYTES) {
      res.setHeader('Connection', 'close');
      req.resume();
      return send(res, 413, { error: 'Request too large' });
    }

    let bytes = 0;
    let body = '';
    try {
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > MAX_BODY_BYTES) {
          res.setHeader('Connection', 'close');
          req.resume();
          return send(res, 413, { error: 'Request too large' });
        }
        body += chunk.toString('utf8');
      }
      const input = JSON.parse(body);
      if (!input || typeof input !== 'object' || Array.isArray(input) ||
          Object.keys(input).some(key => !['latitude', 'longitude'].includes(key)) ||
          !validCoordinates(input.latitude, input.longitude)) {
        return send(res, 400, { error: 'Invalid coordinates' });
      }
      if (inFlight >= MAX_IN_FLIGHT) return send(res, 503, { error: 'Service busy' });
      inFlight++;
      try {
        const upstream = await fetchImpl('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': FIELD_MASK,
          },
          body: JSON.stringify({
            includedTypes: ['supermarket', 'grocery_store'],
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
            locationRestriction: {
              circle: { center: { latitude: input.latitude, longitude: input.longitude }, radius: 5000 },
            },
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!upstream.ok) return send(res, 502, { error: 'Search unavailable' });
        let data;
        try {
          data = await upstream.json();
        } catch {
          return send(res, 502, { error: 'Search unavailable' });
        }
        if (!data || typeof data !== 'object' || (data.places !== undefined && !Array.isArray(data.places))) {
          return send(res, 502, { error: 'Search unavailable' });
        }
        const places = (data.places || []).slice(0, 20).filter(place =>
          place && typeof place.id === 'string' && place.id && place.id.length <= 512 &&
          typeof place.displayName?.text === 'string' && place.displayName.text && place.displayName.text.length <= 512 &&
          validCoordinates(place.location?.latitude, place.location?.longitude)
        ).map(place => ({
          id: place.id,
          name: place.displayName.text,
          latitude: place.location.latitude,
          longitude: place.location.longitude,
          address: typeof place.formattedAddress === 'string' && place.formattedAddress.length <= 2048 ? place.formattedAddress : null,
        }));
        return send(res, 200, { places });
      } finally {
        inFlight--;
      }
    } catch (error) {
      if (error instanceof SyntaxError) return send(res, 400, { error: 'Invalid JSON' });
      return send(res, 502, { error: 'Search unavailable' });
    }
  });
  server.headersTimeout = 15000;
  server.requestTimeout = 15000;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  createServer({ apiKey: process.env.GOOGLE_PLACES_API_KEY }).listen(port, '0.0.0.0', () => {
    console.log(`Places proxy listening on port ${port}`);
  });
}

module.exports = { createServer, FIELD_MASK };
