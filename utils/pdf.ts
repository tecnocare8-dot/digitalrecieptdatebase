// PDFの領収書（ネット通販・電子請求書など）を扱う。
// 文字の読み取り・お店の判別・画面の見本には1ページ目を画像にしたものを使い、
// ドライブには受け取ったPDFそのものを保存する（電子取引のデータは受け取った形のまま残すため）。

export const PDF_MIME = 'application/pdf';

export function isPdf(file: File): boolean {
    return file.type === PDF_MIME || /\.pdf$/i.test(file.name);
}

/** PDFの1ページ目を、長辺 maxDimension px のPNG画像にする */
export async function renderPdfFirstPage(file: File, maxDimension = 2000): Promise<File> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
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
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png', lastModified: Date.now() });
    } finally {
        await doc.cleanup();
        await doc.loadingTask.destroy();
    }
}
