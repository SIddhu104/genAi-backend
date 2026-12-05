import puppeteer from "puppeteer";

const escapeHtml = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

const renderList = (items, className = "") => {
  if (!items?.length) return "";
  return `<ul class="${className}">${items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
};

const renderResumeHtml = (resume, layout) => {
  const contact = [resume.email, resume.phone, resume.location, resume.linkedin]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" <span aria-hidden=\"true\">·</span> ");
  const summary = resume.summary
    ? `<section><h2>Professional Summary</h2><p>${escapeHtml(resume.summary)}</p></section>`
    : "";
  const skills = resume.skills.length
    ? `<section><h2>Skills</h2>${renderList(resume.skills, "skills-list")}</section>`
    : "";
  const experience = resume.experience.length
    ? `<section><h2>Experience</h2>${resume.experience.map(item => `
        <article class="entry">
          <div class="entry-heading"><h3>${escapeHtml(item.title)}</h3><span>${escapeHtml(item.period)}</span></div>
          <p class="entry-subheading">${[item.company, item.location].filter(Boolean).map(escapeHtml).join(" · ")}</p>
          ${renderList(item.highlights)}
        </article>`).join("")}</section>`
    : "";
  const education = resume.education.length
    ? `<section><h2>Education</h2>${resume.education.map(item => `
        <article class="entry">
          <div class="entry-heading"><h3>${escapeHtml(item.degree)}</h3><span>${escapeHtml(item.period)}</span></div>
          <p class="entry-subheading">${[item.institution, item.location].filter(Boolean).map(escapeHtml).join(" · ")}</p>
          ${item.details ? `<p>${escapeHtml(item.details)}</p>` : ""}
        </article>`).join("")}</section>`
    : "";
  const projects = resume.projects.length
    ? `<section><h2>Projects</h2>${resume.projects.map(item => `
        <article class="entry">
          <div class="entry-heading"><h3>${escapeHtml(item.name)}</h3><span>${item.technologies.map(escapeHtml).join(", ")}</span></div>
          ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}
        </article>`).join("")}</section>`
    : "";

  return `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          @page { size: A4; margin: 14mm; }
          * { box-sizing: border-box; }
          body { margin: 0; color: #172033; font: 10pt/1.5 Arial, sans-serif; }
          .resume { width: 100%; }
          header { padding-bottom: 12px; border-bottom: 2px solid #2563eb; }
          header h1 { margin: 0 0 5px; font-size: 25pt; line-height: 1.15; }
          header p { margin: 0; color: #475569; font-size: 9pt; overflow-wrap: anywhere; }
          section { margin-top: 15px; break-inside: avoid; }
          section h2 { margin: 0 0 7px; padding-bottom: 3px; border-bottom: 1px solid #bfdbfe; color: #1d4ed8; font-size: 10pt; letter-spacing: .08em; text-transform: uppercase; }
          section p { margin: 3px 0; white-space: pre-line; }
          ul { margin: 5px 0 0; padding-left: 18px; }
          li { margin: 2px 0; }
          .skills-list { display: flex; flex-wrap: wrap; gap: 4px 14px; padding-left: 0; list-style: none; }
          .entry { margin-top: 8px; break-inside: avoid; }
          .entry-heading { display: flex; justify-content: space-between; gap: 12px; }
          .entry-heading h3 { margin: 0; font-size: 10pt; }
          .entry-heading span { color: #475569; font-size: 9pt; text-align: right; }
          .entry-subheading { color: #475569; font-size: 9pt; }
          .layout-classic { font-family: Georgia, "Times New Roman", serif; }
          .layout-classic header { border-color: #334155; text-align: left; }
          .layout-classic section h2 { border-color: #94a3b8; color: #172033; }
          .layout-classic .entry-heading h3 { font-size: 10.5pt; }
          .layout-sidebar header { margin: -14mm -14mm 0; padding: 18mm 14mm 10mm; border: 0; background: #1e3a8a; color: #fff; }
          .layout-sidebar header p { color: #e2e8f0; }
          .layout-sidebar section h2 { border-color: #cbd5e1; color: #1e3a8a; }
          .layout-sidebar .skills-list li { padding: 2px 7px; border-radius: 4px; background: #eff6ff; color: #1e3a8a; }
        </style>
      </head>
      <body>
        <main class="resume layout-${layout}">
          <header><h1>${escapeHtml(resume.fullName || "Your Name")}</h1><p>${contact}</p></header>
          ${summary}${skills}${experience}${education}${projects}
        </main>
      </body>
    </html>`;
};

export const createResumePdf = async (resume, layout) => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(renderResumeHtml(resume, layout), { waitUntil: "networkidle0" });
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
};
