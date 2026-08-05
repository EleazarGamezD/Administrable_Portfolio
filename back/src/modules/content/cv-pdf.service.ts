import { getDatabase } from '../../config/db.js';
import { ContentCollectionEnum } from '../../core/enums/content-collection.enum.js';
import { DatabaseCollectionEnum } from '../../core/enums/database-collection.enum.js';
import { ProfileKeyEnum } from '../../core/enums/profile-key.enum.js';
import type { ContentDocument, ExperiencePeriod, ProfileDocument } from '../../core/interfaces/domain.js';

type Lang = 'es' | 'en';

interface CvPdfResult {
  buffer: Buffer;
  fileName: string;
}

interface CvExperienceEntry {
  company: string;
  title: string;
  period: string;
  descriptionLines: string[];
  skills: string[];
}

interface CvEducationEntry {
  institution: string;
  degree: string;
  period: string;
  descriptionLines: string[];
  href: string;
}

interface CvCertificationEntry {
  name: string;
  issuer: string;
  issuedAt: string;
  credentialId: string;
  href: string;
}

interface PdfLine {
  text: string;
  size: number;
  font: 'regular' | 'bold';
  gapAfter?: number;
}

function getText(obj: { es?: string; en?: string } | undefined, lang: Lang): string {
  if (!obj) return '';
  return (lang === 'es' ? obj.es : obj.en) || obj.es || obj.en || '';
}

function normalizeText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

function metaStr(metadata: Record<string, unknown> | undefined | null, key: string): string {
  const value = metadata?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function metaStringArray(metadata: Record<string, unknown> | undefined | null, key: string): string[] {
  const value = metadata?.[key];
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function splitMultilineText(value: string): string[] {
  return value
    .split(/\n+/u)
    .map((line) => normalizeText(line.replace(/^[-*]\s*/u, '')))
    .filter(Boolean);
}

function formatPeriod(period: ExperiencePeriod | undefined | null, lang: Lang): string {
  if (!period?.start) return '';
  const currentLabel = lang === 'es' ? 'Actual' : 'Present';
  if (period.current || !period.end) {
    return `${period.start} - ${currentLabel}`;
  }
  return `${period.start} - ${period.end}`;
}

function makeDownloadFileName(fullName: string, lang: Lang): string {
  const normalizedName = normalizeText(fullName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/[^a-zA-Z0-9\s_-]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

  const [firstName = 'portfolio', ...rest] = normalizedName.split(' ');
  const lastName = rest.at(-1) || 'owner';

  return `${firstName}_${lastName}_${lang}_cv.pdf`;
}

function renderListItems(items: string[]): string {
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
}

function renderContactItem(value: string, href?: string): string {
  if (!value) return '';
  const safeValue = escapeHtml(value);
  if (!href) return `<li>${safeValue}</li>`;
  return `<li><a href="${escapeHtml(href)}">${safeValue}</a></li>`;
}

function replaceTemplateTokens(template: string, tokens: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/gu, (_match, key: string) => tokens[key] ?? '');
}

function renderSection(title: string, body: string): string {
  if (!body.trim()) return '';
  return `<section><h2>${escapeHtml(title)}</h2>${body}</section>`;
}

function renderSkillGroups(groupedSkills: Map<string, string[]>, allSkillNames: string[], lang: Lang): string {
  const groupLabels: Record<string, { es: string; en: string }> = {
    languages: { es: 'Lenguajes', en: 'Languages' },
    language: { es: 'Lenguajes', en: 'Languages' },
    backend: { es: 'Backend', en: 'Backend' },
    frontend: { es: 'Frontend', en: 'Frontend' },
    database: { es: 'Base de datos', en: 'Database' },
    databases: { es: 'Base de datos', en: 'Database' },
    devops: { es: 'DevOps', en: 'DevOps' },
    tools: { es: 'Herramientas y extras', en: 'Tools and extras' },
    extras: { es: 'Herramientas y extras', en: 'Tools and extras' },
  };

  const categorizedEntries = [...groupedSkills.entries()].filter(([groupName]) => Boolean(groupName));
  if (categorizedEntries.length === 0) {
    return `<p>${escapeHtml(allSkillNames.join(', '))}</p>`;
  }

  const html = categorizedEntries
    .map(([groupName, skills]) => {
      const normalizedGroupKey = groupName.trim().toLowerCase();
      const translatedLabel = groupLabels[normalizedGroupKey];
      const displayLabel = translatedLabel ? translatedLabel[lang] : groupName;
      return `<p class="skill-group"><strong>${escapeHtml(displayLabel)}:</strong> ${escapeHtml(skills.join(', '))}</p>`;
    })
    .join('');

  const uncategorizedItems = groupedSkills.get('') || [];
  if (uncategorizedItems.length === 0) {
    return html;
  }

  return `${html}<p class="skill-group"><strong>${lang === 'es' ? 'Otros' : 'Other'}:</strong> ${escapeHtml(uncategorizedItems.join(', '))}</p>`;
}

function renderExperience(entries: CvExperienceEntry[], lang: Lang): string {
  return entries
    .map((entry) => {
      const roleTitle = entry.title && entry.title !== entry.company ? entry.title : '';
      const header = [
        `<h3>${escapeHtml(entry.company)}</h3>`,
        '<div class="role-meta">',
        roleTitle ? `<span class="position">${escapeHtml(roleTitle)}</span>` : '<span></span>',
        entry.period ? `<span class="period">${escapeHtml(entry.period)}</span>` : '',
        '</div>',
      ].join('');
      const bullets = entry.descriptionLines.length > 0 ? `<ul>${renderListItems(entry.descriptionLines)}</ul>` : '';
      const techStack = entry.skills.length > 0
        ? `<p class="tech-stack"><strong>${lang === 'es' ? 'Stack usado' : 'Tech stack'}:</strong> ${escapeHtml(entry.skills.join(', '))}</p>`
        : '';

      return `<article class="role">${header}${bullets}${techStack}</article>`;
    })
    .join('');
}

function renderEducation(entries: CvEducationEntry[], lang: Lang): string {
  return entries
    .map((entry) => {
      const degree = entry.degree && entry.degree !== entry.institution ? entry.degree : '';
      const header = [
        `<h3>${escapeHtml(entry.institution)}</h3>`,
        '<div class="role-meta">',
        degree ? `<span class="position">${escapeHtml(degree)}</span>` : '<span></span>',
        entry.period ? `<span class="period">${escapeHtml(entry.period)}</span>` : '',
        '</div>',
      ].join('');
      const bullets = entry.descriptionLines.length > 0 ? `<ul>${renderListItems(entry.descriptionLines)}</ul>` : '';
      const link = entry.href
        ? `<p class="tech-stack"><strong>${lang === 'es' ? 'Referencia' : 'Reference'}:</strong> <a href="${escapeHtml(entry.href)}">${escapeHtml(entry.href)}</a></p>`
        : '';

      return `<article class="role">${header}${bullets}${link}</article>`;
    })
    .join('');
}

function renderCertifications(entries: CvCertificationEntry[], lang: Lang): string {
  return entries
    .map((entry) => {
      const issuerParts = [entry.issuer, entry.issuedAt].filter(Boolean).join(' | ');
      const credentialParts = [
        entry.credentialId ? `${lang === 'es' ? 'Credencial' : 'Credential'}: ${entry.credentialId}` : '',
        entry.href,
      ].filter(Boolean);

      return [
        '<article class="role">',
        `<h3>${escapeHtml(entry.name)}</h3>`,
        issuerParts ? `<p class="tech-stack">${escapeHtml(issuerParts)}</p>` : '',
        credentialParts.length > 0
          ? `<p class="tech-stack">${credentialParts
            .map((part) => entry.href && part === entry.href
              ? `<a href="${escapeHtml(part)}">${escapeHtml(part)}</a>`
              : escapeHtml(part))
            .join(' | ')}</p>`
          : '',
        '</article>',
      ].join('');
    })
    .join('');
}

function normalizePdfText(value: string): string {
  return normalizeText(value)
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'")
    .replace(/[–—]/gu, '-')
    .replace(/•/gu, '-')
    .replace(/[^\u0009\u000a\u000d\u0020-\u00ff]/gu, '');
}

function escapePdfLiteral(value: string): string {
  const bytes = Buffer.from(normalizePdfText(value), 'latin1');
  let output = '';

  for (const byte of bytes) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      output += `\\${String.fromCharCode(byte)}`;
      continue;
    }

    if (byte < 0x20 || byte > 0x7e) {
      output += `\\${byte.toString(8).padStart(3, '0')}`;
      continue;
    }

    output += String.fromCharCode(byte);
  }

  return output;
}

function wrapText(value: string, maxChars: number): string[] {
  const words = normalizePdfText(value).split(' ').filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const nextLine = currentLine ? `${currentLine} ${word}` : word;
    if (nextLine.length <= maxChars) {
      currentLine = nextLine;
      continue;
    }

    if (currentLine) {
      lines.push(currentLine);
    }
    currentLine = word;
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [''];
}

function addWrappedPdfText(
  lines: PdfLine[],
  text: string,
  options: { size?: number; font?: PdfLine['font']; maxChars?: number; gapAfter?: number } = {},
): void {
  const size = options.size ?? 10;
  const font = options.font ?? 'regular';
  const maxChars = options.maxChars ?? 92;
  const wrappedLines = wrapText(text, maxChars);

  wrappedLines.forEach((line, index) => {
    lines.push({
      text: line,
      size,
      font,
      gapAfter: index === wrappedLines.length - 1 ? options.gapAfter : 0,
    });
  });
}

function addPdfSection(lines: PdfLine[], title: string): void {
  lines.push({ text: title.toUpperCase(), size: 12, font: 'bold', gapAfter: 5 });
}

function buildTextPdf(lines: PdfLine[]): Buffer {
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 54;
  const marginBottom = 54;
  const startY = 790;
  const pages: string[][] = [[]];
  let currentY = startY;

  const currentPage = () => pages[pages.length - 1];
  const newPage = () => {
    pages.push([]);
    currentY = startY;
  };

  for (const line of lines) {
    const lineHeight = Math.max(12, line.size * 1.35);
    if (currentY - lineHeight < marginBottom) {
      newPage();
    }

    const fontName = line.font === 'bold' ? 'F2' : 'F1';
    currentPage().push(`BT /${fontName} ${line.size} Tf ${marginX} ${currentY.toFixed(2)} Td (${escapePdfLiteral(line.text)}) Tj ET`);
    currentY -= lineHeight + (line.gapAfter ?? 0);
  }

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
  ];
  const pageObjectNumbers: number[] = [];
  const contentObjectNumbers: number[] = [];

  for (const page of pages) {
    const pageObjectNumber = objects.length + 1;
    const contentObjectNumber = pageObjectNumber + 1;
    pageObjectNumbers.push(pageObjectNumber);
    contentObjectNumbers.push(contentObjectNumber);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${pages.length * 2 + 3} 0 R /F2 ${pages.length * 2 + 4} 0 R >> >> /Contents ${contentObjectNumber} 0 R >>`);
    const content = page.join('\n');
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((objectNumber) => `${objectNumber} 0 R`).join(' ')}] /Count ${pageObjectNumbers.length} >>`;
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${offsets[index].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}

export async function generateCvPdf(lang: Lang): Promise<CvPdfResult> {
  const database = getDatabase();

  const [profile, experience, education, certifications, techSkills, socialLinks] = await Promise.all([
    database.collection<ProfileDocument>(DatabaseCollectionEnum.PROFILE).findOne({ key: ProfileKeyEnum.MAIN_PROFILE }),
    database
      .collection<ContentDocument>(ContentCollectionEnum.EXPERIENCE)
      .find({ active: true })
      .sort({ order: 1, createdAt: -1 })
      .toArray(),
    database
      .collection<ContentDocument>(ContentCollectionEnum.EDUCATION)
      .find({ active: true })
      .sort({ order: 1, createdAt: -1 })
      .toArray(),
    database
      .collection<ContentDocument>(ContentCollectionEnum.CERTIFICATIONS)
      .find({ active: true })
      .sort({ order: 1, createdAt: -1 })
      .toArray(),
    database
      .collection<ContentDocument>(ContentCollectionEnum.TECH_SKILLS)
      .find({ active: true })
      .sort({ order: 1, createdAt: -1 })
      .toArray(),
    database
      .collection<ContentDocument>(ContentCollectionEnum.SOCIAL_LINKS)
      .find({ active: true })
      .sort({ order: 1, createdAt: 1 })
      .toArray(),
  ]);

  const fullName = normalizeText(getText(profile?.label, lang) || getText(profile?.title, lang) || 'Portfolio Owner');
  const about = normalizeText(profile?.metadata?.about && typeof profile.metadata.about === 'object'
    ? getText(profile.metadata.about as { es?: string; en?: string }, lang)
    : getText(profile?.description, lang));
  const email = normalizeText(profile?.email || '');
  const phone = normalizeText(profile?.phone || '');
  const location = normalizeText(profile?.location || '');
  const headline = normalizeText(getText(profile?.title, lang));

  const socialEntries = socialLinks
    .map((entry) => ({
      label: normalizeText(getText(entry.label, lang) || getText(entry.title, lang)),
      href: normalizeText(entry.href || (typeof entry.value === 'string' ? entry.value : '')),
    }))
    .filter((entry) => entry.label || entry.href);

  const skillMap = new Map(
    techSkills.map((skill) => [
      String(skill._id),
      normalizeText(getText(skill.label, lang) || getText(skill.title, lang)),
    ]),
  );

  const allSkillNames = techSkills
    .map((skill) => normalizeText(getText(skill.label, lang) || getText(skill.title, lang)))
    .filter(Boolean);

  const groupedSkills = new Map<string, string[]>();
  for (const skill of techSkills) {
    const skillName = normalizeText(getText(skill.label, lang) || getText(skill.title, lang));
    if (!skillName) continue;
    const groupName =
      metaStr(skill.metadata, 'category') ||
      metaStr(skill.metadata, 'group') ||
      metaStr(skill.metadata, 'section') ||
      metaStr(skill.metadata, 'type') ||
      '';

    const bucket = groupedSkills.get(groupName) || [];
    bucket.push(skillName);
    groupedSkills.set(groupName, bucket);
  }

  const experienceEntries = experience.map((entry): CvExperienceEntry => {
    const company = normalizeText(getText(entry.label, lang) || getText(entry.title, lang));
    const title = normalizeText(metaStr(entry.metadata, 'position') || getText(entry.title, lang));
    const experienceSkillIds = metaStringArray(entry.metadata, 'skillIds');
    const skills = [...new Set(
      experienceSkillIds
        .map((skillId) => skillMap.get(skillId) || '')
        .filter(Boolean),
    )];

    return {
      company,
      title,
      period: formatPeriod(entry.period, lang),
      descriptionLines: splitMultilineText(getText(entry.description, lang)),
      skills,
    };
  });

  const educationEntries = education.map((entry): CvEducationEntry => ({
    institution: normalizeText(getText(entry.label, lang) || getText(entry.title, lang)),
    degree: normalizeText(metaStr(entry.metadata, 'degree') || getText(entry.title, lang)),
    period: formatPeriod(entry.period, lang),
    descriptionLines: splitMultilineText(getText(entry.description, lang)),
    href: normalizeText(entry.href || ''),
  }));

  const certificationEntries = certifications.map((entry): CvCertificationEntry => {
    const issuer =
      metaStr(entry.metadata, 'issuer') ||
      metaStr(entry.metadata, 'platform') ||
      normalizeText(getText(entry.label, lang));

    return {
      name: normalizeText(getText(entry.title, lang) || getText(entry.label, lang)),
      issuer,
      issuedAt: metaStr(entry.metadata, 'issuedAt') || metaStr(entry.metadata, 'date') || formatPeriod(entry.period, lang),
      credentialId: metaStr(entry.metadata, 'credentialId') || metaStr(entry.metadata, 'credential'),
      href: normalizeText(entry.href || (typeof entry.value === 'string' ? entry.value : '')),
    };
  });

  const lines: PdfLine[] = [];
  const contactLine = [
    location,
    phone,
    email,
    ...socialEntries.map((entry) => entry.href || entry.label),
  ].filter(Boolean).join(' | ');

  lines.push({ text: fullName, size: 22, font: 'bold', gapAfter: 4 });
  if (headline) {
    addWrappedPdfText(lines, headline, { size: 11, font: 'bold', maxChars: 88, gapAfter: 4 });
  }
  if (contactLine) {
    addWrappedPdfText(lines, contactLine, { size: 9, maxChars: 108, gapAfter: 12 });
  }

  if (about) {
    addPdfSection(lines, lang === 'es' ? 'Perfil profesional' : 'Professional Summary');
    addWrappedPdfText(lines, about, { size: 10, maxChars: 94, gapAfter: 12 });
  }

  if (allSkillNames.length > 0) {
    addPdfSection(lines, lang === 'es' ? 'Habilidades técnicas' : 'Technical Skills');
    const categorizedEntries = [...groupedSkills.entries()].filter(([, skills]) => skills.length > 0);
    if (categorizedEntries.length > 0) {
      for (const [groupName, skills] of categorizedEntries) {
        const label = groupName || (lang === 'es' ? 'Otros' : 'Other');
        addWrappedPdfText(lines, `${label}: ${skills.join(', ')}`, { size: 9.5, maxChars: 98, gapAfter: 2 });
      }
      lines.at(-1)!.gapAfter = 12;
    } else {
      addWrappedPdfText(lines, allSkillNames.join(', '), { size: 9.5, maxChars: 98, gapAfter: 12 });
    }
  }

  if (experienceEntries.length > 0) {
    addPdfSection(lines, lang === 'es' ? 'Experiencia profesional' : 'Professional Experience');
    for (const entry of experienceEntries) {
      addWrappedPdfText(lines, entry.company, { size: 11, font: 'bold', maxChars: 90 });
      addWrappedPdfText(lines, [entry.title, entry.period].filter(Boolean).join(' | '), { size: 9.5, maxChars: 100, gapAfter: 3 });
      entry.descriptionLines.forEach((description) => {
        addWrappedPdfText(lines, `- ${description}`, { size: 9.5, maxChars: 98, gapAfter: 1 });
      });
      if (entry.skills.length > 0) {
        addWrappedPdfText(lines, `${lang === 'es' ? 'Stack usado' : 'Tech stack'}: ${entry.skills.join(', ')}`, { size: 9, maxChars: 100, gapAfter: 8 });
      } else {
        lines.at(-1)!.gapAfter = 8;
      }
    }
  }

  if (educationEntries.length > 0) {
    addPdfSection(lines, lang === 'es' ? 'Educación' : 'Education');
    for (const entry of educationEntries) {
      addWrappedPdfText(lines, entry.institution, { size: 11, font: 'bold', maxChars: 90 });
      addWrappedPdfText(lines, [entry.degree, entry.period].filter(Boolean).join(' | '), { size: 9.5, maxChars: 100, gapAfter: 3 });
      entry.descriptionLines.forEach((description) => {
        addWrappedPdfText(lines, `- ${description}`, { size: 9.5, maxChars: 98, gapAfter: 1 });
      });
      if (entry.href) {
        addWrappedPdfText(lines, entry.href, { size: 9, maxChars: 100, gapAfter: 8 });
      } else {
        lines.at(-1)!.gapAfter = 8;
      }
    }
  }

  if (certificationEntries.length > 0) {
    addPdfSection(lines, lang === 'es' ? 'Certificaciones' : 'Certifications');
    for (const entry of certificationEntries) {
      addWrappedPdfText(lines, entry.name, { size: 10.5, font: 'bold', maxChars: 92 });
      addWrappedPdfText(
        lines,
        [entry.issuer, entry.issuedAt, entry.credentialId, entry.href].filter(Boolean).join(' | '),
        { size: 9, maxChars: 102, gapAfter: 7 },
      );
    }
  }

  return {
    buffer: buildTextPdf(lines),
    fileName: makeDownloadFileName(fullName, lang),
  };
}
