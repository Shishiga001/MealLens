import { readFileSync as read, readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = 'ios/App'
const app = root + '/App'
const config = JSON.parse(read('capacitor.config.json', 'utf8'))
const native = JSON.parse(read(app + '/capacitor.config.json', 'utf8'))
const project = read(root + '/App.xcodeproj/project.pbxproj', 'utf8')
const info = read(app + '/Info.plist', 'utf8')
const swift = read(root + '/CapApp-SPM/Package.swift', 'utf8')
assert.equal(native.appId, config.appId)
assert.equal(native.ios.contentInset, 'never')
assert.equal(
  native.server.url,
  undefined,
  'The app must load its own offline bundle',
)
assert(project.includes('PRODUCT_BUNDLE_IDENTIFIER = ' + config.appId + ';'))
for (const file of ['public', 'capacitor.config.json'])
  assert(project.includes(file + ' in Resources'), file)
for (const key of [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSPhotoLibraryAddUsageDescription',
]) {
  assert(
    new RegExp('<key>' + key + '</key>\\s*<string>[^<]+</string>').test(info),
    key,
  )
}
for (const suffix of ['', '~ipad']) {
  const values = info
    .split('<key>UISupportedInterfaceOrientations' + suffix + '</key>')[1]
    ?.split('</array>')[0]
  for (const mode of ['Portrait', 'LandscapeLeft', 'LandscapeRight'])
    assert(values?.includes('UIInterfaceOrientation' + mode), mode + suffix)
}
for (const name of [
  'CAPCameraPlugin',
  'FilesystemPlugin',
  'SharePlugin',
  'SecureStorage',
  'AppPlugin',
]) {
  assert(native.packageClassList.includes(name), name)
}
const packages = [
  ...swift.matchAll(/\.package\(name: "[^"]+", path: "([^"]+)"/g),
]
assert(
  packages.length >= 6,
  'Run cap sync ios to resolve the Swift plugin packages',
)
for (const [, path] of packages)
  assert(existsSync(resolve(root, 'CapApp-SPM', path, 'Package.swift')), path)
const files = readdirSync(config.webDir, {
  recursive: true,
  withFileTypes: true,
}).filter((f) => f.isFile())
for (const file of files) {
  const src = resolve(file.parentPath, file.name)
  const dst = resolve(
    app,
    'public',
    src.slice(resolve(config.webDir).length + 1),
  )
  assert(read(src).equals(read(dst)), 'Stale iOS asset ' + file.name)
}
assert(read(app + '/public/index.html', 'utf8').includes('viewport-fit=cover'))
console.log(
  'iOS preflight OK. Verified',
  files.length,
  'files and',
  packages.length,
  'Swift packages. No native compilation or runtime test.',
)
