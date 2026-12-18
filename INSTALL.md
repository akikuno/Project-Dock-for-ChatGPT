# Project Dock for ChatGPT

[English](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [繁體中文（台灣）](README.zh-TW.md) · [한국어](README.ko.md)

## English

If you already installed Project Dock, skip this page. These steps are for the source version only. The GitHub source ZIP needs a build before Chrome can load it.

1. Install Node.js 24 with npm. Download and unpack the [source ZIP](https://github.com/akikuno/Project-Dock-for-ChatGPT/archive/refs/heads/main.zip) into a permanent folder.
2. Open a terminal in the folder containing `package.json`. Run `npm ci`, then `npm run build`.
3. Open `chrome://extensions/`, enable Developer mode and choose **Load unpacked**. Select the generated `extension` folder. Keep that folder in place.
4. Reload [ChatGPT](https://chatgpt.com/) and expand Projects.

## 日本語

すでにインストール済みの方は、この作業は不要です。GitHubのZIPはソースコードです。展開しただけではChromeに読み込めません。

1. Node.js 24とnpmをインストールし、[ソースコード](https://github.com/akikuno/Project-Dock-for-ChatGPT/archive/refs/heads/main.zip)をダウンロードして、移動や削除をしない場所に展開します。
2. `package.json`のあるフォルダーでターミナルを開き、`npm ci`、`npm run build`の順に実行します。
3. Chromeで`chrome://extensions/`を開き、デベロッパーモードをオンにします。「パッケージ化されていない拡張機能を読み込む」を押し、ビルド済みの`extension`フォルダーを選びます。
4. [ChatGPT](https://chatgpt.com/)を再読み込みして「プロジェクト」を展開します。

## 简体中文

已安装的用户无需重复操作。安装Node.js 24和npm，下载并解压[源码](https://github.com/akikuno/Project-Dock-for-ChatGPT/archive/refs/heads/main.zip)。在包含`package.json`的目录中依次运行`npm ci`和`npm run build`。打开`chrome://extensions/`，开启开发者模式，选择“加载已解压的扩展程序”，选中生成的`extension`文件夹。保留该文件夹并刷新ChatGPT。

## 繁體中文

已安裝的使用者無須重複操作。安裝Node.js 24與npm，下載並解壓縮[原始碼](https://github.com/akikuno/Project-Dock-for-ChatGPT/archive/refs/heads/main.zip)。在包含`package.json`的目錄中依序執行`npm ci`和`npm run build`。開啟`chrome://extensions/`，啟用開發人員模式，載入解壓縮的擴充功能，選取產生的`extension`資料夾。保留該資料夾並重新載入ChatGPT。

## 한국어

이미 설치했다면 이 단계를 건너뛰세요. Node.js 24와 npm을 설치한 뒤 [소스 코드](https://github.com/akikuno/Project-Dock-for-ChatGPT/archive/refs/heads/main.zip)를 다운로드하고 압축을 푸세요. `package.json`이 있는 폴더에서 `npm ci`와 `npm run build`를 차례로 실행하세요. `chrome://extensions/`에서 개발자 모드를 켜고 압축해제된 확장 프로그램을 로드하여 생성된 `extension` 폴더를 선택하세요. 폴더를 유지하고 ChatGPT를 새로고침하세요.
