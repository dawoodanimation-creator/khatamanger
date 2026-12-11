# Google Sheet register - setup (about 5 minutes, once)

Your Sheet: https://docs.google.com/spreadsheets/d/1Y_gquKcFxNdm8BtOU35QQNDd_qZ2mHDQlT2hHGuLKqk/edit
(Khata Manager - Stock and Sales Register). Any Sheet you own works the same way.

1. Open the Sheet -> **Extensions -> Apps Script**.
2. Delete the sample code, paste all of `Code.gs` from this folder, press Save.
3. Left side **Project Settings (gear) -> Script properties -> Add**: name `TOKEN`, value = any secret of 8+ characters (keep it; you type it in the app).
4. **Deploy -> New deployment -> type Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and approve the permissions. Copy the **Web app URL** (ends with `/exec`).
5. In Khata Manager open **Settings -> Google Sheet register**, paste the URL and the token, press **Test and turn on**.

From then on every Stock Entry (in / out / adjust, purchases included) and every sale line becomes a row in the `Register` tab. Undoing a stock entry marks its rows `voided` (rows are never deleted). Offline entries wait on the phone and are sent when internet returns; sending twice never makes duplicate rows.

Notes
- The URL + token are stored only on that device. Anyone with both can add rows, so do not share them. Rotate by changing `TOKEN` and redeploying.
- After editing `Code.gs` you must **Deploy -> Manage deployments -> Edit -> New version**.
- The Sheet is a report copy. The real backup remains the cloud backup / file backup.
