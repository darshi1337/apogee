import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { initRemoteSettings } from "../../ui/remoteSettings.js";
import { REMOTE_PROVIDER_IDS } from "../../lib/engines/remoteModels.js";

const html = readFileSync(
  new URL("../../ui/app.html", import.meta.url),
  "utf8",
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
function view(overrides = {}) {
  const provider = {
    consent: false,
    generationConsent: false,
    generationRevision: 0,
    hasApiKey: false,
    model: "",
    catalog: { models: [], stale: false, refreshedAt: null },
    ...overrides,
  };
  return {
    providers: {
      openrouter: structuredClone(provider),
      opencode: structuredClone(provider),
    },
  };
}
async function setup(
  initial = view(),
  respond = () => initial,
  permission = async () => true,
  onChange = () => {},
) {
  const { document, window } = parseHTML(html);
  const calls = [];
  await initRemoteSettings({
    root: document,
    onChange,
    translate: (key) => key,
    requestConsentPermission: permission,
    sendMessage: async (message) => {
      calls.push(message);
      return calls.length === 1 ? initial : respond(message);
    },
  });
  const panel = (provider = "openrouter") =>
    document.querySelector(`[data-remote-provider="${provider}"]`);
  const control = (name, provider) =>
    panel(provider).querySelector(`[data-remote="${name}"]`);
  const fire = (name, type = "click", provider) =>
    control(name, provider).dispatchEvent(new window.Event(type));
  return { document, calls, panel, control, fire };
}

test("startup reads only local settings and exposes explicit remote provider choices", async () => {
  const { document, calls, control } = await setup();
  assert.deepEqual(calls, [
    { target: "service-worker", action: "remote-settings-get" },
  ]);
  assert.equal(control("key").type, "password");
  assert.equal(control("key").getAttribute("autocomplete"), "off");
  assert.equal(control("refresh").disabled, true);
  assert.equal(control("status").textContent, "remoteModelsEmpty");
  assert.equal(
    document.querySelector('input[type="radio"][value="openrouter"]'),
    document.querySelector("#provOpenrouter"),
  );
  assert.equal(
    document.querySelector('input[type="radio"][value="opencode"]'),
    document.querySelector("#provOpencode"),
  );
  const remote = document.querySelector("#remoteSettings");
  assert.equal(
    document.querySelector("#remoteSetupTitle").textContent,
    "Remote providers",
  );
  assert.match(remote.textContent, /consent to sending content/);
  assert.ok(
    remote.closest(".settings-card").querySelector("#autoEngineCheckbox"),
  );
});

test("a configured provider opens its details row", async () => {
  const initial = view();
  initial.providers.openrouter.consent = true;
  const { panel } = await setup(initial);
  assert.equal(panel("openrouter").hasAttribute("open"), true);
  assert.equal(panel("opencode").hasAttribute("open"), false);
});

test("empty catalogs report empty even when the stale flag is set", async () => {
  const { control } = await setup(
    view({ catalog: { models: [], stale: true, refreshedAt: null } }),
  );
  assert.equal(control("status").textContent, "remoteModelsEmpty");
});

test("refresh cannot send before persisted provider consent and key", async () => {
  const { calls, fire, control } = await setup();
  control("consent").checked = true;
  fire("refresh");
  await tick();
  assert.equal(calls.length, 1);
});

test("explicit save carries key and consent; key field clears; refresh stays provider scoped", async () => {
  const approved = view({ consent: true, hasApiKey: true });
  const { calls, control, fire } = await setup(view(), () => approved);
  control("consent").checked = true;
  control("key").value = "secret-key";
  fire("save");
  await tick();
  assert.deepEqual(calls[1], {
    target: "service-worker",
    action: "remote-settings-save",
    payload: {
      provider: "openrouter",
      consent: true,
      generationConsent: false,
      backgroundConsent: false,
      suggestionsConsent: false,
      apiKey: "secret-key",
    },
  });
  assert.equal(control("key").value, "");
  assert.equal(control("refresh").disabled, false);
  assert.equal(control("refresh", "opencode").disabled, true);
  fire("refresh");
  await tick();
  assert.deepEqual(calls[2], {
    target: "service-worker",
    action: "remote-models-refresh",
    payload: { provider: "openrouter" },
  });
});

test("a typed key survives refresh", async () => {
  const approved = view({ consent: true, hasApiKey: true });
  const { control, fire } = await setup(
    view({ consent: true, hasApiKey: true }),
    () => approved,
  );
  control("key").value = "pending-key";
  fire("refresh");
  await tick();
  assert.equal(control("key").value, "pending-key");
});

test("a typed key survives a failed save", async () => {
  const { control, fire } = await setup(view(), () => ({ error: "secret" }));
  control("consent").checked = true;
  control("key").value = "pending-key";
  fire("save");
  await tick();
  assert.equal(control("key").value, "pending-key");
  assert.equal(control("consent").checked, false);
});

test("a failed revoke restores the saved consent checkboxes", async () => {
  const saved = view({
    consent: true,
    hasApiKey: true,
    generationConsent: true,
    backgroundConsent: true,
    suggestionsConsent: true,
  });
  const { control, fire } = await setup(saved, () => ({ error: "secret" }));
  fire("revoke");
  await tick();
  assert.equal(control("consent").checked, true);
  assert.equal(control("generation-consent").checked, true);
  assert.equal(control("background-consent").checked, true);
  assert.equal(control("suggestions-consent").checked, true);
  assert.equal(control("status").textContent, "remoteSettingsError");
});

test("browser permission denial does not persist consent and leaves refresh blocked", async () => {
  const { calls, control, fire } = await setup(
    view(),
    undefined,
    async () => false,
  );
  control("consent").checked = true;
  control("key").value = "secret-key";
  fire("save");
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(control("refresh").disabled, true);
  assert.equal(control("consent").checked, false);
  assert.equal(control("key").value, "");
  assert.equal(control("status").textContent, "remotePermissionDenied");
});

test("stale catalog labels remain inert and cannot be selected", async () => {
  const initial = view({
    consent: true,
    hasApiKey: true,
    model: "model-a",
    catalog: {
      stale: true,
      models: [
        {
          id: "model-a",
          label: "<img src=x onerror=alert(1)>",
          contextTokens: 1000,
        },
      ],
    },
  });
  const { calls, control, fire } = await setup(initial);
  assert.equal(control("status").textContent, "remoteModelsStale");
  assert.equal(control("model").disabled, true);
  assert.equal(control("model").querySelector("img"), null);
  assert.match(control("model").textContent, /<img/);
  fire("model", "change");
  await tick();
  assert.equal(calls.length, 1);
});

test("fresh catalog models are selectable and save provider scoped", async () => {
  const initial = view({
    consent: true,
    hasApiKey: true,
    model: "model-a",
    catalog: {
      stale: false,
      models: [{ id: "model-a", label: "Model A", contextTokens: 1000 }],
    },
  });
  const { calls, control, fire } = await setup(initial);
  assert.equal(control("model").disabled, false);
  fire("model", "change");
  await tick();
  assert.deepEqual(calls[1].payload, {
    provider: "openrouter",
    model: "model-a",
  });
});

test("revoke and key removal are distinct explicit actions", async () => {
  const initial = view({ consent: true, hasApiKey: true });
  const { calls, fire } = await setup(initial);
  fire("revoke");
  await tick();
  assert.deepEqual(calls[1].payload, {
    provider: "openrouter",
    consent: false,
    generationConsent: false,
  });
  fire("clear-key");
  await tick();
  assert.deepEqual(calls[2].payload, { provider: "openrouter", apiKey: "" });
});

test("failed model saves report a save error, not a refresh error", async () => {
  const initial = view({
    consent: true,
    hasApiKey: true,
    model: "model-a",
    catalog: {
      stale: false,
      models: [{ id: "model-a", label: "Model A", contextTokens: 1000 }],
    },
  });
  const { control, fire } = await setup(initial, () => ({ error: "secret" }));
  fire("model", "change");
  await tick();
  assert.equal(control("status").textContent, "remoteSettingsError");
});

test("loading is announced, duplicate refresh is blocked, errors do not expose backend text", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const { control, panel, calls, fire } = await setup(
    view({ consent: true, hasApiKey: true }),
    () => pending,
  );
  fire("refresh");
  assert.equal(control("status").textContent, "remoteModelsLoading");
  assert.equal(panel().getAttribute("aria-busy"), "true");
  assert.equal(control("refresh").disabled, true);
  fire("refresh");
  assert.equal(calls.length, 2);
  finish({ error: "secret-key" });
  await tick();
  assert.equal(panel().getAttribute("aria-busy"), "false");
  assert.equal(control("status").textContent, "remoteModelsRefreshEmpty");
  assert.doesNotMatch(panel().textContent, /secret-key/);
});

test("both remote providers expose the same control set", () => {
  const { document } = parseHTML(html);
  const panels = REMOTE_PROVIDER_IDS.map((provider) =>
    document.querySelector(`[data-remote-provider="${provider}"]`),
  );
  const controls = (panel) =>
    [...panel.querySelectorAll("[data-remote]")]
      .map((element) => element.getAttribute("data-remote"))
      .sort();
  assert.deepEqual(controls(panels[0]), controls(panels[1]));
});
test("invalid startup response fails closed", async () => {
  const { calls, control, fire } = await setup({ error: "unavailable" });
  assert.equal(control("save").disabled, true);
  assert.equal(control("refresh").disabled, true);
  assert.equal(control("status").textContent, "remoteSettingsLoadError");
  fire("save");
  fire("refresh");
  await tick();
  assert.equal(calls.length, 1);
});

test("revoking during refresh prevents its late response from restoring consent", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const approved = view({ consent: true, hasApiKey: true });
  const revoked = view({ consent: false, hasApiKey: true });
  const { control, calls, fire } = await setup(approved, (message) =>
    message.action === "remote-models-refresh" ? pending : revoked,
  );
  fire("refresh");
  assert.equal(control("revoke").disabled, false);
  fire("revoke");
  await tick();
  assert.equal(calls[2].payload.consent, false);
  assert.equal(control("consent").checked, false);
  finish(approved);
  await tick();
  assert.equal(control("consent").checked, false);
  assert.equal(control("refresh").disabled, true);
});

test("failed refresh rereads retained catalog and announces stale availability", async () => {
  const good = view({ consent: true, hasApiKey: true });
  const retained = view({
    consent: true,
    hasApiKey: true,
    catalog: {
      stale: true,
      models: [{ id: "saved", label: "Last good model", contextTokens: 1000 }],
    },
  });
  const { control, calls, fire } = await setup(good, (message) =>
    message.action === "remote-models-refresh"
      ? { error: "offline" }
      : retained,
  );
  fire("refresh");
  await tick();
  assert.equal(calls[2].action, "remote-settings-get");
  assert.match(control("model").textContent, /Last good model/);
  assert.equal(control("status").textContent, "remoteModelsRefreshError");
});

test("denied generation permission keeps saved catalog consent visible", async () => {
  const saved = view({ consent: true, hasApiKey: true });
  const { calls, control, fire } = await setup(
    saved,
    undefined,
    async () => false,
  );
  control("generation-consent").checked = true;
  fire("save");
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(control("consent").checked, true);
  assert.equal(control("generation-consent").checked, false);
  assert.equal(control("refresh").disabled, false);
  assert.equal(control("status").textContent, "remotePermissionDenied");
});

test("generation opt-in requests content permission from Save and stays separate from catalog consent", async () => {
  const requested = [];
  const { calls, control, fire } = await setup(
    view(),
    () => view({ consent: true, generationConsent: true }),
    async (generation) => {
      requested.push(generation);
      return true;
    },
  );
  assert.deepEqual(requested, []);
  control("consent").checked = true;
  fire("save");
  await tick();
  assert.deepEqual(requested, [false]);
  control("generation-consent").checked = true;
  fire("save");
  await tick();
  assert.deepEqual(requested, [false, true]);
  assert.equal(calls[2].payload.generationConsent, true);
});

test("unchecking catalog consent revokes generation consent in the same Save", async () => {
  const initial = view({
    consent: true,
    generationConsent: true,
    hasApiKey: true,
  });
  const requested = [];
  const { calls, control, fire } = await setup(
    initial,
    (message) =>
      message.action === "remote-settings-save"
        ? view({ consent: false, generationConsent: false, hasApiKey: true })
        : initial,
    async (generation) => {
      requested.push(generation);
      return true;
    },
  );
  control("consent").checked = false;
  fire("save");
  await tick();
  assert.deepEqual(calls[1].payload, {
    provider: "openrouter",
    consent: false,
    generationConsent: false,
    backgroundConsent: false,
    suggestionsConsent: false,
  });
  assert.deepEqual(requested, []);
});

test("denied generation permission never saves generation consent", async () => {
  const { calls, control, fire } = await setup(
    view(),
    undefined,
    async () => false,
  );
  control("consent").checked = true;
  control("generation-consent").checked = true;
  control("key").value = "secret";
  fire("save");
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(control("generation-consent").checked, false);
  assert.equal(control("key").value, "");
});

test("remote setup changes refresh readiness without startup notifications", async () => {
  const changes = [];
  const { fire } = await setup(
    view(),
    undefined,
    async () => true,
    (provider) => changes.push(provider),
  );
  assert.deepEqual(changes, []);
  fire("save");
  await tick();
  assert.deepEqual(changes, ["openrouter"]);
});

test("B2 grants require explicit generation consent and saving never starts inference", async () => {
  const { calls, control, fire } = await setup(view({ consent: true }));
  assert.equal(control("background-consent").checked, false);
  assert.equal(control("suggestions-consent").checked, false);
  control("background-consent").checked = true;
  control("suggestions-consent").checked = true;
  fire("save");
  await tick();
  assert.equal(calls[1].payload.backgroundConsent, false);
  assert.equal(calls[1].payload.suggestionsConsent, false);
  control("consent").checked = true;
  control("generation-consent").checked = true;
  control("background-consent").checked = true;
  control("suggestions-consent").checked = true;
  fire("save");
  await tick();
  assert.equal(calls[2].payload.backgroundConsent, true);
  assert.equal(calls[2].payload.suggestionsConsent, true);
  assert.ok(
    calls.every((call) =>
      ["remote-settings-get", "remote-settings-save"].includes(call.action),
    ),
  );
});
