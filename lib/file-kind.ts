/**
 * 中身がPDFかどうかを見分ける。
 * PDFの決まりでは「%PDF-」は先頭1024バイトのどこかにあればよく、
 * 請求書システムによっては前に空行などが入る（先頭ぴったりでなくても受け付ける）。
 */
export function looksLikePdf(data: Buffer): boolean {
    return data.subarray(0, 1024).includes('%PDF-', 0, 'latin1');
}
