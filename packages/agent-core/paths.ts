import fs from "node:fs";
import path from "node:path";

// Keys are for comparisons only. Always open the native, case-preserving path.
export function pathKey(value: string, platform = process.platform) {
  const name = (platform === "win32" ? path.win32 : path.posix).normalize(
    value,
  );
  return platform === "win32" || platform === "darwin"
    ? name.toLowerCase()
    : name;
}

export function samePath(a: string, b: string, platform = process.platform) {
  return pathKey(a, platform) === pathKey(b, platform);
}

export function requireAbsolute(value: string) {
  if (
    !path.isAbsolute(value) ||
    value.split(path.sep === "/" ? "/" : /[\\/]/).includes("..") ||
    (process.platform === "win32" && !/^(?:[a-z]:[\\/]|[\\/]{2})/i.test(value))
  )
    throw Error("Expected an absolute path without parent traversal");
}

export function canonicalPath(value: string) {
  requireAbsolute(value);
  return fs.realpathSync.native(value);
}

export function canonicalDirectory(value: string) {
  const dir = canonicalPath(value);
  if (!fs.statSync(dir).isDirectory()) throw Error("Expected a directory");
  return dir;
}

// Resolve directory aliases, but never follow a link in the final file slot.
// Check physical parent identity too, including on case-sensitive APFS volumes.
export function regularFile(value: string) {
  requireAbsolute(value);
  const stat = fs.lstatSync(value);
  if (!stat.isFile()) throw Error("Expected a regular file");
  const file = canonicalPath(value);
  if (!isDirectChild(path.dirname(value), file))
    throw Error("Unexpected file target");
  return { file, stat };
}

export function sameLocation(a: string, b: string) {
  if (a === b) return true;
  if (!samePath(a, b) || !path.isAbsolute(a) || !path.isAbsolute(b))
    return false;
  const left = fs.statSync(a, { bigint: true }),
    right = fs.statSync(b, { bigint: true });
  return left.dev === right.dev && left.ino === right.ino;
}

export function isDirectChild(root: string, candidate: string) {
  const dir = canonicalDirectory(root);
  const file = canonicalPath(candidate);
  return sameLocation(dir, path.dirname(file)) && file !== dir;
}

// Use relative components, including a drive/share check, never string prefixes.
export function relativeChild(
  root: string,
  file: string,
  platform = process.platform,
) {
  const api = platform === "win32" ? path.win32 : path.posix;
  const rel = api.relative(pathKey(root, platform), pathKey(file, platform));
  if (!rel || api.isAbsolute(rel) || rel.split(api.sep)[0] === "..") return;
  return rel;
}

export function isInside(root: string, candidate: string) {
  const dir = canonicalDirectory(root);
  let parent = canonicalPath(candidate);
  const rel = relativeChild(dir, parent);
  if (!rel) return false;
  for (let depth = rel.split(path.sep).length; depth > 0; depth--)
    parent = path.dirname(parent);
  return sameLocation(dir, parent);
}

export function portableBasename(value: string) {
  return path.win32.basename(value);
}

export function matchesDiagnostic(file: string, document: string) {
  const platform =
    /^[a-z]:[\\/]|^\\\\/i.test(file) || /^[a-z]:[\\/]|^\\\\/i.test(document)
      ? "win32"
      : process.platform;
  return samePath(portableBasename(file), portableBasename(document), platform);
}
