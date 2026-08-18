const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') {
    return
  }

  const appName = context.packager.appInfo.productFilename
  const appPath = path.join(context.appOutDir, `${appName}.app`)
  if (!fs.existsSync(appPath)) {
    return
  }

  execFileSync('codesign', ['--sign', '-', '--force', '--timestamp=none', '--deep', appPath], {
    stdio: 'inherit',
  })
}
