# M-Maker

作曲ソフトを使ったことがない人でも、パソコンのブラウザで曲のスケッチを作れるアプリです。
コードを並べ、ドラムを選び、鼻歌を録音するとメロディになります。MP3・WAV・MIDI で書き出せます。

- 使い方:[公開ページ](https://spiw-music999.github.io/M-Maker/)を Chrome か Edge で開くだけです。インストールは要りません
- [動画つきトリセツ](https://spiw-music999.github.io/M-Maker/manual.html)
- 作った曲や録音は、使っている人のパソコンの中だけに残ります。どこにも送りません
- AI と曲を作るときは、アプリの「AI と作る」から説明書をコピーして、AI のチャットに貼ります(同じものが [M-Maker_AI用説明書-1.md](M-Maker_AI用説明書-1.md) にあります)

## 更新

- v0.9.4(2026-12-30)… 左上のタイトルの先頭に、Spiw music のロゴを付けた
- v0.9.3(2026-12-29)… 持ち込み MIDI の楽器とハイハットの音が、こもって小さくなっていたのを直した
- v0.9.2(2026-12-27)… 保存するファイル名の先頭に日付、AI 用の説明書に番号(-1)を付けた
- v0.9.1(2026-12-27)… 「戻す」「やり直す」を曲の流れへ移動、音量も戻せるように。AI 用の説明書を、渡すだけで始まり、先に提案してから作る形に変更
- v0.9.0(2026-12-27)… バージョン表示、欄の開け閉め、MIDI(フォーマット 1)での保存、スマホでの小節の範囲選択

## ファイル

- `index.html` … アプリ本体(これ 1 つで動きます)
- `manual.html` … 動画つきトリセツ
- `M-Maker_AI用説明書-1.md` … AI に読ませる、曲データの書き方
- `src/` … 元のファイル。`python src/build.py` で `index.html` を作り直せます

## 使っているもの

| もの | 使い道 | 作った人 | 条件 |
|---|---|---|---|
| TimGM6mb サウンドフォント | ドラムと楽器の音(`src/TimGM6mb.sf2.gz`、そこから書き出した `src/drums/*.wav`) | Tim Brechbill、David Bolton | GPL-2.0(`LICENSES/GPL-2.0.txt`) |
| lamejs(@breezystack/lamejs 1.2.7) | MP3 の作成(`src/lamejs.iife.js`、変更なし) | lamejs の作者のみなさん | LGPL-3.0(`LICENSES/LGPL-3.0.txt`、`LICENSES/lamejs-LICENSE.txt`) |

lamejs は LAME(https://lame.sourceforge.net)をもとにした MP3 エンコーダーです。

どちらも無保証です。元のファイルはこのリポジトリに入っています。
