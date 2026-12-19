/* Ad-hoc signs the packaged macOS app when no Apple Developer certificate is
 * configured, so Apple Silicon Macs can launch the unsigned download after the
 * user approves it in System Settings / Gatekeeper. Uncover ships separate
 * arm64 and x64 DMGs, so each app bundle is signed individually here.
 * Never runs when a real signing identity is supplied via CSC_LINK or CSC_NAME.
 */
const { execFileSync } = require('node:child_process')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin') return
  if (context.electronPlatformName !== 'darwin') return
  if (process.env.CSC_LINK || process.env.CSC_NAME) return
  const appName = `${context.packager.appInfo.productFilename}.app`
  const appPath = path.join(context.appOutDir, appName)
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' })
}
