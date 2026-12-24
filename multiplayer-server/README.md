# CITY DRIVE — Multiplayer

Birinchi onlayn versiya: 6 belgili xona kodi, 10 o‘yinchi, piyoda va avtomobil holatlari, boshqa o‘yinchilar nomi, minimapdagi moviy nuqtalar.
Harakat uzatish 10 Hz. Server xonalarni RAM'da saqlaydi; qayta ishga tushsa xonalar yopiladi. NPC, politsiya, jismoniy to‘qnashuv, missiyalar hamda balans hozircha har bir o‘yinchining mahalliy o‘yinida mustaqil. PVP va raqobatbardosh anticheat yo‘q.

## Render
Mavjud `City_Drive` Static Site (https://city-drive-7sw7.onrender.com) sozlamalarini o‘zgartirmang. Alohida **Web Service** yarating, shu repository va `main` branch:
- Name: city-drive-multiplayer
- Runtime: Node
- Root Directory: multiplayer-server
- Build Command: npm ci --omit=dev
- Start Command: npm start
- Health Check Path: /health
- Instance: Free (agar mavjud bo‘lsa)
- ALLOWED_ORIGINS: https://city-drive-7sw7.onrender.com

Yoki repositorydagi render.yaml fayli orqali Blueprint yaratish mumkin. U faqat multiplayer Web Service'ni yaratadi.
Deploy tugagach, yangi service URL /health manzilida JSON {"ok":true,...} qaytarishi kerak.
O‘yin asosiy menyusidan Multiplayer bo‘limiga o'ting, yangi **Web Service** HTTPS manzilini kiriting, xona yarating. Do‘stingizga taklif havolasini yoki kod va server manzilini bering. Xonada o‘ynash tugmasini bosing. Offline O‘YNASH tugmasi o‘z holida qoladi. Server uzilib qolsa mahalliy o‘yin davom etadi. APK yangi veb-kodni yuklagandan keyin bir xil manzildan ulanadi.
Server URL brauzerda saqlanadi; yangi manzilni bir marta kiritish kifoya. Birinchi ishga tushishda bepul server uyg‘onishi uchun vaqt kerak bo‘lishi mumkin.

## Local test
```sh
cd multiplayer-server
npm ci
npm test
npm start
```
Port default 10000, Render PORT environment o'zgaruvchisidan foydalanadi. Frontendni mahalliy HTTP serverdan ochsangiz (localhost origin ruxsat etilgan), server manzili http://localhost:10000.
