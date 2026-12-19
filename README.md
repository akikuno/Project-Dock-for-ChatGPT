# Project Dock for ChatGPT

English · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [繁體中文（台灣）](README.zh-TW.md) · [한국어](README.ko.md)

[Manual installation](INSTALL.md#english)

Organize [ChatGPT](https://chatgpt.com/) projects into folders, keep favorites at the top and pin a conversation inside its project, all in the sidebar you already use.

![ChatGPT sidebar with folders, a starred project and a pinned chat](docs/screenshots/screenshot-en.png)

## Organize your first project

Reload ChatGPT in desktop Chrome and expand **Projects**. Click **New folder**, enter a name and click **Create**. Drag a project onto the folder and release when the row turns blue.

For example, put **Brand refresh** and **Field notes** in a **Design studio** folder. Star **Brand refresh**, then pin **Launch notes** inside it. The project appears first when you open the folder, and the conversation appears first when you expand the project.

| I want to… | How |
| --- | --- |
| Move a project without dragging | Click the folder icon next to ☆ and choose a destination. |
| Customize a project icon | Click its folder icon, choose an emoji and optionally pick any color, then Save. |
| Keep a project at the top | Click ☆. Click it again to remove the star. |
| Reorder projects | Drag a name up or down within the starred or unstarred group. |
| Pin a conversation in just one project | Expand the project, hover over the conversation and click the round pin. |
| Find a project | Press **Alt + Shift + K** and search by name, alias or folder. |

Star a folder from its edit menu to keep it above unstarred folders at the same level. The number next to a folder counts saved, non-hidden project assignments including subfolders, not a live total from ChatGPT. After an organization change, use the brief **Undo** button; a newer setting from another tab takes priority. Sync status shows when this PC last completed a check in the open popup; verify receipt on other PCs.

Search supports the full folder path and filters for starred and hidden projects. Hidden projects are only restored from the Hidden filter. Recent use is off by default; enable or clear it in the toolbar popup under **Recent use (optional)**. Visits are encrypted on this PC and never synced.

Folders and pins belong to Project Dock. Organizing a project here leaves the original ChatGPT project and its conversations in place.

## Use another computer

Install the same edition on both computers. Sign in to Chrome with the same Google account and turn on extension sync. Open the Project Dock toolbar icon and choose **Sync settings**.

1. On the first computer, enter a new sync passphrase twice and click **Start sync on this PC**.
2. On the other computer, enter the same passphrase twice and click **Connect to existing sync**. If data has not arrived, wait and retry. Start sync only once.

Folders, assignments, stars and order sync together. To include pins, enable **Sync project pins** on each computer.

Pin sync uses the most recently edited pin list, not a union of both computers. Check which list you want to keep before activating pin sync on multiple computers. If devices concurrently delete a folder and move a project into it, the project returns to a surviving parent or the root; previous local settings remain in encrypted history.

## Missing a project or a pin?

If a project has no visible stable ID, open it in ChatGPT first. Its organization controls become available when the extension can verify the ID. Legacy name-based settings are not attached automatically; use **Recover legacy settings** only after checking that it is the same project. Saved pins outside the loaded chat list are available in the project’s pin panel, not injected into the sidebar. Search lists verified projects from the loaded sidebar only. Settings are per Chrome profile, not per ChatGPT account; use separate profiles for different accounts.

If the ID cannot be verified even after opening the project, its native row stays unchanged for safety.

Expand the project in ChatGPT and load more items. Project Dock can only recognize entries ChatGPT has loaded. If the toolbar icon says **LOCK**, unlock it first. Reload any tab that was open during installation.

## Installation and backups

Use desktop Chrome with a ChatGPT account that supports Projects. The [manual installation guide](INSTALL.md) covers the GitHub source edition. Starting with v1.4.2, settings JSON import and export are removed. Use Chrome sync with the same extension ID for other computers; use **Backup & restore** for up to 30 local recovery snapshots. Do not uninstall the old edition before verifying recovery: different extension IDs cannot share Chrome sync.

## Privacy

Settings are encrypted on this computer by default. Auto-unlock stores the key in the same Chrome profile. On shared computers you can turn on startup lock. Optional sync sends encrypted organization data through Chrome. Project Dock sends no project data to the developer.

[Privacy policy](PRIVACY.md) · [Report a problem](https://github.com/akikuno/Project-Dock-for-ChatGPT/issues) · [Emoji credits](extension/EMOJI-LICENSE.txt)

Project Dock is an independent extension and is not affiliated with OpenAI.
