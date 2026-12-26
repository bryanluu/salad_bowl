// Renders guide.html to testing-guide.pdf (A5), next to this file.
// Uses the Playwright installed globally, so it isn't a dependency:
//   PW=$(npm root -g)/playwright node docs/testing-guide/render.cjs
const { join } = require("node:path")
const { chromium } = require(process.env.PW ?? "playwright")

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`file://${join(__dirname, "guide.html")}`)
  await page.pdf({ path: join(__dirname, "testing-guide.pdf"), format: "A5", printBackground: true })
  await browser.close()
})()
