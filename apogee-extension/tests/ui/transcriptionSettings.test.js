import test from "node:test";
import assert from "node:assert/strict";

import { initTranscriptionSettings } from "../../ui/transcriptionSettings.js";

function setup() {
  const calls = [];
  const panels = {};

  const state = {
    openai: {
      hasApiKey: false,
      consent: false,
      permission: false,
    },
    groq: {
      hasApiKey: false,
      consent: false,
      permission: false,
    },
  };

  for (const provider of ["openai", "groq"]) {
    const controls = {};

    for (const name of [
      "key",
      "key-status",
      "save-key",
      "clear-key",
      "grant",
      "revoke",
      "status",
    ]) {
      controls[name] = {
        value: "",
        disabled: true,
        textContent: "",
        addEventListener(event, callback) {
          this[event] = callback;
        },
      };
    }

    panels[provider] = {
      controls,
      setAttribute() {},
      querySelector(selector) {
        const name = selector.split('"')[1];
        return controls[name];
      },
    };
  }

  const root = {
    querySelector(selector) {
      return panels[selector.split('"')[1]];
    },
  };

  async function sendMessage(message) {
    calls.push(message);

    if (message.action === "transcription-settings-save") {
      const { provider, apiKey, consent } = message.payload;

      if (apiKey !== undefined) {
        state[provider].hasApiKey = Boolean(apiKey);
        state[provider].consent = false;
      }

      if (consent !== undefined) {
        state[provider].consent = consent;
      }
    }

    return {
      providers: structuredClone(state),
    };
  }

  return { root, panels, calls, state, sendMessage };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("startup reads settings without granting consent", async () => {
  const ctx = setup();

  await initTranscriptionSettings({
    ...ctx,
    translate: (key) => key,
  });

  assert.equal(ctx.calls.length, 1);
  assert.equal(ctx.calls[0].action, "transcription-settings-get");

  assert.equal(ctx.panels.openai.controls.grant.disabled, true);
  assert.equal(ctx.panels.groq.controls.grant.disabled, true);
});

test("saving credentials does not grant consent", async () => {
  const ctx = setup();

  await initTranscriptionSettings({
    ...ctx,
    translate: (key) => key,
  });

  const controls = ctx.panels.openai.controls;

  controls.key.value = "test-key";
  controls["save-key"].click();

  await flush();

  assert.equal(controls.key.value, "");
  assert.equal(ctx.state.openai.hasApiKey, true);
  assert.equal(ctx.state.openai.consent, false);
  assert.equal(ctx.state.groq.hasApiKey, false);
});

test("denied browser permission does not grant consent", async () => {
  const ctx = setup();
  ctx.state.openai.hasApiKey = true;

  await initTranscriptionSettings({
    ...ctx,
    requestPermission: async () => false,
    translate: (key) => key,
  });

  ctx.panels.openai.controls.grant.click();

  await flush();

  assert.equal(ctx.state.openai.consent, false);
  assert.equal(ctx.calls.length, 1);
});

test("explicit permission grants provider-specific consent", async () => {
  const ctx = setup();
  ctx.state.openai.hasApiKey = true;

  await initTranscriptionSettings({
    ...ctx,
    requestPermission: async (provider) => {
      ctx.state[provider].permission = true;
      return true;
    },
    translate: (key) => key,
  });

  ctx.panels.openai.controls.grant.click();

  await flush();

  assert.equal(ctx.state.openai.consent, true);
  assert.equal(ctx.state.groq.consent, false);
});

test("revoking consent disables cloud transcription", async () => {
  const ctx = setup();

  ctx.state.openai.hasApiKey = true;
  ctx.state.openai.consent = true;
  ctx.state.openai.permission = true;

  await initTranscriptionSettings({
    ...ctx,
    translate: (key) => key,
  });

  ctx.panels.openai.controls.revoke.click();

  await flush();

  assert.equal(ctx.state.openai.consent, false);
  assert.equal(ctx.state.openai.hasApiKey, true);
});

function setupPreference(t, saved) {
  const ctx = setup();
  const stored = {};

  if (saved !== undefined) {
    stored.transcriptionPreferredProvider = saved;
  }

  const select = {
    value: "local",
    disabled: false,
    addEventListener(event, callback) {
      this[event] = callback;
    },
  };

  const query = ctx.root.querySelector.bind(ctx.root);

  ctx.root.querySelector = (selector) =>
    selector === "#transcriptionPreferredProvider" ? select : query(selector);

  const previousChrome = globalThis.chrome;

  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          return { [key]: stored[key] };
        },
        async set(values) {
          Object.assign(stored, values);
        },
      },
    },
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  return { ...ctx, select, stored };
}

test("preferred provider defaults to local", async (t) => {
  const ctx = setupPreference(t);

  await initTranscriptionSettings(ctx);

  assert.equal(ctx.select.value, "local");
  assert.equal(ctx.select.disabled, false);
});

test("saved provider is restored on startup", async (t) => {
  const ctx = setupPreference(t, "groq");

  await initTranscriptionSettings(ctx);

  assert.equal(ctx.select.value, "groq");
});

test("changing provider persists the preference", async (t) => {
  const ctx = setupPreference(t);

  await initTranscriptionSettings(ctx);

  ctx.select.value = "groq";
  await ctx.select.change();

  assert.equal(ctx.stored.transcriptionPreferredProvider, "groq");
});

test("invalid saved provider defaults to local", async (t) => {
  const ctx = setupPreference(t, "unknown-provider");

  await initTranscriptionSettings(ctx);

  assert.equal(ctx.select.value, "local");
});

test("restoring cloud preference does not grant consent", async (t) => {
  const ctx = setupPreference(t, "groq");

  await initTranscriptionSettings(ctx);

  assert.equal(ctx.select.value, "groq");
  assert.equal(ctx.state.groq.consent, false);
  assert.equal(ctx.state.openai.consent, false);
  assert.equal(ctx.calls.length, 1);
  assert.equal(ctx.panels.groq.controls.grant.disabled, true);
});

test("failed credential save keeps the typed API key", async () => {
  const ctx = setup();
  const baseSendMessage = ctx.sendMessage;
  let saveAttempts = 0;

  const sendMessage = async (message) => {
    if (message.action === "transcription-settings-save") {
      saveAttempts++;
      return { error: "Storage unavailable." };
    }

    return baseSendMessage(message);
  };

  await initTranscriptionSettings({
    ...ctx,
    sendMessage,
    translate: (key) => key,
  });

  const controls = ctx.panels.openai.controls;

  controls.key.value = "test-key";
  controls["save-key"].click();

  await flush();

  assert.equal(saveAttempts, 1);
  assert.equal(controls.key.value, "test-key");
  assert.equal(controls.status.textContent, "transcriptionSettingsError");
});
