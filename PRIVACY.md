# Project Dock for ChatGPT — Privacy Policy

Updated December 19, 2026 (v1.4.3; releases before v1.4.2 retain the prior export feature) · Maintained by [akikuno](https://github.com/akikuno) · [日本語](#日本語)

Project Dock is an independent Chrome extension for organizing projects and shortcuts in the ChatGPT sidebar. It is not affiliated with OpenAI. No Project Dock account is required.

## Data and purpose

- On https://chatgpt.com/ the extension reads the rendered sidebar and relevant project navigation, including project and chat titles, identifiers, links, the current route, layout and interactions. This lets it recognize projects, group and order them, find them, and show project-specific pins. Titles can include personal information or fragments of conversations. It does not intentionally read chat message bodies, prompts, attachments, login credentials or unrelated browsing history.
- Local settings can include project identifiers or names, folders (including folder priority), custom project emoji and colors, aliases, visibility, stars, order, pinned chat titles and URLs, links you add, preferences and timestamps for recent project use. The extension uses these to restore your organization, show recent use and undo changes. It keeps up to 30 automatic snapshots, plus certain pre-import and sync recovery copies. Displayed custom icons, colors, labels and links become part of the page and can be visible to the host page and other software that can read it.
- Local settings and snapshots are encrypted with AES-256-GCM. Automatic unlock stores a non-exportable key in the same Chrome profile. Anyone with access to that profile may use the extension. Optional startup lock uses your local passphrase and keeps the active key in session memory. The language code, status markers, change notifications and encryption metadata are not secret. The extension processes passphrases locally for key derivation and does not intentionally persist the passphrases. Use strong, unique passphrases. Previously saved plaintext copies are not securely erased by encryption.

## When data leaves the device

- By default the extension operates locally. It has no developer backend, advertising, analytics or tracking SDK. The developer does not receive your settings, sell data, use it for advertising or credit decisions, or use it for AI training.
- If you enable encrypted sync, Chrome's sync service can transfer encrypted folder records (including priority), assignments, project identifiers (sometimes based on names), historical or explicitly recovered title-to-project-ID associations, order, stars, custom project emoji and colors, modification information and deletion markers to your other Chrome profiles using the same Google account. Optional pin sync includes encrypted SHA-256 fingerprints of chat identifiers. These identifiers may be linkable. Pin titles, raw pinned chat URLs, saved external links, aliases, visit times and automatic history are not included in that sync payload. Format, size, salt, nonce and chunk metadata can be visible. The sync key remains separately stored in the participating profile. Google operates Chrome sync under its [privacy policy](https://policies.google.com/privacy).
- From v1.4.2, importing and exporting settings JSON are no longer supported. Previously exported files remain on disk until deleted and are not bound to a Google account; an encrypted backup can be decrypted by anyone who obtains its passphrase. Older plaintext backups are not encrypted. Do not share backups. Optional diagnostics record counts, timing, drag outcomes and layout measurements for troubleshooting. The downloaded diagnostic JSON is unencrypted and excludes titles, URLs and conversation text. Diagnostic files are not automatically sent to the developer.
- Following a link opens the destination you select. ChatGPT and linked sites handle their own requests under their respective policies. Information you submit to GitHub support is handled by GitHub and may be public.

## Retention, choices and contact

From v1.4.3, recording recent project use is disabled by default, including after an update. If enabled, only stable project identifiers and timestamps are newly recorded. These records are local and encrypted, not synced. You can stop recording or remove the existing visit records from the extension popup. Older records are retained until you explicitly clear them. Clearing is logical deletion, not guaranteed forensic erasure.

Edit folders, pins, stars and links in the sidebar. Some earlier values may remain in snapshots. Local data normally remains until overwritten or the extension is removed from that profile. Uninstalling may permanently erase local settings. Stopping sync removes the sync key on that computer but does not erase previously synchronized data. To remove synced copies, stop sync on all participating computers and use Chrome or Google account data controls. Check the scope before resetting Chrome sync, as other Chrome data can be affected. Delete downloaded files separately. Legacy unencrypted sync records have a separate cleanup control. Settings are not bound to a ChatGPT account. Use separate Chrome profiles for different ChatGPT accounts. Unverified project rows do not receive saved private metadata; legacy name associations require explicit recovery. Stored pins not present in the native list are only displayed when the verified project pin panel is opened.

The use and transfer of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Changes will be posted here with an updated effective date.

[Contact the maintainer](https://github.com/akikuno/Project-Dock-for-ChatGPT/issues/new) for questions or deletion guidance. Issues are public. Never post private project details, backups, credentials or passphrases.

## 日本語

2026年12月19日更新（v1.4.3。v1.4.2より前の版には設定の書き出し機能があります）。Project DockはChatGPTのサイドバーを整理する独立した拡張機能です。OpenAIの公式製品ではありません。

- プロジェクト整理、検索、ピン留めのため、chatgpt.comのサイドバーと関連する画面上の名前、識別子、URL、表示位置、操作、現在のページを処理します。タイトルに個人情報や会話の一部が含まれる場合があります。会話本文、添付ファイル、ログイン情報、他サイトの閲覧履歴の取得を目的としません。表示した名前、アイコン、色、リンクはページから見える場合があります。
- フォルダー（優先表示を含む）、所属、名前や別名、プロジェクトの絵文字・色、スター、順序、非表示設定、固定したチャットの名前とURL、登録したリンク、利用日時、表示設定、最大30件の履歴と復元・同期用の控えをPC内で暗号化します。自動解除時は鍵も同じChromeプロフィールに保存します。任意の起動時ロックでは解除鍵をセッション中に保持します。言語、状態通知、暗号化の付随情報は平文です。パスフレーズは端末内で鍵の生成に使用し、拡張側で永続保存しません。過去の平文コピーの完全消去は保証できません。
- 初期状態では端末内で動作します。開発者のサーバーへの送信、広告、追跡、販売、信用評価、AIの学習利用はありません。任意のChrome同期では、フォルダー（優先表示を含む）、所属、名前を含む場合のある識別子、過去に保存された、または明示的な復元で確認したタイトルとプロジェクトIDの対応、スター、順序、プロジェクトの絵文字・色、更新・削除情報を暗号化してGoogleの同期サービスを通じて共有します。ピン同期を有効にした場合は、照合用ハッシュも含みます。同期鍵は各プロフィールに保存されます。固定チャットのタイトルや生のURL、外部リンク、別名、利用日時、自動保存履歴は同期対象外です。
- v1.4.2以降では設定のJSON書き出し・読み込み機能を廃止しました。以前に保存したファイルは削除するまで端末に残ります。旧版のバックアップはGoogleアカウントに紐付かず、暗号化版であってもパスフレーズを知る第三者は復号できます。平文版も含め共有しないでください。件数・日時・寸法などを含む平文の診断JSONは手動で保存することができ、変更内容やタイトル・URL・会話本文は含まず、自動送信しません。リンク先は各サイトの方針が適用されます。
- v1.4.3以降、更新時も含め利用履歴の記録は初期状態で無効です。有効にするとプロジェクトの固定IDと利用日時だけを新たに記録し、PC内だけに暗号化して保存します。同期はしません。拡張アイコンから記録の停止や既存の利用履歴の削除ができます。旧記録を自動削除せず、明示的に削除するまで保持します。削除は論理削除であり、物理的な完全消去は保証しません。
- 設定は変更または拡張の削除まで残り、履歴にも旧設定が残る場合があります。同期停止はそのPCの同期鍵を削除します。同期済みデータを消すには各PCで同期を止め、他のデータへの影響を確認してChromeまたはGoogleの管理機能を利用してください。旧版の平文同期データの削除には専用操作があります。ダウンロード済みファイルは別途削除してください。
- お問い合わせは上記GitHubの公開窓口へ。個人情報、プロジェクト名、バックアップやパスフレーズを投稿しないでください。

設定はChatGPTアカウント単位ではなくChromeプロフィール単位です。別アカウントには別のプロフィールを使用してください。IDを確認できない行には保存済みの個別情報を表示せず、旧版の名前ベースの設定は本人による明示的な引き継ぎを必要とします。標準一覧にない固定チャットは確認済みプロジェクトの固定パネルを開いたときだけ表示します。
