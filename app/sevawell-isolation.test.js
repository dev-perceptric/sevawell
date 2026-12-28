'use strict';
// Sevawell handles clinical conversations. These pin what separates it from the
// StenoAI project it is based on, so merging upstream cannot quietly undo it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
const { build } = require('./package.json');

test('no analytics key is present, and startup stops without one', () => {
  assert.match(source, /const POSTHOG_API_KEY = '';/);
  assert.doesNotMatch(source, /phc_[A-Za-z0-9]{20,}/);
  assert.match(source, /async function initTelemetry\(\) \{\s*if \(IS_E2E \|\| !POSTHOG_API_KEY\)/);
  assert.match(source, /if \(!POSTHOG_API_KEY\) return \{ success: true, telemetry_enabled: false \};/);
});

test('updates never come from the StenoAI releases', () => {
  assert.match(source, /const UPDATE_CHECK_URL = '';/);
  assert.equal(build.publish, null);
});

test('no StenoAI sign-in credentials are shipped', () => {
  assert.doesNotMatch(source, /apps\.googleusercontent\.com|GOCSPX-/);
  assert.doesNotMatch(source, /OUTLOOK_CLIENT_ID = '[0-9a-f-]{36}'/);
  assert.doesNotMatch(JSON.stringify(build), /Skrape/);
});

test('notes are kept apart from an installed StenoAI', () => {
  const body = source.slice(source.indexOf('function getUserDataDir()'));
  const fn = body.slice(0, body.indexOf('\n}'));
  assert.equal(fn.match(/'sevawell'/g).length, 3);
  assert.doesNotMatch(fn, /'stenoai'/);
});
