import { handleTrapTabKey } from "../lib/util/a11y.js";
import { buildExport, safeExportFilename } from "../lib/util/exportFormat.js";
import { hasSpeakerLabels, hasTimestamps } from "../lib/util/transcript.js";

// The one export dialog. `open` takes `load`, which resolves `{ items, rows }`:
// the summaries to export and the transcript rows, if any are still held.
export function createExportDialog({
  dialog,
  t,
  announce,
  deliver,
  now = () => new Date(),
}) {
  const $ = (id) => dialog.querySelector(`#${id}`);
  const formatSelect = $("exportFormat");
  const contentGroup = $("exportContentGroup");
  const summaryRadio = $("exportContentSummary");
  const transcriptRadio = $("exportContentTranscript");
  const savedGroup = $("exportSaved");
  const selectAll = $("exportSelectAll");
  const list = $("exportSavedList");
  const timestampsBox = $("exportTimestamps");
  const speakersBox = $("exportSpeakers");
  const error = $("exportError");
  const submit = $("exportSubmit");

  let data = { batch: false, items: [], rows: [] };
  let boxes = [];
  let busy = false;
  let opener = null;
  // Retires a slow load or delivery once the dialog is closed or reopened.
  let generation = 0;

  const selectedItems = () =>
    data.batch ? data.items.filter((_, i) => boxes[i].checked) : data.items;
  const transcriptRows = () => (transcriptRadio.checked ? data.rows : null);

  function showError(message = "") {
    error.textContent = message;
    error.hidden = !message;
  }

  function update() {
    const items = selectedItems();
    const rows = transcriptRows();
    const has = (inRows, inText) =>
      rows ? rows.some(inRows) : items.some((item) => inText(item.summary));
    $("exportTimestampsRow").hidden = !has((row) => row.start, hasTimestamps);
    $("exportSpeakersRow").hidden = !has(
      (row) => row.speaker,
      hasSpeakerLabels,
    );
    selectAll.checked = items.length === data.items.length;
    selectAll.indeterminate = items.length > 0 && !selectAll.checked;
    submit.disabled = busy || items.length === 0;
  }

  function listItem(item) {
    const doc = dialog.ownerDocument;
    const label = doc.createElement("label");
    const box = doc.createElement("input");
    box.type = "checkbox";
    box.checked = true;
    const name = doc.createElement("span");
    name.setAttribute("dir", "auto");
    name.textContent = item.label;
    label.append(box, name);
    if (item.date) {
      const date = doc.createElement("small");
      date.textContent = new Date(item.date).toLocaleDateString();
      label.append(date);
    }
    list.append(label);
    return box;
  }

  function close() {
    if (dialog.classList.contains("hidden")) return;
    generation++;
    dialog.classList.add("hidden");
    if (opener && opener.isConnected !== false) opener.focus?.();
    opener = null;
  }

  async function open({ batch = false, load }) {
    const run = ++generation;
    opener = dialog.ownerDocument.activeElement;
    data = { batch, items: [], rows: [] };
    boxes = [];
    busy = true;
    list.textContent = "";
    summaryRadio.checked = true;
    transcriptRadio.checked = false;
    transcriptRadio.disabled = true;
    timestampsBox.checked = true;
    speakersBox.checked = true;
    contentGroup.hidden = batch;
    savedGroup.hidden = !batch;
    $("exportNoTranscript").hidden = true;
    showError();
    update();
    dialog.classList.remove("hidden");
    formatSelect.focus();
    try {
      const { items, rows = [] } = await load();
      if (run !== generation) return;
      data = { batch, items, rows };
      if (batch) boxes = items.map(listItem);
      transcriptRadio.disabled = rows.length === 0;
      $("exportNoTranscript").hidden = batch || rows.length > 0;
      if (items.length === 0) showError(t("exportNothing"));
    } catch (err) {
      console.error("Export load failed:", err);
      if (run !== generation) return;
      showError(t("exportFailed"));
    }
    busy = false;
    update();
  }

  $("exportForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const run = generation;
    const items = selectedItems();
    const rows = transcriptRows();
    // A hidden box must not strip anything from a summary; a transcript
    // without that data drops the column.
    const keep = (rowId, box) => ($(rowId).hidden ? !rows : box.checked);
    const format = formatSelect.value;
    busy = true;
    showError();
    update();
    try {
      const file = buildExport({
        // PDF is the HTML export, printed.
        format: format === "pdf" ? "html" : format,
        items,
        rows,
        date: now().toISOString(),
        timestamps: keep("exportTimestampsRow", timestampsBox),
        speakers: keep("exportSpeakersRow", speakersBox),
        batch: data.batch,
      });
      const name = data.batch
        ? "apogee-summaries"
        : safeExportFilename(items[0].title);
      await deliver({
        ...file,
        format,
        filename: `${name}.${file.extension}`,
      });
      if (run !== generation) return;
      close();
      announce(t("exportDone"));
    } catch (err) {
      console.error("Export failed:", err);
      if (run !== generation) return;
      showError(t("exportFailed"));
      busy = false;
      update();
    }
  });

  selectAll.addEventListener("change", () => {
    for (const box of boxes) box.checked = selectAll.checked;
    update();
  });
  // Ticks and radios change which options apply.
  dialog.addEventListener("change", (event) => {
    if (event.target !== selectAll) update();
  });
  $("exportCancel").addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      // Unprevented, Escape also closes the toolbar popup.
      event.preventDefault();
      close();
    } else handleTrapTabKey(event, dialog, dialog.ownerDocument.activeElement);
  });

  return { open, close };
}
