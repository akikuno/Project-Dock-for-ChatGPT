# Project Dock for ChatGPT

Organize projects directly in the ChatGPT sidebar on desktop Chrome. Create nested folders, move projects by dragging, star favorites, reorder each group and pin chats within their own project. Search loaded projects with Alt + Shift + K.

Independent extension. Not affiliated with or endorsed by OpenAI. A ChatGPT account with access to Projects is needed for sidebar features. No separate account or developer server is required.

[Privacy policy](PRIVACY.md) · [日本語ガイド](GUIDE-ja.md) · [Support](https://github.com/akikuno/Project-Dock-for-ChatGPT/issues)

## Start here

1. Reload ChatGPT after installation and expand Projects. Only items loaded by ChatGPT can be recognized.
2. Choose New folder and drag a project onto the highlighted folder. Starred projects stay first. Click the round project pin for a chat.
3. The toolbar popup opens the guide, language settings and backup controls. English, Japanese, Simplified Chinese, Traditional Chinese (Taiwan) and Korean are available.
4. Sync is optional. Use the same extension ID and Chrome account on all computers. Start sync once and connect other installations to that existing sync.

## Important before switching editions

The store and unpacked editions can use different IDs. Export and test an encrypted settings backup before switching, keep the original profile and disable the previous extension before enabling the other. Restore into the new edition on one computer first. File backups do not include all history or device preferences. Existing sync cannot be assumed to cross extension IDs. Keep your passphrase separately and use startup lock on shared computers.

## Build from source

Use Node.js 24 and npm. Run `npm ci` and `npm run build` in the repository root. Load the generated `extension` directory as an unpacked extension in Chrome developer mode. Run `python3 package_store.py` to bundle the built files without the unpacked development key. The generated ZIP is not a published listing.

Run `node test-sync.cjs` and the Python tests described in [the testing notes](GUIDE-ja.md). Browser fixtures use sample data and mocked APIs. They do not establish compatibility with every live ChatGPT rollout or real multi-device sync.

## Support

Report your browser and extension versions, interface language, steps and expected behavior. Use fictional examples and redact private data. Never upload backups, chat URLs or passphrases. ChatGPT interface changes can affect sidebar detection.

Emoji data from unicode-emoji-json is used under the [MIT license](extension/EMOJI-LICENSE.txt). No additional license is granted for the project code here.
