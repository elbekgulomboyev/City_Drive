# CITY DRIVE — Riverside City

24.12.2026 holatidagi yangilangan, to‘liq o‘yin loyihasi. O‘yin HTML/CSS/JavaScript va Three.js asosida ishlaydi. Taksi tugmasi **TAKSI QILISH**, kun/tun va ob-havo tugmalari yuqorida yonma-yon joylashgan.

## Ishga tushirish
1. VS Code orqali shu `CITY-DRIVE` papkasini oching.
2. Terminalda `python -m http.server 8000` (Windowsda `py -m http.server 8000`) buyrug‘ini bajaring.
3. Brauzerda `http://localhost:8000` manziliga kiring. Yoki VS Code Live Server yordamida `index.html` faylini oching.
4. O‘yin JSON/GLB ma’lumotlarini HTTP orqali yuklaydi; faylni shunchaki ikki marta bosib `file://` orqali ochmang.

## GitHubga joylash
GitHubda yangi bo‘sh repository yarating. VS Code terminalida, aynan shu papkada:

```bash
git init -b main
git add .
git commit -m "CITY DRIVE initial upload"
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git push -u origin main
```

`USERNAME/REPOSITORY` ni o‘zingizning repo manzilingizga almashtiring. O‘yin statik sayt bo‘lgani uchun alohida backend yoki build buyrug‘i talab qilmaydi. Saytning asosiy fayli `index.html` papkaning ildizida joylashgan.

## Fayllar
- `index.html` — o‘yin sahifasi, menyu, boshqaruv.
- `engine-1.js` – `engine-5.js` — Three.js, asosiy 3D dvigatel, personaj, transport va xarita.
- `city/` — CSS, xarita JSON, taksi, topshiriqlar, iqtisod, politsiya, animatsiyalar, fizika, optimallashtirish, testlar va qo‘llanma.
- `assets/` — barcha mavjud 3D modellar, xarita ma’lumotlari, obyektlar va boshqa resurslar. Asl papka yo‘llari saqlangan.
- `download/` — yangilangan APKni bo‘laklardan yig‘uvchi yuklab olish sahifasi. Imzolangan APKning barcha bo‘laklari ham bor.
- `android/` — Android APK yig‘ish yordamchilari, ikonka va mahalliy APKni tiklash skripti.

## APK
Brauzerda `download/index.html` ni oching yoki `python android/extract_apk.py` buyrug‘ini bajaring. Skript har bir qismning va yakuniy APKning SHA-256 qiymatini tekshiradi. Natija `android/CITY-DRIVE-HUD.apk` fayliga yoziladi.

Android imzolashga oid maxfiy kalitlar bu arxivga kiritilmagan. Ularni GitHubga yuklamang. `android/build_apk.py` asl imzolash kaliti, oldingi APK, Python cryptography, ImageMagick va OpenSSL talab qiladigan yig‘ish yordamchisidir. O‘sha imzo bilan yangilanish chiqarish uchun asl kalit kerak. APK yig‘ishga oid batafsil ma’lumot `android/README.md` faylida.

Ochiq repoga joylashdan oldin uchinchi tomon modellarining tarqatish ruxsatlarini tekshiring. Mavjud mualliflik yozuvlari va o‘yin ichidagi kreditlar saqlangan.
