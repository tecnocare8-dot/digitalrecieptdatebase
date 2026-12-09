// PDFの領収書（ネット通販・電子請求書など）を扱う。
// 文字の読み取り・お店の判別・画面の見本には1ページ目を画像にしたものを使い、
// ドライブには受け取ったPDFそのものを保存する（電子取引のデータは受け取った形のまま残すため）。

export const PDF_MIME = 'application/pdf';

export function isPdf(file: File): boolean {
    return file.type === PDF_MIME || /\.pdf$/i.test(file.name);
}

export interface RenderedPdf {
    /** 1ページ目の画像（見本・お店の判別用） */
    image: File;
    /** PDFに文字として入っている1ページ目の文字。スキャンしただけのPDFなら空 */
    text: string;
}

/** PDFの1ページ目を、長辺 maxDimension px のPNG画像にし、文字も取り出す */
export async function renderPdfFirstPage(file: File, maxDimension = 2000): Promise<RenderedPdf> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

    const doc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        // 文字の形が入っていない日本語PDF（KozMinPro・HeiseiMin など）は、この対応表がないと文字が空白になる。
        // 中身は scripts/copy-pdfjs-assets.mjs がインストール時に public/pdfjs に写す
        cMapUrl: '/pdfjs/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: '/pdfjs/standard_fonts/',
    }).promise;
    try {
        const page = await doc.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const scale = maxDimension / Math.max(base.width, base.height);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context not available');
        // 背景が透明なPDFでも、文字の読み取りがしやすいよう白地にする
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Blob creation failed'))), 'image/png');
        });
        const image = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png', lastModified: Date.now() });

        let text = '';
        try {
            text = linesFromTextContent((await page.getTextContent()).items);
        } catch (e) {
            console.error('PDF text extraction failed', e);
        }
        return { image, text };
    } finally {
        await doc.cleanup();
        await doc.loadingTask.destroy();
    }
}

interface TextPiece { str: string; x: number; y: number; h: number; w: number }

/**
 * PDFの文字のかたまりを、紙の上の位置（高さ）で行にまとめる。
 * 改行の印が入っていないPDF（銀行の計算書など）もあり、印に頼ると全部が1行につながって
 * 日付や金額を取り違えるため、高さがほぼ同じものを1行とし、左から順に並べる。
 */
export function linesFromTextContent(items: readonly unknown[]): string {
    const pieces: TextPiece[] = [];
    for (const item of items) {
        if (!item || typeof item !== 'object' || !('str' in item) || !('transform' in item)) continue;
        const { str, transform, width, height } = item as { str: string; transform: number[]; width: number; height: number };
        if (!str.trim()) continue;
        pieces.push({ str, x: transform[4], y: transform[5], h: Math.abs(height || transform[3]) || 10, w: width || 0 });
    }
    // 上から下へ（PDFは下が0なので y の大きい順）、同じ行の中は左から右へ
    pieces.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: TextPiece[][] = [];
    for (const p of pieces) {
        const line = lines[lines.length - 1];
        if (line && Math.abs(line[0].y - p.y) <= Math.min(line[0].h, p.h) * 0.5) line.push(p);
        else lines.push([p]);
    }
    return lines
        .map((line) => {
            line.sort((a, b) => a.x - b.x);
            let s = '';
            let end = -Infinity;
            for (const p of line) {
                // 離れて置かれた文字の間には空白を入れる（「合計」と金額などが別の欄のとき）
                if (s && p.x - end > p.h * 0.8) s += ' ';
                s += p.str;
                end = p.x + p.w;
            }
            return s.trim();
        })
        .filter(Boolean)
        .join('\n');
}
