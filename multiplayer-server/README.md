# CITY DRIVE — Multiplayer

Onlayn versiya: 6 belgili xona kodi, 10 o‘yinchi, slotga mos 4 ta personaj modeli va turlicha ranglar, mustaqil piyoda va avtomobil holatlari, to‘xtab turgan shaxsiy va oxirgi haydalgan begona avtomobil, boshqa o‘yinchilar nomi, minimapdagi moviy nuqtalar.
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
Asosiy menyudan Multiplayer bo‘limiga o‘ting. O‘yin avtomatik ravishda `https://city-drive-multiplayer-juct.onrender.com` serveriga ulanadi. Xona yarating, olti belgili kodni do‘stingizga yuboring; do‘stingiz kodni kiritib qo‘shiladi. Ikkalasi ham «Xonada o‘ynash»ni bosishi kerak. Server manzili o‘zgarsa, `city/city-multiplayer.js` ichidagi SERVER konstantasini yangilang.
Offline O‘YNASH tugmasi o‘z holida qoladi. Server uzilsa mahalliy o‘yin davom etadi. APK yangi veb-kodni yuklagandan keyin bir xil manzildan ulanadi. Birinchi ishga tushishda bepul server uyg‘onishi uchun vaqt kerak bo‘lishi mumkin.
Server va statik sayt ikkalasi ham deploy qilinishi kerak: eski server yangi parkovka ma’lumotlarini uzatmaydi.

## Local test
```sh
cd multiplayer-server
npm ci
npm test
npm start
```
Port default 10000, Render PORT environment o'zgaruvchisidan foydalanadi. Mahalliy server testlarida WebSocket manzili ws://localhost:10000/multiplayer; o‘yin foydalanuvchilari uchun server URL kiritish maydoni mavjud emas.
