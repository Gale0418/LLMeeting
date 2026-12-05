# Smoke Tests

## 2026-12-05 長會議與 @poteto 實驗（LLM-T82）

- 驗證慢分頁就緒、第 0 輪引用分配、人工補回覆與長摘要渲染。候選初驗 Node 682/682，隔離 Chromium 獨立側欄 102 項及原生側欄 52 項，頁面錯誤 0。原生側欄模擬補入 43,405 字元並核對儲存後的全文。
- 固定種子檢查 120 組第 0 輪輸入、128 組窄額度 Unicode 截取及 48 場多輪修補後反序列化。摘要組稿合成輸入 468 萬字元，輸出相同，中位數 164.057 ms 降至 24.208 ms。
- 本輪封裝與 CodeRabbit 細項見 [候選驗收](evidence/054-driver22-poteto-main-20261205.json)。五家登入態長會議保留實測項目。

## 2026-11-25 0.5.3 分頁啟動與會議補救（LLM-T82）

- `node --test --test-reporter=tap tests/*.test.mjs` 與 `npm --prefix tests/browser test`。Node 661 項、Chromium 獨立側欄 101 項與原生側欄 52 項、ZIP 59 檔通過。CodeRabbit 初查 125 檔、複查 10 檔，初查 0 項，複查 2 項經查已由現行程式與測試覆蓋；另修正偵錯匯出的舊回覆洩漏及編輯儲存失敗重試。
- 驗證背景開頁後逐一檢查、慢分頁喚醒、等待中離席、忽略晚到的自動回覆、修補完成後可再開啟編輯。隔離瀏覽器使用模擬回覆，登入態五家長會議待驗。
- 候選 ZIP SHA256 fe00e423ef72e7170e7cf8ac45a2d63aee7c31edea02ca3bc5109d58b7f2c0f0。[本次驗收](evidence/053-driver21-main-20261125.json)。

## 2026-11-23 0.5.3 封裝與上傳前驗證

- Node 641/641，隔離 Chromium 獨立側欄 101 項及原生側欄 51 項通過，ZIP 59 檔逐一驗證。
- 第 1 次審查 130 檔／12 項、第 2 次審查 16 檔／3 項。核對細項見 [候選驗證](evidence/053-release-review.json)。

## 2026-11-22 ChatGPT 提示驗證與 Meta 回覆收集（LLM-T82／Review）

- 實際 ChatGPT 草稿重現 34 行合成提示的畫面文字與原文不一致。依頁面原文節點重建後，換行、縮排和網址與原始提示逐字相符。回歸確認會拒絕漏掉空行、被修改的網址或未知內嵌節點。
- Meta 已產生回覆時，會議記錄的錯誤為收集通訊逾時。測試重現同一次讀取的回執遺失，重試共用進行中的讀取，已完成則回傳原回覆。同一提示只送一次。
- 執行 `node --test --test-reporter=tap tests/*.test.mjs`、`npm --prefix tests/browser test` 和隔離封裝。Node 回歸 595/595，隔離 Chromium 獨立頁 101 項、原生側欄 51 項通過，ZIP 59 檔 CRC 與逐位元比對通過。隔離瀏覽器頁面錯誤 0。ZIP 2838347 bytes，SHA256 `ef3c39ffe89ec7117ce9cbd4431a5e702fa6784f15286ac4c04764f10e251747`。
- CodeRabbit 審查 128 檔，唯一一項經核對為審查副本省略語系檔所致。Git 和候選 ZIP 都含英、日、繁中語系與有效的擴充功能說明。審查處置與驗收見 [Driver .15 紀錄](evidence/052-driver15-review.json)。五家登入帳號的整場送出與回覆核對待驗。

## 2026-11-21 0.5.2 候選驗證（LLM-T82）

- 執行 Node 全套（隔離副本）、異動 JS/MJS 語法檢查、`npm run package`、CRC 與逐檔比對。Node 593/593、異動 JavaScript 語法、ZIP 59 檔 CRC 與原始檔逐位元比對通過。
- CodeRabbit 初查 130 檔、18 個問題，15 項修正，3 項屬歷史計畫或已由現行程式處理。第二次連線驗證逾時。修補複查 14 檔、1 issues，其中 1 項查證修正。
- ZIP SHA256 `72a2195d54d9452715f5b505340a549f582c341b40a645f0f232d6023e673c2e`。五家登入態長會議與送審仍待驗收。


## 2026-11-15 長會議複查與 GitHub main（LLM-T82／Review）

- 執行 `node --test --test-reporter=tap tests/*.test.mjs`，預期全數通過，實測 576/576。回歸涵蓋交錯分頁導覽、暫停會議過期與補回提交競爭、虛擬化對話重複提示、來源摘要手動續跑及第 0 輪超長來源。
- 執行 `npm --prefix tests/browser test`。獨立頁 101 項、原生側欄 51 項皆通過，頁面錯誤 0。測試資料沿用正式逐字稿形狀，渲染至第 18 輪並核對 180 筆提示及回覆事件。報告 `output/browser-acceptance/2026-11-15T13-56-16-323Z/report.json`。
- 隔離執行 `npm run package`，候選 ZIP 59 項 CRC 通過，2,829,034 bytes，SHA256 `74130e324e7064e3945514feea4e35104df497eeb2e9047cd968ee05623b54c9`。封裝內容逐項和工作區對照相符。
- CodeRabbit 3 輪分別審 131／17／5 檔，共核對 23 項，修正 16 項，7 項經核對不適用。首輪涵蓋相關舊程式與歷史文件，排除大型素材、生成檔及本機作業資料。後續只審針對已查證問題的差異。第三輪找到虛擬化時的舊回覆誤收，修正後已跑本機回歸，三次額度已用完。`evidence/051-driver14-main-review.json` 保存摘要。五家登入帳號的長會議送出待驗。

## 2026-11-15 長會議可靠性（LLM-T82／Review）

- `node --test --test-reporter=tap tests/*.test.mjs` 執行 558 項，556 項通過。兩項失敗來自使用者既有 `store/listing.md` 草稿缺少文案測試要求的詞句，已對照 HEAD。Grok 停止訊號消失 2.5 秒後接續生成、前一輪缺席不引用舊稿、存檔失敗不送出、重啟保留插話、75,000 字元第 0 輪來源均通過。
- `npm --prefix tests/browser test` 的獨立頁共 101 項，原生側欄共 51 項，頁面錯誤 0。隔離 Chromium 設定檔用正式背景服務重開後，18 輪逐字稿 803,099 bytes 與 180 筆提示／回覆事件逐筆相等。下載 JSON 與清除後再重開均通過。隔離測試程序已關閉。雙層報告 `output/browser-acceptance/2026-11-15T10-34-30-814Z/report.json`。
- 語法核對 51 檔、`git diff --check` 與隔離封裝通過。ZIP 59 項 CRC 通過，2,820,956 bytes，SHA256 `42e309466ea49b03d502eb041e3cd072d07a07fcdfba7e896b38593abfdf89c4`。Antigravity 與 Luna 提供唯讀審查，已補資料庫讀取失敗的安全備援與重置寫入失敗的處理。登入態五家送出仍待驗收。

## 2026-10-17 真人操作確認（使用者回報）

- 使用者直接確認先前人工測試沒有問題，並指出先前截圖為真實執行中故障紀錄；結合先前完整場次與手補續跑回報，T51／T53以使用者實測結案。沒有重新執行自動測試或CodeRabbit，沒有宣稱逐案矩陣／讀屏／效能／商店已驗證，亦不推論最新三修已另行重載實測。見evidence/051-user-manual-acceptance.json。

## 2026-10-16 歷史驗收盤點與隔離缺口（LLM-T81／Done）

- 指令`npm test`：修補前541/541、修補後544/544；新增helper後執行既有雙層browser指令：獨立320/480共100組、真正原生360px共51組，前端例外及外部網路請求0。設定背景／動畫跨頁同步、停啟及reload保存、auto依Chrome UI語言、三語九個新手範例只填草稿，會議維持idle且拒絕的背景操作清單為空；不使用真實AI或日常Chrome。
- `node --check`核對run、fixture-worker及experienceChecks。修補後重封裝57個entry，與目前正式程式完整檔案名單／逐檔內容及CRC核對通過，2798451 bytes、SHA256 AC94866F73CFDD5677537133079ACF0F4EB45AAE0F38B5A161AD1D53C652C70A；測試入口／私人資料排除。完整真人剩餘門檻見acceptance-audit.md；本輪未做讀屏器、網站登入E2E或效能benchmark。
- CodeRabbit有效範圍110檔，含舊核心程式，排除純文案大表、lock、素材、私人資料及任務回執；本輪review一次，滾動小時第3次。完整審查110檔、5 issues；3項先失敗重現後修復，2項經查證不適用（快照缺目錄／預設語言誤認）。未再第三方複查，沒有宣稱0 issues。修補為gaps自建output、來源摘要只用使用者補充、長回覆背景固定上限與content同為12分鐘；模擬時鐘驗證10分鐘可完成、12分鐘截止、同runId且無submit路徑。3項新增回歸修前0/3、修後3/3。

## 2026-10-16 七色實際呼吸端點（LLM-T80／Done）

- 指令：`node tests/browser/run.mjs --playwright-module <已驗證bundled Playwright> --browser-cache output/playwright-browsers`；預期正常與故障紅底的七色描邊／邊框／狀態一致，亮暗text-shadow及徽章box-shadow確實不同、opacity及填色不變。觀察獨立320/480共76組、真正原生360px共39組通過，紅底維持rgb(100,31,41)，減少動效停止動畫；正常與故障截圖目視通過，前端例外及外部網路請求0。
- 聚焦`node --test tests/backgroundControls.test.mjs tests/liveLocaleRendering.test.mjs`15/15；`node --check tests/browser/run.mjs`及diff檢查通過。CodeRabbit含近期相關歷史變更5檔0 issues，本任務1次／滾動小時2次。未修改正式程式、未重跑全套、沒有新候選封裝或重載需求。隔離profile／測試worker不等於現用Chrome或五家真實登入整場驗收。

## 2026-10-16 雨色描邊／徽章／狀態（LLM-T79／Done）

- 聚焦15/15、隔離獨立72組／原生37組pass，pageErrors／blockedNetwork為0。七色computed fill保留電流色，stroke／badge border／status皆雨色；brand／badge雙動畫及status呼吸、reduce通過，正常／紅底截圖已目視。紅底狀態深色底七色對比計算6.26–14.55:1，未宣稱全頁a11y稽核。
- Meta前置假頁首輪回傳fallback，補前景／精確連結visible條件後通過；不改正式讀名規則。CodeRabbit三檔0 issues，本任務一次；語法／diff／ZIP CRC與排除測試入口通過。未重跑全套，不宣稱舊541結果為本次執行。候選2798290 bytes及SHA256見evidence/051-rain-outline-status.json；現用Chrome需重載。

## 2026-10-16 品牌配色可見性（LLM-T78／Done）

- `npm test`541/541；隔離獨立320/480共72組、原生360px共37組pass，pageErrors／blockedNetwork空。新增七組computed文字與邊框色核對，確保三標籤不是僅外圍shadow換色。native-brand-palette.png目視星期五金橙文字／邊框清楚可見，保持4.8s呼吸與reduce／off規則，不改進度及狀態色。
- CodeRabbit兩檔0 issues，本任務一次；語法／diff與ZIP CRC通過。候選2797588 bytes、SHA256與完整邊界見evidence/051-brand-color-visibility.json。隔離實測不代表現用Chrome已更新，需再重載套用。

## 2026-10-16 排序實測／品牌微光／星期日彩虹（LLM-T77／Done）

- `npm test`：541/541，背景11/11含星期日每波七色、隱藏／停動畫、午夜Monday回復及清理。品牌4.8秒text-shadow呼吸沿用電流色，不降低文字opacity；reduce／motion off停止、hidden暫停。
- 最終隔離Chrome獨立320/480共70組、原生360px共36組pass；真正close原生Page再sidePanel.open保存順序；新Chrome APIs probe以正式函式原文搭配本地fixture網址驗證五家開頁位置／query重用，Meta正式hookTabTitle＋executeScript讀取route.fulfill假頁正確名稱。七色假Sunday與實際computed animation／reduce通過，pageErrors與blockedNetwork皆0。完整report及限制見evidence/051-rainbow-acceptance.json。
- 丟棄三次setup／驗收失敗：worker dynamic import限制、capture亂數注入、extension首個導覽早於攔截致外站資源載入與JS錯誤；後者雖UI pass但整體fail未算通過。已改初始本地頁、Meta由受控頁goto攔截，隔離profile無登入及AI送出。現用Chrome工具不列出原生側欄，沒有宣稱真人側欄實測完成。
- CodeRabbit六檔0 issues，本任務一次；ZIP2797322 bytes，CRC、微光／Sunday程式與測試入口排除PASS。README、DESIGN及任務中心已更新；需重新載入才套用新增光效。

## 2026-10-16 AI啟用順序與Meta標題（LLM-T76／Done）

- `npm test` 540/540；預設A–Z、v1名單遷移／v2順序與空選擇、匿名提示引用／首輪／互評／續聊／總結工作／離席及預檢開分頁次序通過。Meta唯讀probe涵蓋當前精確網址、錯站／錯對話／衝突／導航及逾時備援。
- 隔離Chrome獨立320/480共68組、原生360px共34組pass；確認實際DOM卡片／hooks／人設／裁判選單同步重排、輸入與焦點保留、重載保持順序，首輪／互評及三語回歸正常，pageErrors／blockedNetwork空。首次nth測試定位因重排移動而點錯，改用provider ID後通過；非真實五家送出E2E。
- Meta現場只讀驗證active側欄連結與當前URL一致的名稱來源，未保存聊天正文或私人網址；修正後選單現場仍待重載，不宣稱已驗。CodeRabbit15檔0 issues，本任務一次；ZIP2796106 bytes及CRC／新模組／測試入口排除通過，SHA256與完整範圍見evidence/051-provider-order.json。

## 2026-10-16 送出前等待優化（LLM-T75／Done）

- `npm test`：534/534；聚焦36/36，新增9項涵蓋快速控制項立即／50ms檢查、慢載入退避、期限與取消、新分頁檢查、實際存檔佇列與延遲閘門。必要的第1／2次存檔未完成時不得送出；取消後也不能補送。
- Driver .13：提交前使用既有active／complete檢查及200ms前景繪製窗口；過渡diagnostic合併到submitting保存，送出前寫入3→2。初始DOM第一秒50ms、之後250ms；新分頁前兩秒100ms、之後500ms，不改寫入與送出確認。假時鐘不等於真實五家網站性能benchmark。
- CodeRabbit六檔0 issues，本任務一次；語法／diff通過。ZIP2791324 bytes、CRC／測試入口排除／worker與content皆.13通過；SHA256與範圍見evidence/051-submission-latency.json。此變更無UI修改，不重跑測試worker側欄測試作為driver證據；仍待真實網站體感觀察。

## 2026-10-16 手補場次誤判（LLM-T74／Done）

- `node --test tests/meetingRecovery.test.mjs`：16/16；新增實際存檔裁短／背景恢復雙向測試，修正前互評與兩種總結皆重現會議已變更，修正後通過；缺失ID、異場同題、已變故障、錯輪與錯AI仍拒絕且不修改狀態。
- `npm test`：525/525；語法與diff檢查通過。隔離Playwright獨立320/480共66組、原生360px共33組pass；題目改變後草稿保留、補入成功，三語及原故障揭露正常，pageErrors及blockedNetwork皆空。測試worker不等於真實五家後端驗收。
- CodeRabbit四檔0 issues；本任務兩次命令，第一次基準未判定未啟動，指定main後完成。候選ZIP2790534 bytes，CRC、測試入口排除與修正內容檢查通過；SHA256及範圍見evidence/051-repair-identity.json。
- 現場截圖缺少完整runtime，只確認拒絕位置及可重現根因，不宣稱唯一原因。重載前先備份未提交草稿；保持原會議，不重置或自動重送。

## 2026-10-16 複製原提示與剪貼簿備援（LLM-T73／Done）

- 全套521/521、聚焦61通過；原文JSON／保存降級／恢復／24h清除、階段與provider配對、超額不截斷、穩定容量排序、debug匯出排除、HTML escape及首行換行、剪貼簿成功與拒絕皆覆蓋。
- 隔離Chrome獨立320/480共64組／原生360px共32組pass，pageErrors空；reload原提示仍在、實際clipboard讀回僅Windows CRLF差異、拒絕後全選，三語切換保留原文與展開。正式manifest不加權限；沒有向真實AI送出新提問。
- CodeRabbit11檔0 issues，本任務1次，含前一任務本滾動小時共3次；文案目錄、資產與私人資料排除。8筆三語由Antigravity原請求llmeeting-original-prompt-copy-20261016交付完成並核對，未發生額外工具授權。
- 候選ZIP2790344 bytes、CRC／新模組／測試入口排除PASS；SHA256 4A97F7A914922144E6B722AA1A8847FF085025DDD5EED791ADC903DDD560F4F2。證據evidence/051-original-prompt-recovery.json。舊場次無原提示不可還原；不承諾儲存完全失敗仍能保留。

## 2026-10-16 故障暫停定位與紅底（LLM-T72／Done）

- CodeRabbit首查1 minor跨視窗只啟用tab未聚焦window，核對後加上一次window更新及取消檢查；7檔複查0 issues，本輪2次。Gemini根因尚未確認不包含在此Done範圍。

- 全套513/513；聚焦11/11涵蓋一次啟用、關閉／離席／已修復／異站跳過、等待查詢時取消、跨視窗一次帶到前景、啟用後取消不得補做視窗聚焦，以及正式pause先publish再focus的整合順序。
- 隔離Chrome獨立320/480共62組與原生360px共31組pass，檢查三語紅底及補入解除，pageErrors空；正式頁面不寫入或送出任何提示。實際tab/window啟用僅用模擬API／整合測試，未宣稱真實帳號故障定位端到端。
- 唯讀Gemini原頁確認lm-input-redesign／rich-query-formatting、現有preferredInputSelector匹配、六筆user-query及六筆model-response；debug四次未確認送出均由手動補入、最後完成。無法倒推原送出時序或認定頁面改版就是根因，未放寬判定或重送。原聊天與下載JSON未提交。
- 證據：evidence/051-fault-focus.json；候選ZIP CRC及新模組存在／測試入口排除通過。

## 2026-10-16 本場健康摘要與故障時間軸（LLM-T71／Review）

後續結案：原Antigravity請求已在工具搜尋失敗後交付完整文案與完成標記，沒有另開重複請求。核對後採用17筆，修正來源摘要英文同名造成的反向翻譯衝突；全507／聚焦16通過，更新後獨立62組／原生31組與三語鍵盤複驗pass，ZIP CRC通過，T71依Review→Done結案。下列授權等待為當時歷史紀錄。

- 驗證：npm test 507/507；三語來回切換、歷史故障／補入／離席、技術資訊預設收合、頁面不水平溢出、原生summary鍵盤Enter展開，獨立320/480合計62組及原生360×859共31組皆pass；pageErrors為空。
- 沿用本機紀錄，不新增AI全文收集，不把人工補入推論為後續流程成功；ZIP CRC及測試入口排除通過。測試替身後端，不宣稱五家真實登入E2E。
- CodeRabbit三次：首查1 minor截圖位置已修；第二次未涵蓋新增檔，第三次以追蹤baseline確認8檔包含新模組／測試，0 issues。本小時3次用滿，不再送遠端審查。大型文案表與資產排除；文案目錄完整／一致性與動態三語由本地測試覆蓋。
- 23筆新三語文案為Codex草稿；Antigravity llmeeting-health-copy-20261016 在原cascade等待filesystem/locate_files工具授權，因此保留Review，不宣稱合作交付完成。證據：evidence/051-session-health.json。

## 2026-10-04 商店套件上傳（LLM-T36／LLM-T47）

- 動作：以 stat、shasum 與 unzip 檢查既有候選 ZIP，再透過 macOS Chrome accessibility 的「上傳新套件」選取 dist/llmeeting-0.5.0.zip，完成後重新開啟套件頁。
- 預期：後台草稿為 0.5.0，公開版維持 0.4.7。
- 觀察：ZIP 2317446 bytes、manifest version 0.5.0、SHA256 cca5514ed6864dbe6182b51d970bf6c6909a44509796bf14314bef41b1c0a70b；上傳進度出現後返回商店資訊，套件草稿表顯示 0.5.0、已發布表顯示 0.4.7。
- 結果：上傳通過；人工 UI 回執 evidence/webstore-upload-20261004.json。未送審／發布，不代表完整五家／全員匿名 E2E 通過；本次未修改程式或重跑程式測試、CodeRabbit。

## 2026-10-02 免費體驗第一批（LLM-T49/T50）

- 執行：`npm test`、末次修改後 `node --test tests/experienceRules.test.mjs tests/diagnostics.test.mjs`、3 個變更 JS/MJS 語法與 `git diff --check`。預期安全重置與修復指引不影響既有行為；實際全套 296/296、末次 focused 25/25；通過程式驗證。
- Chrome 模擬：實際 production side panel 加模擬 runtime，320/480px iframe 觸發登入／逾時；預期逐家指引、安全網址、窄版不重疊／溢位。實際 iframe 內容 314/474px 均等於 scrollWidth，320px brand/actions overlap=false，修復連結高 44px；兩輪後通過此模擬 QA，證據 `output/experience-320-480-recovery.jpg`。
- Impeccable detector：執行一次；parser 缺失而 degraded，且報既有 token/可讀性規格漂移。不是乾淨 pass。未重新執行正式 council／extension 五家實際會議；原 Review 不改 Done。
- 封裝：`npm run package` 通過，候選包 `dist/llmeeting-0.5.0.zip` 2310024 bytes，SHA256 `6551C1E4B43131096F419B403DA4B90E7E6A696C4486684B4D4B2EAC19C6308D`；未提交或上傳此批體驗修改。

## 2026-10-02 LLM-T50 抓蟲清理補充

- 自動化：`npm test` 預期全部通過，實際 286/286；最後文字版匿名 fallback 小修後 `node --test tests/sidepanelRequests.test.mjs` 7/7。全量來源／測試／scripts JS/MJS 語法及 diff 無錯誤；通過，不冒稱最後小修後重新跑過全套。
- 封裝：`npm run package` 預期只有 extension 檔案；封裝脚本與其測試通過，產物 `dist/llmeeting-0.5.0.zip` 2304089 bytes，SHA256 D7989B330226F4CF3E9750A255F7023C84B94E3F7F5A9B6BFA2A37E7515CC126。
- Chrome 獨立 Gemini UI smoke：新對話輸入粗斜體、空白段落、字面星號，只點一次傳送，預期回 LLMEETING_GEMINI_FORMAT_OK；實際有同名回覆、composer 清空並擷取畫面。對話 https://gemini.google.com/app/dfeef72410f8fc28；通過網頁 UI 發送，不代表 LLMeeting extension allAnonymous 端到端通過。
- 五家現行登入態唯讀 DOM：已檢視 composer 與現有 assistant 正文；未向其他四家送新測試。extension 實際整場、320/480 側欄視覺與鍵盤焦點仍 unknown；正式 council gate limited，LLM-T50 不轉 Done。

| 日期 | 對應任務 ID | 測試內容 | 測試方式 | 預期結果 | 實際結果 | 通過 / 失敗 | 執行類型 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-10-02 | LLM-T50 | 歷史程式全量 CodeRabbit 與交接／輪數回歸 | 隔離空 baseline main 審查 48 檔；修前流程測試；修後 CodeRabbit uncommitted 複查、npm test、全量 node --check、package | 外部 issue 核實再修，聊天／劇場可通過 preflight，內鬼劇場兩輪完整執行 | 初掃 1 Critical＋1 Major，兩者測試重現；修後 289/289、複查 0 issues；複查 receipt 含 17 context 檔；zip 2304150 bytes、SHA256 8CDBBFEAE5A7B7659B4C69CB421133C269A2A7362AADFDD1E519E39C008A2295；未聲稱 extension E2E | 通過程式驗證；實機待驗 | automated+external |
| 2026-10-02 | LLM-T47 | Gemini 富文字提示送出前驗證 | Chrome 唯讀、pageAutomation、npm test、node --check、diff／package | 富文字格式化不造成誤判；內容不同仍拒絕，沒有盲目重送 | 現場有 STRONG 與 enabled 傳送鈕；76/76 相關、278/278 全套，語法／diff／封裝通過；現有 run 原始提示差異未知，重載後實機待驗 | 部分通過 | automated+readonly |
| 2026-10-02 | LLM-T47 | ChatGPT 新版 search-unit 訊息辨識 | Chrome 唯讀 DOM、相關 node --test、npm test、三檔 node --check、git diff --check、package | 正確辨識 assistant 正文與 user 新提問，舊 selector 相容 | 舊 selector 各 0；新標記各 4；相關 113/113，全套 277/277，語法／diff／封裝通過；extension reload 後會議擷取待驗 | 部分通過 | automated+readonly |
| 2026-10-02 | LLM-T50 | 互動請求、儲存 fallback、匿名空結果與羊模式偏好 | npm test、三檔 node --check、git diff --check、npm run package、CodeRabbit 第三次 | 失敗保留草稿、阻止重入與過期 fallback、明確總結失敗、false 設定優先 | 275/275；語法／diff／封裝通過；兔子 2 minor 已修並加測，額度內不再重掃；正式 CACC 預算及 Chrome 送出待驗 | 部分通過 | automated+external |
| 2026-10-02 | LLM-T47 | 通道恢復與登入頁辨識 | npm test、四檔 node --check、git diff --check、package、CodeRabbit 兩次、Chrome 唯讀 | 零盲目重送、注入逾時不重複注入、DOM timeout 僅重查、同版可修復、登入牆有正確原因 | 267/267；語法／diff／封裝通過；CodeRabbit 最終 0 issues；Claude 現場需登入；extension 重載與實際送出尚未完成 | 部分通過 | automated+readonly+external |
| 2026-07-17 | LLM-T22 | 誤還原事故復原驗證 | `npm test`、變更 JavaScript `node --check`、`git diff --check` | 重建 service worker 未提交功能、清除 content script 重複區塊，所有測試與語法恢復通過 | 116/116 pass；23 個 JavaScript 語法通過；事故造成的 4 項失敗歸零 | 通過 | recovery |
| 2026-07-17 | LLM-T24 | 誤還原事故復原驗證 | `npm test`、變更 JavaScript `node --check`、`git diff --check` | 重建 service worker 未提交功能、清除 content script 重複區塊，所有測試與語法恢復通過 | 116/116 pass；23 個 JavaScript 語法通過；事故造成的 4 項失敗歸零 | 通過 | recovery |
| 2026-07-17 | LLM-T25 | 誤還原事故復原驗證 | `npm test`、變更 JavaScript `node --check`、`git diff --check` | 重建 service worker 未提交功能、清除 content script 重複區塊，所有測試與語法恢復通過 | 116/116 pass；23 個 JavaScript 語法通過；事故造成的 4 項失敗歸零 | 通過 | recovery |
| 2026-07-17 | LLM-T20 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-17 | LLM-T21 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-17 | LLM-T22 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-17 | LLM-T23 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-17 | LLM-T24 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-17 | LLM-T25 | 0.4.7 信任、穩定性、Meta AI 與服務錯誤復原 | `npm test`、變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 內容檢查 | 所有測試與語法通過；超載最多 3 次 F5 重送、額度不足保留原文且不重試；產生只含 extension 檔案的 0.4.7 zip | 116/116 pass；23 個 JavaScript 語法通過；diff 無 whitespace error；`dist/llmeeting-0.4.7.zip` 內容為 manifest、assets、src | 通過 | automated |
| 2026-07-10 | LLM-E1 | 抓內鬼高級規則回歸 | `node --test tests/debateEngine.test.mjs`、`node --test tests/prompts.test.mjs`、`npm test`、`npm run package` | 0/1 內鬼、偏航任務、第一輪不指認、最後一輪可判斷沒有內鬼或最像內鬼；全套測試通過並產生 0.4.6 zip | debateEngine 19/19 pass；prompts 15/15 pass；全套 102/102 pass；`dist/llmeeting-0.4.6.zip` 2,140,413 bytes | 通過 | automated |
| 2026-06-05 | LLM-T6 | 完整自動化測試 | `npm test` | 所有測試通過 | 43/43 pass | 通過 | automated |
| 2026-06-05 | LLM-T6 | Service worker 語法 | `node --check src\background\service-worker.js` | 無語法錯誤 | 無輸出，exit 0 | 通過 | automated |
| 2026-06-05 | LLM-T6 | Content script 語法 | `node --check src\content\provider-page.js` | 無語法錯誤 | 無輸出，exit 0 | 通過 | automated |
| 2026-06-05 | LLM-T6 | Side panel app 語法 | `node --check src\sidepanel\app.js` | 無語法錯誤 | 無輸出，exit 0 | 通過 | automated |
| 2026-06-05 | LLM-T6 | Diff whitespace 檢查 | `git diff --check` | 無 whitespace error | 只有 Windows CRLF 提示 | 通過 | automated |
| 2026-06-05 | LLM-T5 | Side panel 按鈕與 Mock 移除 | 本機預覽 DOM/截圖檢查 | 快速辯論、總結辯論可見，Mock 不存在，無水平溢出 | 按鈕寬 218px、高 46px，無水平溢出 | 通過 | manual |
| 2026-06-11 | LLM-T11 | 四家 AI 預設啟用 | `npm test` | DEFAULT_ACTIVE_PROVIDER_IDS 包含 ChatGPT/Gemini/Grok/Claude，Claude checkbox 預設 checked | 44/44 pass | 通過 | automated |
| 2026-06-11 | LLM-T12 | Free/Pro 完整自動化測試 | `npm test` | entitlement、side panel、service worker 測試全部通過 | 48/48 pass | 通過 | automated |
| 2026-06-11 | LLM-T12 | Free/Pro 語法檢查 | `node --check src\background\service-worker.js`、`node --check src\sidepanel\app.js`、`node --check src\shared\entitlements.js` | 無語法錯誤 | 三個指令皆無輸出，exit 0 | 通過 | automated |
| 2026-06-11 | LLM-T12 | Diff whitespace 檢查 | `git diff --check` | 無 whitespace error | exit 0，只有 Windows CRLF 提示 | 通過 | automated |
| 2026-06-11 | LLM-T8 | CodeRabbit review | `coderabbit review --agent --base master --base-commit 93c108d` | 取得 review 結果並修正真實問題 | 3 minor issues；2 個真實修正、1 個防禦性改善 | 通過 | external |
| 2026-06-11 | LLM-T13 | 商店準備測試 | `npm test` | store prep test 與既有測試全部通過 | 50/50 pass | 通過 | automated |
| 2026-06-11 | LLM-T13 | Chrome Web Store zip | `npm run package`、`tar -tf dist\llmeeting-0.3.0.zip` | 產生 zip，內容只含 manifest、assets、src | `dist\llmeeting-0.3.0.zip` 1,749,463 bytes；未包含測試與任務文件 | 通過 | automated |
| 2026-06-12 | LLM-T14 | 作者模式 Pro 解鎖 | `npm test` | dev unlock 測試與既有測試全部通過 | 53/53 pass | 通過 | automated |
| 2026-06-12 | LLM-T14 | 商店 zip 排除作者模式 | `npm run package`、`tar -tf dist\llmeeting-0.3.0.zip` | zip 不含 `src/sidepanel/dev-unlock.js` | 歷史結果：當時未出現；2026-06-14 已由 LLM-T15 改為公開彩蛋保留 | 通過 | automated |
| 2026-06-14 | LLM-T15 | 進階模式與公開彩蛋驗證 | `npm test`、`node --check src\sidepanel\app.js`、`node --check src\sidepanel\dev-unlock.js`、`node --check scripts\package-extension.mjs`、`node --check src\background\service-worker.js`、`npm run package`、`tar -tf dist\llmeeting-0.3.0.zip`、`git diff --check` | 單一主按鈕、進階模式互斥、彩蛋進 zip、無語法與 whitespace error | 53/53 pass；四個語法檢查 exit 0；zip 1,753,303 bytes 且含 `src/sidepanel/dev-unlock.js`；`git diff --check` 只有 CRLF 提示 | 通過 | automated |
| 2026-06-14 | LLM-T16 | 辯論輪次本地驗證 | `npm test`、`node --check src\background\debateEngine.js`、`node --check src\background\service-worker.js`、`node --check src\shared\prompts.js`、`node --check src\sidepanel\app.js`、`npm run package`、`tar -tf dist\llmeeting-0.3.0.zip`、`git diff --check` | 1-5 輪互評測試通過、語法正確、zip 內容仍只含 extension 檔案 | 57/57 pass；四個語法檢查 exit 0；zip 1,760,411 bytes 且含 `src/sidepanel/dev-unlock.js`；`git diff --check` 只有 CRLF 提示 | 通過 | automated |
| 2026-06-14 | LLM-T16 | CodeRabbit review 嘗試 | `coderabbit review --agent -t uncommitted` | 取得第三方 review 結果 | 執行環境因第三方資料輸出風險拒絕執行，需使用者再次明確確認後重試 | 失敗 | external |
| 2026-06-14 | LLM-T16 | CodeRabbit review | `coderabbit review --agent --base-commit 34565dc` | 只審最新輪次功能 diff，排除 `dist/` 等大檔 | CodeRabbit raised 2 minor issues：MissionCenter 進度百分比不一致、prompt speaker label 不一致；兩者皆已修正 | 通過 | external |
| 2026-06-14 | LLM-E1 | 0.4.0 上架候選包 | `npm test`、`node --check scripts\package-extension.mjs`、`npm run package`、`tar -tf dist\llmeeting-0.4.0.zip`、`git diff --check` | manifest 與 package 版本皆為 0.4.0，zip 檔名為 `llmeeting-0.4.0.zip`，內容只含 extension 檔案 | 57/57 pass；`dist\llmeeting-0.4.0.zip` 1,760,384 bytes；zip 含 manifest、assets、src 與公開彩蛋；`git diff --check` 只有 CRLF 提示 | 通過 | automated |
| 2026-06-18 | LLM-T17 | 大型功能回歸測試 | `npm test` | 所有測試通過 | 51/54 pass；prompt export、多輪 prompt 文字與 service worker 安全測試共 3 項失敗 | 失敗 | automated |
| 2026-06-18 | LLM-T17 | 變更檔案語法檢查 | `node --check` 逐一檢查 6 個變更 JavaScript 檔 | 無語法錯誤 | 全部 exit 0 | 通過 | automated |
| 2026-06-18 | LLM-T17 | Diff whitespace 檢查 | `git diff --check d12bca6..HEAD` | 無 whitespace error | 5 個檔案共 10 處 trailing whitespace | 失敗 | automated |
| 2026-06-18 | LLM-T17 | Chrome Web Store 封裝 | `npm run package` | 產生 0.4.0 zip | `dist\llmeeting-0.4.0.zip` 1,792,914 bytes | 通過 | automated |
| 2026-06-18 | LLM-T17 | 互動第 6 輪回歸 | Node 建立 5 輪 engine，再 `addChatRound()` 並總結 | 新工作應寫入第 6 輪並可總結 | 新輪數為 6，但 job.round 被夾成 5；總結報 `Cannot leave critique-6; missing chatgpt` | 失敗 | automated |
| 2026-06-19 | LLM-T17 | 完整自動化測試 | `npm test` | 所有回歸與行為測試通過 | 78/78 pass | 通過 | automated |
| 2026-06-19 | LLM-T18 | 完整自動化測試 | `npm test` | 所有回歸與行為測試通過 | 78/78 pass | 通過 | automated |
| 2026-06-19 | LLM-T19 | 完整自動化測試 | `npm test` | 所有回歸與行為測試通過 | 78/78 pass | 通過 | automated |
| 2026-06-19 | LLM-T17 | 變更檔案語法檢查 | `node --check` 逐一檢查 10 個變更 JavaScript 檔 | 無語法錯誤 | 10/10 exit 0 | 通過 | automated |
| 2026-06-19 | LLM-T19 | 變更檔案語法檢查 | `node --check` 逐一檢查 10 個變更 JavaScript 檔 | 無語法錯誤 | 10/10 exit 0 | 通過 | automated |
| 2026-06-19 | LLM-T17 | Diff whitespace 檢查 | `git diff --check d12bca6` | 無 whitespace error | exit 0 | 通過 | automated |
| 2026-06-19 | LLM-T18 | Chrome Web Store 封裝 | `npm run package`、`tar -tf dist/llmeeting-0.4.0.zip` | 只包含 manifest、assets、src，且保留彩蛋 | 1,810,001 bytes；內容符合且含 `src/sidepanel/dev-unlock.js` | 通過 | automated |
| 2026-06-20 | LLM-E1 | CodeRabbit 第三方審查 follow-up | coderabbit review --agent --base-commit 24eaddb20a8ce4f7f9fd8f40c10efdc74d1b0e8a -c .coderabbit.yaml、coderabbit review --agent -t uncommitted -c .coderabbit.yaml | 取得第三方 review、只修有效問題，follow-up 無剩餘 issues | 首輪 4 issues；確認 3 項成立並修正後，uncommitted follow-up 為 0 issues | 通過 | external |
| 2026-06-20 | LLM-E1 | 0.4.1 候選包驗證 | npm test、npm run package、tar -tf dist/llmeeting-0.4.1.zip | 測試通過，並產生 0.4.1 zip 且只含 extension 檔案 | 81/81 pass；dist/llmeeting-0.4.1.zip 1,809,886 bytes；tar 內容只含 manifest、assets、src 與公開彩蛋 | 通過 | automated |
| 2026-07-20 | LLM-T26 | 羊模式與中性文案回歸 | npm test、靜態字詞掃描、npm run package | 五連點羊模式、Reset 回 Free、YouTube 連結、文件無使用者稱呼殘留 | 149/149 pass；封裝測試通過；src、tests、README、store、docs、MissionCenter 無禁用稱呼殘留 | 通過 | automated |
| 2026-07-21 | LLM-T27 | 社交推理與劇場差異化本地自動驗證 | `node --test --test-isolation=none tests/*.test.mjs`；`node --check src/shared/prompts.js`、`node --check src/background/debateEngine.js`、`node --check src/background/service-worker.js`、`node --check src/sidepanel/app.js`；`git diff --check` | 全套測試與指定檔案語法檢查通過，無 whitespace error | 164/164 pass；四個 node --check 皆 exit 0；git diff --check 無 whitespace error（僅 CRLF warning） | 通過 | automated |
| 2026-07-21 | LLM-T28 | 社交推理與劇場差異化本地自動驗證 | `node --test --test-isolation=none tests/*.test.mjs`；`node --check src/shared/prompts.js`、`node --check src/background/debateEngine.js`、`node --check src/background/service-worker.js`、`node --check src/sidepanel/app.js`；`git diff --check` | 全套測試與指定檔案語法檢查通過，無 whitespace error | 164/164 pass；四個 node --check 皆 exit 0；git diff --check 無 whitespace error（僅 CRLF warning） | 通過 | automated |
| 2026-07-21 | LLM-T29 | 社交推理與劇場差異化本地自動驗證 | `node --test --test-isolation=none tests/*.test.mjs`；`node --check src/shared/prompts.js`、`node --check src/background/debateEngine.js`、`node --check src/background/service-worker.js`、`node --check src/sidepanel/app.js`；`git diff --check` | 全套測試與指定檔案語法檢查通過，無 whitespace error | 164/164 pass；四個 node --check 皆 exit 0；git diff --check 無 whitespace error（僅 CRLF warning） | 通過 | automated |
| 2026-07-21 | LLM-T30 | 社交推理與劇場差異化本地自動驗證 | `node --test --test-isolation=none tests/*.test.mjs`；`node --check src/shared/prompts.js`、`node --check src/background/debateEngine.js`、`node --check src/background/service-worker.js`、`node --check src/sidepanel/app.js`；`git diff --check` | 全套測試與指定檔案語法檢查通過，無 whitespace error | 164/164 pass；四個 node --check 皆 exit 0；git diff --check 無 whitespace error（僅 CRLF warning） | 通過 | automated |
| 2026-07-21 | LLM-T30 | CodeRabbit minor 修正與 0.4.7 封裝驗證 | `npm test`；`coderabbit review --agent -t uncommitted`；`npm run package`；SHA256 檢查 | 回歸測試通過、修後 CodeRabbit 無 issues、產出可驗證的 0.4.7 zip | app.js transcript 支援 reveal-only 並新增 diagnostics regression；165/165 pass；CodeRabbit uncommitted review 0 issues；`dist/llmeeting-0.4.7.zip` 2186164 bytes；SHA256 `51897478EF8B5D671799541F6DAC4261B0E13D22C97C9A4100246EBFB154DB9C` | 通過 | automated |
| 2026-08-27 | LLM-T32, LLM-T35 | v0.5.0 Impeccable 與 side panel 視覺驗證 | Impeccable detector；本機 320px／480px 全頁畫面；reduced-motion 模擬；DOM 計數 | 無實質 UI 反模式、無水平溢位、僅一份 Provider console、動畫可降級 | detector 在無 design-system 比對下 0 issues（parser 缺失而降級 regex）；320／480px `body.scrollWidth < innerWidth`；1 console／5 rows；reduced-motion duration `1e-06s` | 通過 | visual |
| 2026-08-27 | LLM-T33, LLM-T34, LLM-T36 | v0.5.0 自動回歸與封裝 | `node --test --test-isolation=none tests/*.test.mjs`、7 個變更 JavaScript `node --check`、`git diff --check`、`npm run package`、zip 列表與 SHA256 | Provider fail-fast、open-ended、末輪總結與既有功能全部通過；封裝只含 extension 檔案 | 184/184 pass；語法與 diff 通過（僅 CRLF warning）；`dist/llmeeting-0.5.0.zip` 2236800 bytes；SHA256 `6CE3CF4FD01CAA957FE6FE495C9450BF5D2D1F84BB2617CED596A31CE8DAF48F` | 通過 | automated |
| 2026-08-27 | LLM-T36 | CodeRabbit 小範圍 review 嘗試 | `coderabbit --version`；依技能規範申請官方 CLI 安裝 | CLI 可用並完成 uncommitted review | 本機無 CodeRabbit CLI；提升權限下載並直接執行遠端 shell script 因供應鏈風險遭拒，待使用者明確授權 | 失敗 | external |
| 2026-08-31 | LLM-T37 | Provider DOM 漂移韌性回歸 | `npm test`；三個關鍵 JavaScript `node --check`；`git diff --check` | 穩定 selector、多訊號候選評分、歧義 fail-closed、open Shadow DOM 與 content script 版本握手皆通過 | 196/196 pass；三個語法檢查 exit 0；diff 無 whitespace error（僅 CRLF warning） | 通過 | automated |
| 2026-08-31 | LLM-T37 | 五家登入態 DOM 契約 | Chrome 唯讀檢查 ChatGPT、Gemini、Grok、Claude、Meta 的 composer selector 與結構根節點 | 每家恰有一個可見輸入區，且不輸入、不點擊、不送出 | 五家皆 1 個可見 input；ChatGPT/Gemini/Grok/Claude 各 1 個 root，Meta 輸入 selector 唯一且 root 結構可用 | 通過 | live-readonly |
| 2026-08-31 | LLM-T36, LLM-T37 | v0.5.0 韌性候選包 | `npm run package`、SHA256 | 產生新版 zip，保留 extension 封裝邊界 | `dist/llmeeting-0.5.0.zip` 2248185 bytes；SHA256 `FB07412777CA2EBA585179E65EC2ACFA219538264A926408257D921DE7817913` | 通過 | automated |
| 2026-09-01 | LLM-T37 | Readiness 逐頁前景喚醒 | `node --test tests/serviceWorkerSafety.test.mjs`、`npm test`、`node --check`、`git diff --check` | 手動檢查與正式 preflight 共用逐頁喚醒；每頁完成後唯讀檢查並復原原分頁，不再同時建立五個背景競態 | service worker 25/25；全套 197/197；語法與 diff 通過 | 通過 | automated |
| 2026-09-01 | LLM-T36, LLM-T37 | 更新 v0.5.0 候選包 | `npm run package`、SHA256 | 封裝包含逐頁 readiness 修復 | `dist/llmeeting-0.5.0.zip` 2249581 bytes；SHA256 `DC3755FA19073CCC08C366694F2BA13147DFC83B4DEC214B9D429F7F73A84081` | 通過 | automated |
| 2026-09-01 | LLM-T35 | Provider 常駐單列控制台 | Impeccable layout detector；Chrome DevTools device metrics 320／480px；DOM／computed layout；`npm test` | 五顆按鈕始終同列且落在 Provider deck 內、無水平 overflow、無 Provider details，副標已移除 | 320px 每欄約 50.4px、480px 每欄約 78.4px；兩者 `sameRow=true`、`allInsideDeck=true`、document scrollWidth 小於 viewport；198/198 pass | 通過 | visual |
| 2026-09-01 | LLM-T36 | 更新橫向 Provider UI 候選包 | `npm run package`、SHA256 | 封裝包含常駐單列 Provider 控制台 | `dist/llmeeting-0.5.0.zip` 2249836 bytes；SHA256 `4CD77808AEC6425FCE6ADAB4B21260DBC85AB07D264BE877785DAF616E1814FC` | 通過 | automated |
| 2026-09-01 | LLM-T35, LLM-T36 | 移除 Meta BETA 控制台標籤 | Impeccable detector、`npm test`、`git diff --check`、`npm run package` | Provider deck 不再包含 BETA，五張卡使用相同內容結構，其他 Beta 功能語意不變 | 198/198 pass；封裝 2249669 bytes；SHA256 `E55D10C604E9F1E69B85EEAE417D1D361748D605E3D2D7E00EC222D4D9F91AD4` | 通過 | automated |
| 2026-09-01 | LLM-T35, LLM-T36 | Provider 1:1 正方形收縮 | Impeccable layout detector；Chrome CDP 320／480px computed layout 與截圖；`npm test`、`git diff --check`、`npm run package` | 五張 Provider 卡與整顆可點按鈕皆為正方形，狀態仍可辨識且無水平 overflow | 320px 約 50.4×50.4px、480px 約 78.4×78.4px；`square=true`、`buttonsFillCards=true`；198/198 pass；封裝 2249972 bytes；SHA256 `D494DB442A0FCD473E2A4EDD893A78E2976FD136897B76419974652CD57F2EA5` | 通過 | visual |
| 2026-09-01 | LLM-T34, LLM-T35, LLM-T36 | 劇場互動控制台恢復 | 模式顯示純函式測試、background 強制互動契約、`npm test`、3 個 JavaScript `node --check`、Impeccable detector、`git diff --check`、`npm run package` | 劇場選取時顯示控制台，完成既定互評後進入 `waiting_for_user`，重開側欄仍顯示並自動展開 | 200/200 pass；語法與 diff 通過；detector 0 findings（parser 缺失降級 regex）；封裝 2250383 bytes；SHA256 `A1A1F2A796639FBB08B8206D0770C5EE666E7979260BCAAD355FD7064972AE44` | 通過 | automated |
| 2026-09-01 | LLM-T38–LLM-T42 | v0.5.0 全域硬化與登入態 DOM matrix | `npm test`、關鍵腳本 `node --check`、`git diff --check`、Impeccable detector、Chrome 五家登入態即時 DOM、`npm run package` | 競態、送出證據、storage/session、critique-N 與可及性回歸通過；五家皆有可見 composer；候選包可重建 | 227/227 pass；Impeccable 0 findings 但 parser 缺失為 degraded；ChatGPT/Gemini/Grok/Claude/Meta 皆唯一命中可見 composer；封裝 2277600 bytes，SHA256 `0D27951CB67719AF7B2D6AA58B077FCE8F6996F2957A074596F26FDE153C7E91`；實際送出待動作當下確認；CodeRabbit 安裝器下載停滯，未完成第三方 review | 部分通過 | automated+external |
| 2026-09-01 | LLM-T38–LLM-T42 | CodeRabbit 三輪限額審查 | `coderabbit review --agent -t uncommitted -c .coderabbit.yaml`（3 次） | 排除 MissionCenter、封裝與圖片後審查 42 個程式／測試檔；只修可驗證問題；終局無 findings | 第一輪修正同步 abort handler 與 preflight-to-run 假閒置競態；第二輪修正 preferred tab 優先序與 control message timeout；第三輪 0 findings | 通過 | external |
| 2026-09-01 | LLM-T36 | v0.5.0 發布候選終局驗證 | `npm test`；全量 `node --check`；`git diff --check`；`npm run package`；SHA256 | 所有自動回歸、語法、diff 與封裝一致性通過 | 228/228 pass；`dist/llmeeting-0.5.0.zip` 2277921 bytes；SHA256 `4D7AE817E144EFFD24A7BD198AB4D2931373451CC1DC2A13B0D1B29C50C58F1F` | 通過 | automated |
| 2026-09-01 | LLM-T36 | 五家實際送出 smoke 首次執行與交接回歸修正 | LLMeeting 基礎模式五家啟用；題目 `LLMeeting v0.5.0 smoke…`；Chrome 五家新分頁 DOM；`npm test`；`npm run package` | preflight 後應進入正式 run 並送出第一題 | 五家新分頁與 composer 均就緒但 prompt submission 為 0；根因為 `preflight-complete` 的合法 `busy` 交接態被 start action 再次拒絕。兩個 start boundary 改為只拒絕非交接 busy；228/228 pass；新版封裝 2278015 bytes，SHA256 `22B2A60EBCB3E1EF2BB580D3F8986CC8A4C2BB23081A8FB2B7050590E94D6040`；待重載後重跑送出 smoke | 待複驗 | automated+external |
| 2026-09-21 | LLM-T43–LLM-T47 | Web Provider Driver 抗改版驗證 | `npm test`；變更 JS/MJS `node --check`；`git diff --check`；Chrome 五家登入態唯讀 DOM；`npm run package`；zip 內容與 SHA256 | versioned Driver、site-default model、歧義 fail-closed、icon-only send、SPA 路徑重驗與既有功能通過；五家現行 composer 仍可由穩定或語意訊號辨識 | 237/237 pass；所有變更 JS/MJS 語法通過；diff 無 whitespace error（僅 CRLF warning）；五家 Chrome 唯讀 composer 證據完成且未輸入／點擊／送出；`dist/llmeeting-0.5.0.zip` 2288264 bytes、SHA256 `4870785DFE9AE6D0C30F33B738DF28426FDAF17C0AAA83EE3697919A179DB138`，含 `provider-driver.js` | 部分通過 | automated+live-readonly |
| 2026-09-21 | LLM-T47 | CodeRabbit 抗改版終局複查 | `coderabbit review --agent -t uncommitted -c .coderabbit.yaml`（2 次） | 驗證 Provider Driver、readiness 提示與測試沒有剩餘可行動問題 | 首輪 2 findings：移除過時 Gemini submission alias、修正 summary 分頁沿用提示；修正後 follow-up 0 findings | 通過 | external |
| 2026-09-23 | LLM-T46–LLM-T47 | Antigravity 報告驗收與回覆定位備援 | 原 request ID 完成交付對帳；`npm test`；`node --test tests/pageAutomation.test.mjs`；`npm run package`；CodeRabbit uncommitted review | 回覆 selector 退役時僅擷取有明確 assistant 身分的內容，排除使用者訊息與模型選單 | Antigravity `COMPLETED/DONE`；238/238 全套、69/69 最終 targeted、CodeRabbit 0 findings；候選包 2290452 bytes，SHA256 `F98798C5F2931FC8748F4D1A245FBD3024E9763C731F7B9C08B795C71B86DF56`；實際擴充套件送出仍待 smoke | 部分通過 | automated+external |
| 2026-10-03 | LLM-T47, LLM-T49, LLM-T50 | 免費體驗、轉折靈感與 ChatGPT 段落驗證回歸 | `npm test`；ChatGPT 現場唯讀段落比對與新增正負向 regression | 正確段落文字通過，不接受缺字、錯誤空白行、部分寫入或未知編輯器節點 | 310/310 pass；前一日三項新回歸在舊版有兩項失敗，修後全通過；Chrome 草稿保持未送出；不代表完整實機矩陣 | 通過 | automated+live-readonly |
| 2026-10-03 | LLM-T47 | 使用者試用回報 | 使用者訊息「感覺都沒問題了」 | 取得試用結果而不虛構模式／模型明細 | 使用者回報目前正常並授權更新；沒有具名五家、各總結模式或鍵盤矩陣，這些範圍仍待驗 | 部分通過 | manual-user-report |
| 2026-10-03 | LLM-T47 | Chrome Web Store 更新入口 | 官方文件入口直接導覽；改以官方頁面「前往資訊主頁」連結確認 | 能進入既有商店項目並上傳 ZIP | 前者 Not allowed、後者 extensions gallery cannot be scripted；未進入項目、未上傳／送審／發布，保留手動接手 | 受阻 | external |
| 2026-10-03 | LLM-T50 | CodeRabbit 歷史核心與修後複查 | 隔離副本 `coderabbit review --agent --base main --uncommitted -c .coderabbit.yaml`，2 次 | 確認有證據才修正，修後不留下已確認 findings | 59 檔首查 major／minor 各一，失敗回歸證實；修後 22 檔含相關上下文，0 issues；本輪 2/3，均未超過 150 檔 | 通過 | external+automated |
| 2026-10-03 | LLM-T36, LLM-T47, LLM-T50 | 更新候選終局驗證 | `npm test`、48 檔 `node --check`、`git diff --check`、`npm run package`、ZIP 清單／SHA256 | 群聊內鬼首輪結案、恢復末輪與第 6 輪以上顯示正常，一般限制與證據保護不退步 | 317/317、48/48 語法、diff 通過；文件補寫後相關 7/7；ZIP 29 檔、2317446 bytes、SHA256 CCA5514ED6864DBE6182B51D970BF6C6909A44509796BF14314BEF41B1C0A70B；不是完整 extension E2E | 通過 | automated |

## 2026-10-13 · LLM-T51–54 · 0.5.1

- 指令：npm test；預期全部通過；觀察 327/327、0 fail；結果 PASS。
- 指令：所有 src JS 的 node --check、git diff --check；結果 PASS（只有 CRLF 提示）。
- 動作：Chrome 本機 fixture，320/480px 擷取最後發言＋修改補充、指定故障格貼上兩段完整文字；觀察預覽無重複、保存後原故障格替換及手動標記、無水平溢位；結果 PASS。這是固定測試資料，不是五家 AI 實機。
- 指令：npm run package＋Python zipfile CRC／內容／版本驗證；觀察 0.5.1 ZIP、30 檔、新共用模組存在、僅 manifest/src/assets；結果 PASS。
- 外部審查：CodeRabbit 首輪 1 minor 有反證、包含新增檔案的複查 0 issues；此為 advisory，與 smoke 證據分開。
- 未執行：新版 extension 五家整場、真實 critic_full；狀態 Review。

## 2026-10-13 · Driver .2 實機失敗後修補

- 現場：使用者截圖顯示 v0.5.1、多輪互評的 ChatGPT/Grok/Claude/Meta 寫入驗證失敗，Gemini 仍回覆；本場 FAIL。工具分頁連線失敗，未讀到五家完整內容。
- 修補：Meta U+2028/LF 全文比對、原生欄位寫入等待、ChatGPT composer 範圍內的「停止」控制。其餘現場根因待查，不宣稱全部已修復。
- 程式：330/330 pass；Meta 完整 submitPrompt 回歸證明原始多行提示可驗證、只點一次、清空確認；缺少換行與框架回寫仍拒絕。變更 JS 語法及 diff check 通過。
- 封裝：0.5.1 ZIP 2341262 bytes；SHA256 6CB2684A2DB3B1C6B04B2DE81872F0A003814C33FE6EA41B2BAAFED98441428B。
- 未完成：Driver .2 真正重載、五家整場、接續討論與手動修復實機。T51–T54 維持 Review；本次差異未另跑 CodeRabbit。交接：evidence/llmeeting-051-driver2-handoff.json。

## 2026-10-13 · Driver .4 故障暫停候選（Review）

- 依使用者要求，送出／讀取故障停止後續新提示，已送出的結果收回保存。人工補齊後必須按「繼續原流程」，僅處理未送佇列及原計畫；涵蓋首輪、互評、來源總結、裁判總結及揭曉。
- 修正多行提示寫入、Meta 非同步選取、ChatGPT composer 範圍停止鈕及整句載入故障辨識；下游缺席引用保持中性，揭曉資料不足時不捏造證據。
- npm test：357/357 PASS；src/scripts 22 個 JS/MJS 語法 PASS；最後 service-worker 小修再次語法 PASS；diff PASS（僅 CRLF 提示）。
- Chrome 固定資料 HTTP fixture：真實側欄與 service-worker，320/480px 無水平溢位。補回前 resume 禁用，補回後僅 resume 可用，按下後完成原流程；沒有發送外部 AI 提示，不能當成 extension 整場實機。
- 五家真實編輯器長文／換行寫入與原草稿恢復比對全通過（Driver .3 同一寫入修正）；Gemini 單次 UI 送出已完成，停止鈕為「停止回覆」，不據此推定先前缺段根因。
- CodeRabbit .3：2 issues 已修；.4 首查 2 issues、複查 1 issue，均核對有效、修正並補測；最後小修未另送遠端複查，沒有宣稱零 issues。
- ZIP：30 檔，僅 manifest/src/assets，CRC／版本／雙端 Driver .4 握手 PASS；2360247 bytes，SHA256 1F4019CF209B1E327EB767B1362F52BC8BBD72F169E264A00175673510A62910。
- 證據：evidence/llmeeting-051-driver4-20261013.json、evidence/051-driver3/live-long-write-probes.json、evidence/051-driver4/pause-ui.json。HTTP worker 與自建測試分頁已回收；使用者五家原對話保留。
- 未完成：新候選重載後真實 extension 故障補回／接續／五家整場。先前 OK 重載回報不代表本次 .4 已載入；工具不能操作 Chrome 內部 extensions 頁面，已請使用者手動重載。
- LLM-E7／T51–54 維持 Review，未上傳／送審／發布。較早 v0.5.0 失落地球截圖與本次 511 O^O 分開記錄。

## 2026-10-13 · Driver .5 補齊自動續跑（Review）

- 使用者明確修正需求：故障時等待人工補回，最後一段補齊即自動接回原流程，不必再按繼續。已由後端持有執行 token，先回覆保存結果再持續執行；多缺段未齊仍停住。
- 舊版已補齊暫停在重載恢復時自動接續；單純讀取狀態保持無發送副作用。補上停止／清空保護及狀態讀取的非同步覆寫回歸。
- 362/362 PASS、22 JS/MJS 語法 PASS、最後 prompt 修正另驗語法及29/29測試、diff PASS。CodeRabbit 首查2 issues、複查1 issue均核實修正補測；最後暱稱邊角未再遠端複查。
- Chrome 固定資料 fixture 使用正式側欄樣式與 worker，人工補入後自動完成，沒有點繼續、没有外部 AI 呼叫；原始真實側欄截圖可證前候選補回成功，但不能當作 .5 自動續跑實機通過。
- ZIP 30檔、CRC／版本／雙端 Driver .5 PASS；2362744 bytes，SHA256 FA90141889159660EF066A263DC648AC096C7C923E3594CFFB57C390FF8B43BC。
- 證據 evidence/051-driver5/verification.json；本次HTTP worker及自建分頁已回收。新版需要使用者再次重載才會套用；五家整場与extension實機仍待驗，LLM-E7/T51–54維持Review，未發布。

## 2026-10-13 · Meta 原故障追查（未定因）

- 現場唯讀確認三連OWO/ Meta 首輪及2輪互評均有回答；最新critique-2已完整，assistant-message標记DONE／streaming-complete=true，輸入框空。不能據此推定當時錯誤碼。
- 使用者忘記原故障；手動修補紀錄有 originalError，但介面未提供查看入口。已在手動補回標記旁新增「查看原故障」，將原錯誤安全跳脫呈現，方便從這場回查。没有憑候選原因改 Meta driver。
- 受影響側欄14/14、app.js語法、diff PASS；最後整套362/362是前一步Driver .5證據，不把本次14項冒充全套重跑。候選ZIP重建：2362907 bytes，SHA256 E8684A352BF4D51C673C4DDBFAD166EB452C1E2F98FD1958457699566445CD62。
- 待使用者重載側欄後代讀 Meta 的原故障文字，再重現送出／讀取錯誤并修復；真實側欄工具仍不可讀，原分頁與會議保留。證據 evidence/051-driver5/meta-root-cause-pending.json。維持Review，未宣稱Meta故障已修好。

## 2026-10-13 · Driver .6 長訊息通道修復（Review）

- 新截圖為另一場會議：Chrome回報async listener回傳true但channel在response前關閉，側欄ChatGPT critique-2 submitting；不能等同先前Meta原故障。程式確認start/nextRound直到整場跑完才sendResponse，與Chrome單請求5分鐘限制有風險；未直接觀測worker真正終止原因。
- 修正：啟動／下一輪先accepted單次回執，實際結果stateChanged推送；readSubmittedResponse約12秒pending輪詢，同runId、候選穩定時間及總hard deadline跨poll保留；逐家、單裁判與來源摘要也拆submit/collect。
- 側欄斷線只getState核對、不重送操作。支援首輪／互評中斷快照保留已記錄回答，可能已送的空格等待人工補入，確定未送者才排佇列；chat首輪補齊仍等待人類，內鬼首輪及不支援checkpoint安全停止。
- 378/378、22 src/scripts JS/MJS語法、diff、文件測試1/1通過；CodeRabbit 1個minor文件版本issue已修，沒有宣稱遠端零issues。ZIP30檔、CRC／版本／雙端Driver .6／poll／ack PASS：2367467 bytes，SHA256 1A7DE8B975BD1816BAF957F26DA5D929D9C25081E46220CE121360971AE4DB51。
- 本機fixture建立／啟動命令被自動批准審查拒絕，僅給blocked by policy，無詳述理由；沒有重試該命令或假裝UI已驗。瀏覽器僅清點原分頁，沒有發提示；真實extension待使用者重載及人工補回驗收。
- 證據 evidence/llmeeting-051-driver6-20261013.json，平台依據 https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle 。LLM-E7／T51–54維持Review，未發布；先前Meta根因仍待原錯誤文字。
