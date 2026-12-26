// Renders guide.html to testing-guide.pdf (A5), next to this file.
// Run it with `npm run guide`. It uses the Playwright installed globally
// (npm install -g playwright), so it isn't a dependency; PW can point at
// another copy.
const { execSync } = require("node:child_process")
const { join } = require("node:path")
const { chromium } = require(process.env.PW ?? join(execSync("npm root -g").toString().trim(), "playwright"))

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`file://${join(__dirname, "guide.html")}`)
  await page.pdf({ path: join(__dirname, "testing-guide.pdf"), format: "A5", printBackground: true })
  await browser.close()
})()
