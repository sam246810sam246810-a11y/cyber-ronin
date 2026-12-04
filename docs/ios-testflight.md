# 上架 TestFlight（沒有 Mac 版）

App 由 GitHub 的雲端 Mac 打包、簽章並上傳，你只要在網頁上完成下面 5 步。

## 1. 加入 Apple Developer Program
- 到 developer.apple.com/programs 申請（個人，每年 US$99），通過通常要 1–2 天。
- 通過後到 developer.apple.com/account →「Membership details」記下 **Team ID**（10 碼英數）。

## 2. 註冊 App 的 Bundle ID
- developer.apple.com/account →「Certificates, IDs & Profiles」→「Identifiers」→「＋」→「App IDs」→「App」。
- Description：`Flip Dungeon`；Bundle ID 選「Explicit」，填 `com.flipdungeon.game`。
- 如果顯示已被使用，換一個（例如 `com.你的英文名.flipdungeon`）並告訴我，我會改專案。

## 3. 在 App Store Connect 建立 App
- appstoreconnect.apple.com →「我的 App」→「＋」→「新增 App」。
- 平台 iOS；名稱 `翻牌地城`（若被占用可加副標，例如「翻牌地城：深淵」）；主要語言 繁體中文；Bundle ID 選上一步的；SKU 隨便填，例如 `flipdungeon`。

## 4. 建立 API 金鑰（讓雲端 Mac 幫你簽章、上傳）
- App Store Connect →「使用者與存取權限」→「整合」→「App Store Connect API」→「團隊金鑰」→「＋」。
- 名稱 `github`，權限選 **管理（Admin）**（自動建立發佈憑證需要）。
- 下載 `.p8` 檔（只能下載一次，請保存好），並記下 **Key ID** 和頁面上方的 **Issuer ID**。

## 5. 把 4 個值存進 GitHub 密鑰
GitHub 專案頁 → Settings → Secrets and variables → Actions → New repository secret，建立：

| 名稱 | 內容 |
|---|---|
| `APPLE_TEAM_ID` | 第 1 步的 Team ID |
| `ASC_KEY_ID` | 第 4 步的 Key ID |
| `ASC_ISSUER_ID` | 第 4 步的 Issuer ID |
| `ASC_KEY_P8` | 用文字編輯器打開 `.p8`，整份貼上（含 `-----BEGIN PRIVATE KEY-----` 那兩行） |

密鑰只有 GitHub 的打包機器看得到，不會出現在程式碼或紀錄裡。**不要把 .p8 內容貼到聊天或任何檔案裡。**

## 上傳
- 跟 Claude 說「上傳 TestFlight」：會推一個訊息含 `[testflight]` 的 commit，雲端就會打包上傳。
- 或在 GitHub →「Actions」→「iOS」→「Run workflow」（這個按鈕要等分支合併進 main 後才會出現）。
- 約 15 分鐘打包；上傳後 App Store Connect 還要處理 10–30 分鐘，完成會寄信給你。

## 在 iPhone 上安裝
- App Store Connect →你的 App →「TestFlight」→「內部測試」→ 建立群組，把自己（以及最多 100 位已加入團隊的人）加入。內部測試不需審核。
- iPhone 安裝「TestFlight」App，用同一個 Apple ID 登入，就能安裝。
- 想給團隊外的朋友玩：「外部測試」群組，第一次要經過 Beta 審核（約 1 天），需要填測試說明和聯絡信箱。

## 之後要正式上架還差
- Game Center 排行榜、iCloud 存檔、內購（App 版先用手機本機存檔，排行榜顯示「之後接上 Game Center」）。
- 隱私權政策網址、App 截圖（6.9 吋）、年齡分級問卷（有轉蛋要選「模擬賭博」相關項目並公開機率）。
- 確認 Higgsfield 方案允許商業使用（圖片、音樂、語音）。
