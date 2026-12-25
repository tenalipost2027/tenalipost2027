import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { LmsLiveTest, LmsLiveTestSubmission } from '../../models/lms';

function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}:${ss}`;
}

export const LiveTestExporter = {
  buildExcelBase64(test: LmsLiveTest, ranked: LmsLiveTestSubmission[]): string {
    const rows = ranked.map((r, i) => ({
      Rank: r.rank > 0 ? r.rank : i + 1,
      'Student Name': r.studentName,
      Phone: r.phoneNumber,
      Location: r.location,
      Email: r.email,
      Marks: Number(r.marksObtained.toFixed(2)),
      Total: r.totalQuestions || test.questionCount,
      '%': `${r.percentage.toFixed(1)}%`,
      Submitted: formatShortDateTime(r.submittedAt),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Results');
    return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
  },

  async shareExcel(test: LmsLiveTest, ranked: LmsLiveTestSubmission[]): Promise<void> {
    const base64 = this.buildExcelBase64(test, ranked);
    const safeTitle = test.title.replace(/[^a-zA-Z0-9_-]/g, '_');

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const link = document.createElement('a');
      link.href = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${base64}`;
      link.download = `${safeTitle}_Results.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const fileUri = `${FileSystem.cacheDirectory}${safeTitle}_Results.xlsx`;
    await FileSystem.writeAsStringAsync(fileUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: `${test.title} Ranked Results (.xlsx)`,
      });
    }
  },

  async shareOrPrintPdf(test: LmsLiveTest, ranked: LmsLiveTestSubmission[]): Promise<void> {
    const testDateStr = new Date(test.testDate || test.createdAt).toISOString().slice(0, 10);
    const totalQuestions = test.questionCount || ranked[0]?.totalQuestions || 0;
    const generatedStr = new Date().toLocaleString();

    const rowsHtml = ranked
      .map((r, i) => {
        const rank = r.rank > 0 ? r.rank : i + 1;
        const total = r.totalQuestions || totalQuestions;
        return `
          <tr>
            <td>${rank}</td>
            <td>${escapeHtml(r.studentName)}</td>
            <td>${escapeHtml(r.phoneNumber)}</td>
            <td>${escapeHtml(r.location)}</td>
            <td>${escapeHtml(r.email)}</td>
            <td>${r.marksObtained.toFixed(2)}</td>
            <td>${total}</td>
            <td>${r.percentage.toFixed(1)}%</td>
            <td>${formatShortDateTime(r.submittedAt)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <html>
        <head>
          <meta charset="utf-8" />
          <title>TENALI EXAMS PUBLISHERS - ${escapeHtml(test.title)}</title>
          <style>
            @page { size: landscape; margin: 14mm; }
            body { font-family: Arial, Helvetica, sans-serif; padding: 16px; color: #0F172A; }
            h1 { font-size: 20px; font-weight: 700; color: #9E1B20; margin: 0 0 4px 0; text-transform: uppercase; }
            h2 { font-size: 14px; font-weight: 600; color: #0F172A; margin: 0 0 6px 0; }
            .meta { font-size: 11px; color: #475569; margin: 2px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 12px; }
            th { background-color: #9E1B20; color: #FFFFFF; padding: 7px 6px; text-align: left; font-weight: 600; }
            td { padding: 6px; border-bottom: 1px solid #E2E8F0; }
            tr:nth-child(even) { background-color: #F8FAFC; }
          </style>
        </head>
        <body>
          <h1>TENALI EXAMS PUBLISHERS</h1>
          <h2>Live Test Results: ${escapeHtml(test.title)}</h2>
          <p class="meta">Test Date: ${testDateStr} | Total Questions: ${totalQuestions} | Total Submissions: ${ranked.length}</p>
          <p class="meta">Export Generated: ${escapeHtml(generatedStr)}</p>
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Student Name</th>
                <th>Phone</th>
                <th>Location</th>
                <th>Email</th>
                <th>Marks</th>
                <th>Total</th>
                <th>%</th>
                <th>Submitted</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const printWin = window.open('', '_blank');
      if (printWin) {
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => printWin.print(), 250);
      }
      return;
    }

    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `${test.title} Merit List`,
      });
    }
  },
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
