import puppeteer from "puppeteer";

async function test() {
  try {
    console.log("Launching Puppeteer...");
    const browser = await puppeteer.launch({
      headless: true,
    });
    console.log("Browser launched successfully!");
    const page = await browser.newPage();
    console.log("Page created!");
    await page.setContent("<h1>Hello World</h1>");
    console.log("Content set!");
    const pdf = await page.pdf();
    console.log("PDF generated! Size:", pdf.length);
    await browser.close();
    console.log("Test finished successfully!");
  } catch (err) {
    console.error("Error with Puppeteer:", err);
  }
}

test();
