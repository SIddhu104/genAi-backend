import PDFDocument from "pdfkit";

const PAGE_MARGIN = 48;
const PAGE_MARGINS = {
  top: PAGE_MARGIN,
  bottom: PAGE_MARGIN,
  left: PAGE_MARGIN,
  right: PAGE_MARGIN,
};
const COLORS = {
  ink: "#172033",
  muted: "#475569",
  line: "#cbd5e1",
  blue: "#1d4ed8",
  navy: "#1e3a8a",
  white: "#ffffff",
};
const textValue = value => String(value ?? "").trim();

export const createResumePdf = (resume, layout = "modern") => new Promise((resolve, reject) => {
  const selectedLayout = ["classic", "sidebar"].includes(layout) ? layout : "modern";
  const font = selectedLayout === "classic" ? "Times-Roman" : "Helvetica";
  const boldFont = selectedLayout === "classic" ? "Times-Bold" : "Helvetica-Bold";
  const sectionColor = selectedLayout === "classic" ? COLORS.ink : COLORS.blue;
  const fullName = textValue(resume.fullName) || "Your Name";
  const contact = [resume.email, resume.phone, resume.location, resume.linkedin]
    .map(textValue)
    .filter(Boolean)
    .join(" | ");
  const doc = new PDFDocument({
    size: "A4",
    margins: PAGE_MARGINS,
    info: { Title: `Resume - ${fullName}`, Author: fullName },
  });
  const chunks = [];
  doc.on("data", chunk => chunks.push(chunk));
  doc.once("error", reject);
  doc.once("end", () => resolve(Buffer.concat(chunks)));

  const contentWidth = doc.page.width - PAGE_MARGINS.left - PAGE_MARGINS.right;
  const bottomLimit = doc.page.height - PAGE_MARGINS.bottom;

  const addPage = () => {
    doc.addPage({ size: "A4", margins: PAGE_MARGINS });
    doc.save();
    doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.muted)
      .text(fullName, PAGE_MARGIN, 24, { width: contentWidth });
    doc.moveTo(PAGE_MARGIN, 40).lineTo(PAGE_MARGIN + contentWidth, 40)
      .strokeColor(COLORS.line).lineWidth(0.6).stroke();
    doc.restore();
    doc.y = 52;
  };

  const ensureSpace = height => {
    if (doc.y + height > bottomLimit) addPage();
  };

  const paragraph = (value, options = {}) => {
    const text = textValue(value);
    if (!text) return;
    const {
      fontName = font,
      fontSize = 9,
      color = COLORS.ink,
      indent = 0,
      gap = 5,
    } = options;
    const width = contentWidth - indent;
    doc.font(fontName).fontSize(fontSize);
    const height = doc.heightOfString(text, { width, lineGap: 2 });
    ensureSpace(height + gap);
    doc.fillColor(color).text(text, PAGE_MARGIN + indent, doc.y, { width, lineGap: 2 });
    doc.y += gap;
  };

  const sectionHeading = title => {
    ensureSpace(32);
    doc.y += 5;
    doc.font(boldFont).fontSize(10).fillColor(sectionColor)
      .text(title.toUpperCase(), PAGE_MARGIN, doc.y, { width: contentWidth });
    const ruleY = doc.y + 3;
    doc.moveTo(PAGE_MARGIN, ruleY).lineTo(PAGE_MARGIN + contentWidth, ruleY)
      .strokeColor(COLORS.line).lineWidth(0.6).stroke();
    doc.y = ruleY + 8;
  };

  try {
    if (selectedLayout === "sidebar") {
      doc.rect(0, 0, doc.page.width, 120).fill(COLORS.navy);
      doc.y = 29;
      paragraph(fullName, { fontName: "Helvetica-Bold", fontSize: 24, color: COLORS.white, gap: 5 });
      paragraph(contact, { fontSize: 8, color: "#e2e8f0", gap: 0 });
      doc.y = Math.max(doc.y, 137);
    } else {
      doc.y = PAGE_MARGIN;
      paragraph(fullName, {
        fontName: boldFont,
        fontSize: selectedLayout === "classic" ? 23 : 25,
        color: selectedLayout === "classic" ? COLORS.ink : COLORS.blue,
        gap: 4,
      });
      paragraph(contact, { fontSize: 8.5, color: COLORS.muted, gap: 0 });
      const ruleY = doc.y + 6;
      doc.moveTo(PAGE_MARGIN, ruleY).lineTo(PAGE_MARGIN + contentWidth, ruleY)
        .strokeColor(selectedLayout === "classic" ? COLORS.ink : COLORS.blue)
        .lineWidth(1.5).stroke();
      doc.y = ruleY + 10;
    }

    if (resume.summary) {
      sectionHeading("Professional Summary");
      paragraph(resume.summary);
    }

    if (resume.skills.length) {
      sectionHeading("Skills");
      paragraph(resume.skills.join("  |  "));
    }

    if (resume.experience.length) {
      sectionHeading("Experience");
      for (const item of resume.experience) {
        paragraph([item.title, item.period].filter(Boolean).join("  |  "), {
          fontName: boldFont,
          fontSize: 9.5,
          gap: 2,
        });
        paragraph([item.company, item.location].filter(Boolean).join("  |  "), {
          fontSize: 8.5,
          color: COLORS.muted,
          gap: 2,
        });
        for (const highlight of item.highlights) {
          paragraph(`- ${highlight}`, { indent: 12, fontSize: 8.5, gap: 2 });
        }
        doc.y += 4;
      }
    }

    if (resume.education.length) {
      sectionHeading("Education");
      for (const item of resume.education) {
        paragraph([item.degree, item.period].filter(Boolean).join("  |  "), {
          fontName: boldFont,
          fontSize: 9.5,
          gap: 2,
        });
        paragraph([item.institution, item.location].filter(Boolean).join("  |  "), {
          fontSize: 8.5,
          color: COLORS.muted,
          gap: 2,
        });
        paragraph(item.details, { fontSize: 8.5, gap: 5 });
      }
    }

    if (resume.projects.length) {
      sectionHeading("Projects");
      for (const item of resume.projects) {
        paragraph(item.name, { fontName: boldFont, fontSize: 9.5, gap: 2 });
        paragraph(item.technologies.join(", "), { fontSize: 8.5, color: COLORS.muted, gap: 2 });
        paragraph(item.description, { fontSize: 8.5, gap: 6 });
      }
    }

    if (!resume.summary && !resume.skills.length && !resume.experience.length && !resume.education.length && !resume.projects.length) {
      paragraph("No resume details were generated. Add your information in the editor and download again.", { color: COLORS.muted });
    }
    doc.end();
  } catch (error) {
    reject(error);
  }
});
