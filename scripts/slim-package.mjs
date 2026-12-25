// What the installers leave out, and how the Mac disk image is packed (DEC-189). The app's own files are 2.5 MB of a
// 120 MB download; the rest is Electron, and these are the parts of it that this app never uses.
import fs from 'node:fs';
import path from 'node:path';

// The software Vulkan driver (SwiftShader) is a fallback of Chromium's GPU process for a machine with no usable GPU;
// the scene draws with WebGL on the machine's own GPU (Metal on the Mac, Direct3D 11 on Windows). dxcompiler and dxil
// are only for WebGPU (the scene does not use it); vulkan-1 only for the Vulkan backend. Paths are relative to the
// Electron framework on the Mac and to the folder of the exe on Windows. Nothing else: the licence page of Chromium
// and d3dcompiler_47.dll stay (a licence notice is not ours to drop; Windows 10 has its own d3dcompiler, but the one
// next to the exe is the one ANGLE tries first).
const FRAMEWORK = 'Electron Framework.framework/Versions/A';
export const UNUSED = {
  darwin: [
    `Contents/Frameworks/${FRAMEWORK}/Libraries/libvk_swiftshader.dylib`,
    `Contents/Frameworks/${FRAMEWORK}/Libraries/vk_swiftshader_icd.json`,
  ],
  win32: [
    'dxcompiler.dll',
    'dxil.dll',
    'vk_swiftshader.dll',
    'vk_swiftshader_icd.json',
    'vulkan-1.dll',
  ],
};

/** The files to delete from a packed app: absolute paths, for the given platform ('darwin' or 'win32'). */
export function unusedFiles(platform, appOutDir, productFilename) {
  const names = UNUSED[platform] ?? [];
  const root = platform === 'darwin' ? path.join(appOutDir, `${productFilename}.app`) : appOutDir;
  return names.map((name) => path.join(root, name));
}

/** Deletes them; a file that is not there is skipped (another Electron version). Returns what was deleted. */
export function removeUnused(platform, appOutDir, productFilename) {
  const removed = [];
  for (const file of unusedFiles(platform, appOutDir, productFilename)) {
    if (!fs.existsSync(file)) continue;
    fs.rmSync(file);
    removed.push(file);
  }
  return removed;
}

/**
 * The update feed (latest-mac.yml) names each file with its SHA-512 and its size; after the disk image is packed again
 * the feed must name the new ones. Only the entry of `fileName` changes; the rest of the text stays as it was.
 */
export function patchFeed(text, fileName, sha512, size) {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.trim() === `- url: ${fileName}`);
  if (at < 0) return text;
  for (let i = at + 1; i < lines.length && !lines[i].trim().startsWith('- url:'); i++) {
    if (/^\s+sha512:/.test(lines[i])) lines[i] = lines[i].replace(/sha512:.*/, `sha512: ${sha512}`);
    else if (/^\s+size:/.test(lines[i])) lines[i] = lines[i].replace(/size:.*/, `size: ${size}`);
    else if (!/^\s/.test(lines[i])) break;
  }
  return lines.join('\n');
}
