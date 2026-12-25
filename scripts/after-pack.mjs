// electron-builder hook `afterPack`: runs before the Mac signature is made, so nothing has to be signed again.
import { removeUnused } from './slim-package.mjs';

export default async function afterPack(context) {
  const platform = context.electronPlatformName;
  const removed = removeUnused(
    platform,
    context.appOutDir,
    context.packager.appInfo.productFilename,
  );
  console.log(`  • slimming       platform=${platform} removed=${removed.length}`);
}
