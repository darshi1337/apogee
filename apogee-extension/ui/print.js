import { t } from "../lib/util/i18n.js";
import { showPrintPage } from "./printHandoff.js";

await showPrintPage({ api: chrome, window, t });
