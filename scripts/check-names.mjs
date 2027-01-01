// Finds names that are used in src/ but neither declared nor imported in their own file. In the big bundle all files share one
// scope, so a forgotten import only crashes in maxplanner.min.js; a wrong name crashes in both.
// Run via: node scripts/check-names.mjs   (also part of `bun run check`; tests/r63-names-and-deaths.mjs)
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

// Cannot find name, cannot find module, and no such export; each of them also in its "did you mean" form.
const CODES = new Set([2304, 2552, 2503, 2305, 2724, 2614, 2307, 2580, 2584, 18004]);
// What the browser brings along. The browser's whole list is left out on purpose: it has names such as `name`, `status` and
// `find`, and a forgotten import of the same name would not show.
const BROWSER = new Set(["BroadcastChannel", "clearInterval", "clearTimeout", "console", "document", "KeyboardEvent", "localStorage", "MouseEvent", "performance",
  "PointerEvent", "setInterval", "setTimeout", "URLSearchParams", "window"]);

// `extra`: file path -> text, for files that only exist in a test.
export function missingNames(root = process.cwd(), extra = new Map()) {
  const files = readdirSync(resolve(root, "src"), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|ts)$/.test(f.name))
    .map((f) => resolve(f.parentPath ?? f.path, f.name));
  const added = new Map([...extra].map(([file, text]) => [resolve(root, file).replace(/\\/g, "/"), text]));
  const options = {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.es2023.d.ts"],
    types: [], allowJs: true, checkJs: true, strict: false, noEmit: true, skipLibCheck: true
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  const textOf = (file) => added.get(file.replace(/\\/g, "/"));
  host.fileExists = (file) => textOf(file) !== undefined || fileExists(file);
  host.readFile = (file) => textOf(file) ?? readFile(file);
  host.getSourceFile = (file, version, ...rest) => (textOf(file) !== undefined ? ts.createSourceFile(file, textOf(file), version, true) : getSourceFile(file, version, ...rest));
  const program = ts.createProgram([...files, ...added.keys()], options, host);
  return program.getSourceFiles().filter((f) => !f.isDeclarationFile).flatMap((f) => program.getSemanticDiagnostics(f))
    .filter((d) => CODES.has(d.code))
    .filter((d) => !BROWSER.has(d.file.text.slice(d.start, d.start + d.length)))
    .map((d) => `${d.file.fileName.replace(/\\/g, "/").replace(/^.*?\/(?=src\/)/, "")}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const missing = missingNames();
  console.log(missing.length ? missing.join("\n") : "every name in src/ is declared or imported");
  process.exit(missing.length ? 1 : 0);
}
