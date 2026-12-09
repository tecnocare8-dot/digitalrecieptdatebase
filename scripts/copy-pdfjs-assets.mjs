// PDF読み込み部品（pdfjs-dist）の付属データを public/pdfjs/ に写す。
//   cmaps          : 文字の形が入っていない日本語PDF（KozMinPro・HeiseiMin など）の文字を日本語に直す対応表
//   standard_fonts : 標準の欧文フォント
// これがないと、こうしたPDFは文字が空白で表示され、読み取りもできない。
// 部品の版と必ずそろうよう、インストールのたびに node_modules から写す（public/pdfjs は git に入れない）。
import fs from 'fs';
import path from 'path';

const src = path.join(process.cwd(), 'node_modules', 'pdfjs-dist');
const dest = path.join(process.cwd(), 'public', 'pdfjs');
if (!fs.existsSync(src)) {
  console.warn('pdfjs-dist が見つからないため、付属データの写しを省きます');
  process.exit(0);
}
for (const dir of ['cmaps', 'standard_fonts']) {
  fs.rmSync(path.join(dest, dir), { recursive: true, force: true });
  fs.cpSync(path.join(src, dir), path.join(dest, dir), { recursive: true });
}
console.log('pdfjs の付属データを public/pdfjs に写しました');
