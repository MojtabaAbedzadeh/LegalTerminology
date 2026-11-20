import { BRANCH_META, SavedAiAnalysisRecord, SavedPetitionRecord, SavedTermRecord } from '../types/legal';
import { CASE_STATUS_META, LegalCaseFolder } from './caseWorkspace';

export function speakEnglishTerm(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    const clean = text.split('/')[0].trim();
    if (!clean) return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFormalRtlDocumentHtml(title: string, bodyHtml: string, forPrint = false): string {
  return `<!doctype html>
<html lang="fa" dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 18mm 18mm 20mm 18mm;
  }
  body {
    font-family: Vazirmatn, Tahoma, 'B Nazanin', Arial, sans-serif;
    direction: rtl;
    line-height: 1.95;
    color: #13294B;
    background: #FFFFFF;
    margin: 0;
    padding: ${forPrint ? '0' : '24px'};
    font-size: 13px;
  }
  .letterhead {
    border-bottom: 2px solid #B48A3E;
    padding-bottom: 10px;
    margin-bottom: 18px;
  }
  .brand {
    font-size: 11px;
    color: #5C6470;
    margin-bottom: 4px;
  }
  h1 {
    font-size: 19px;
    margin: 0 0 6px 0;
    color: #13294B;
  }
  h2 {
    font-size: 14.5px;
    color: #13294B;
    margin: 18px 0 8px 0;
    border-bottom: 1px solid #E5DDD0;
    padding-bottom: 4px;
    page-break-after: avoid;
  }
  .meta {
    font-size: 11.5px;
    color: #5C6470;
  }
  .meta-table {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0 16px 0;
    font-size: 12px;
  }
  .meta-table th, .meta-table td {
    border: 1px solid #D8CFC0;
    padding: 7px 10px;
    text-align: right;
  }
  .meta-table th {
    background: #FAF7F0;
    color: #13294B;
    width: 24%;
    font-weight: 700;
  }
  .box {
    border: 1px solid #D8CFC0;
    padding: 12px 16px;
    margin: 10px 0;
    background: #FAF7F0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .body-paper {
    border: 1px solid #D8CFC0;
    padding: 16px 18px;
    margin: 12px 0;
    background: #FFFFFF;
    text-align: justify;
    white-space: pre-line;
  }
  .ltr {
    direction: ltr;
    text-align: left;
    font-family: Georgia, 'Times New Roman', serif;
  }
  ul, ol {
    padding-right: 20px;
    margin: 6px 0 12px 0;
  }
  li {
    margin-bottom: 4px;
  }
  .footer-note {
    margin-top: 24px;
    padding-top: 8px;
    border-top: 1px solid #E5DDD0;
    font-size: 10.5px;
    color: #5C6470;
    display: flex;
    justify-content: space-between;
  }
</style>
</head>
<body>
${bodyHtml}
<div class="footer-note">
  <span>تنظیم‌شده در سامانه ترمینولوژی حقوق</span>
  <span>این سند پیش‌نویس حقوقی بوده و بررسی نهایی آن پیش از ثبت رسمی توصیه می‌شود.</span>
</div>
</body>
</html>`;
}

function triggerHtmlWordDownload(filename: string, title: string, bodyHtml: string) {
  const html = buildFormalRtlDocumentHtml(title, bodyHtml, false);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers native browser Print / Save-as-PDF (A4) via an isolated hidden iframe
 * without calling window.open (safe inside sandboxed iframes).
 */
export function printFormalLegalPdf(title: string, bodyHtml: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return false;
    }

    doc.open();
    doc.write(buildFormalRtlDocumentHtml(title, bodyHtml, true));
    doc.close();

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    };

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        cleanup();
      }
    }, 220);

    return true;
  } catch {
    return false;
  }
}

function buildPetitionBodyHtml(options: {
  title: string;
  documentType: string;
  courtOrContext: string;
  evidenceList?: string[];
  bodyText: string;
  secondaryText?: string;
  proceduralWarnings?: string[];
}): string {
  const evidenceHtml =
    options.evidenceList && options.evidenceList.length > 0
      ? `<h2>دلایل و منضمات</h2><ul>${options.evidenceList
          .map((e) => `<li>${escapeHtml(e)}</li>`)
          .join('')}</ul>`
      : '';

  const secondaryHtml = options.secondaryText
    ? `<div class="box ltr"><strong>بهای خواسته / متن انگلیسی:</strong><br/>${escapeHtml(
        options.secondaryText
      ).replace(/\n/g, '<br/>')}</div>`
    : '';

  const warningsHtml =
    options.proceduralWarnings && options.proceduralWarnings.length > 0
      ? `<h2>نکات شکلی و هشدارهای دادرسی</h2><ul>${options.proceduralWarnings
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join('')}</ul>`
      : '';

  return `
    <div class="letterhead">
      <div class="brand">${escapeHtml(options.documentType)} · ${escapeHtml(options.courtOrContext)}</div>
      <h1>${escapeHtml(options.title)}</h1>
    </div>
    ${evidenceHtml}
    <h2>شرح دادخواست / متن حقوقی</h2>
    <div class="body-paper">${escapeHtml(options.bodyText)}</div>
    ${secondaryHtml}
    ${warningsHtml}
  `;
}

export function downloadPetitionWordDoc(options: {
  title: string;
  documentType: string;
  courtOrContext: string;
  evidenceList?: string[];
  bodyText: string;
  secondaryText?: string;
  proceduralWarnings?: string[];
}) {
  const html = buildPetitionBodyHtml(options);
  triggerHtmlWordDownload(`legal-draft-${Date.now()}.doc`, options.title, html);
}

export function printPetitionPdf(options: {
  title: string;
  documentType: string;
  courtOrContext: string;
  evidenceList?: string[];
  bodyText: string;
  secondaryText?: string;
  proceduralWarnings?: string[];
}): boolean {
  const html = buildPetitionBodyHtml(options);
  return printFormalLegalPdf(options.title, html);
}

function buildStudyBookletBodyHtml(
  savedTerms: SavedTermRecord[],
  savedAnalyses: SavedAiAnalysisRecord[],
  savedPetitions: SavedPetitionRecord[]
): string {
  const termsHtml = savedTerms
    .map(
      (t, idx) => `
      <div class="box">
        <h2>${idx + 1}. ${escapeHtml(t.titleFa)}</h2>
        <div class="meta">${escapeHtml(t.titleEn)} · ${escapeHtml(t.legalBasis)} · وضعیت: ${
          t.mastery === 'mastered' ? 'مسلط‌شده' : 'در حال مرور'
        }</div>
        <p>${escapeHtml(t.definitionFa)}</p>
        ${t.note ? `<p><strong>یادداشت شخصی:</strong> ${escapeHtml(t.note)}</p>` : ''}
      </div>`
    )
    .join('');

  const analysesHtml = savedAnalyses
    .map(
      (a, idx) => `
      <div class="box">
        <h2>تحلیل ${idx + 1}: ${escapeHtml(a.query)}</h2>
        <div class="meta">${escapeHtml(a.branchLabel)} · ${escapeHtml(a.titleEn)}</div>
        <p>${escapeHtml(a.summary)}</p>
        ${
          a.examples.length > 0
            ? `<ul>${a.examples.map((ex) => `<li>${escapeHtml(ex)}</li>`).join('')}</ul>`
            : ''
        }
      </div>`
    )
    .join('');

  const petitionsHtml = savedPetitions
    .map(
      (p, idx) => `
      <div class="box">
        <h2>سند ${idx + 1}: ${escapeHtml(p.subjectTitle)}</h2>
        <div class="meta">${escapeHtml(p.documentType)} · ${escapeHtml(p.courtOrContext)}</div>
        <p>${escapeHtml(p.bodyText).replace(/\n/g, '<br/>')}</p>
      </div>`
    )
    .join('');

  return `
    <div class="letterhead">
      <div class="brand">جزوه شخصی مطالعه و پژوهش حقوقی</div>
      <h1>ترمینولوژی حقوق — مجموعه نشانک‌ها، تحلیل‌ها و اوراق</h1>
      <div class="meta">تعداد واژگان: ${savedTerms.length} · تحلیل‌های هوشمند: ${savedAnalyses.length} · اوراق و قراردادها: ${savedPetitions.length}</div>
    </div>
    ${termsHtml || '<p>واژه‌ای نشان‌گذاری نشده است.</p>'}
    ${analysesHtml}
    ${petitionsHtml}
  `;
}

export function downloadStudyBookletWordDoc(
  savedTerms: SavedTermRecord[],
  savedAnalyses: SavedAiAnalysisRecord[],
  savedPetitions: SavedPetitionRecord[]
) {
  const body = buildStudyBookletBodyHtml(savedTerms, savedAnalyses, savedPetitions);
  triggerHtmlWordDownload(`legal-study-booklet-${Date.now()}.doc`, 'جزوه شخصی حقوقی', body);
}

export function printStudyBookletPdf(
  savedTerms: SavedTermRecord[],
  savedAnalyses: SavedAiAnalysisRecord[],
  savedPetitions: SavedPetitionRecord[]
): boolean {
  const body = buildStudyBookletBodyHtml(savedTerms, savedAnalyses, savedPetitions);
  return printFormalLegalPdf('جزوه شخصی حقوقی', body);
}

function buildCaseDossierBodyHtml(folder: LegalCaseFolder): string {
  const tasksHtml =
    folder.tasks.length > 0
      ? `<h2>چک‌لیست اقدامات و مواعد پرونده</h2><ul>${folder.tasks
          .map(
            (t) =>
              `<li>[${t.done ? 'انجام شد' : 'در دست اقدام'}] ${escapeHtml(t.title)}${
                t.dueDateFa ? ` — موعد: ${escapeHtml(t.dueDateFa)}` : ''
              }</li>`
          )
          .join('')}</ul>`
      : '';

  const docsHtml =
    folder.documents.length > 0
      ? `<h2>اوراق، لوایح و یادداشت‌های پیوست (${folder.documents.length} سند)</h2>${folder.documents
          .map(
            (d, i) => `
          <div class="box">
            <strong>${i + 1}. ${escapeHtml(d.title)}</strong>
            ${d.subtitle ? `<div class="meta">${escapeHtml(d.subtitle)}</div>` : ''}
            <div style="margin-top:8px;white-space:pre-line;">${escapeHtml(d.bodyText)}</div>
            ${
              d.secondaryText
                ? `<div class="ltr" style="margin-top:8px;border-top:1px solid #E5DDD0;padding-top:6px;">${escapeHtml(
                    d.secondaryText
                  )}</div>`
                : ''
            }
          </div>`
          )
          .join('')}`
      : '<p>سند پیوستی در این پوشه ثبت نشده است.</p>';

  return `
    <div class="letterhead">
      <div class="brand">برگه خلاصه و پرونده کامل حقوقی · ${escapeHtml(BRANCH_META[folder.branch]?.labelFa || 'حقوق')}</div>
      <h1>${escapeHtml(folder.title)}</h1>
    </div>

    <table class="meta-table">
      <tr>
        <th>شماره بایگانی / کلاسه</th>
        <td>${escapeHtml(folder.caseNumber)}</td>
        <th>وضعیت پرونده</th>
        <td>${escapeHtml(CASE_STATUS_META[folder.status].labelFa)}</td>
      </tr>
      <tr>
        <th>موکل / خواهان</th>
        <td>${escapeHtml(folder.clientName)}</td>
        <th>طرف مقابل / خوانده</th>
        <td>${escapeHtml(folder.opposingParty)}</td>
      </tr>
      <tr>
        <th>مرجع و شعبه رسیدگی</th>
        <td>${escapeHtml(folder.courtBranch)}</td>
        <th>موعد / جلسه بعدی</th>
        <td>${escapeHtml(folder.nextHearingDateFa || 'ثبت نشده')}</td>
      </tr>
    </table>

    ${
      folder.summaryNote
        ? `<h2>خلاصه وضعیت و استراتژی دفاع</h2><div class="body-paper">${escapeHtml(folder.summaryNote)}</div>`
        : ''
    }
    ${tasksHtml}
    ${docsHtml}
  `;
}

export function downloadCaseDossierWordDoc(folder: LegalCaseFolder) {
  const body = buildCaseDossierBodyHtml(folder);
  triggerHtmlWordDownload(`case-${folder.caseNumber.replace(/[^\w\u0600-\u06FF-]/g, '-')}.doc`, folder.title, body);
}

export function printCaseDossierPdf(folder: LegalCaseFolder): boolean {
  const body = buildCaseDossierBodyHtml(folder);
  return printFormalLegalPdf(`پرونده ${folder.caseNumber} - ${folder.title}`, body);
}
