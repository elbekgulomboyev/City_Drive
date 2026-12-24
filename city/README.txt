CITY DRIVE 7.0 — RIVERSIDE CITY
==============================
Mualliflik loyiha: dastlabki City Drive o‘yiningizga qo‘shilgan original, xayoliy shahar.
Helsinki va Guliston kabi oldingi xaritalar menyuda saqlangan.
Riverside City haqiqiy shahar uslubida, ammo mavjud shahar xaritasining nusxasi emas.

1. KODNI KOMPYUTERGA SAQLASH
---------------------------
O‘yin menyusida “Kod va qo‘llanma”ni bosing.
Chrome yoki Edge'da “Butun loyihani papkaga saqlash” tugmasini bosing.
Yangi CITY-DRIVE-7.0 nomli bo‘sh papka tanlang; brauzer fayllarni atlas va
modellar bilan birga yozadi. ZIP ochish shart emas. Agar tugma ishlamasa,
shu sahifadagi individual fayllarni ko‘rsatilgan papka yo‘llari bo‘yicha saqlang.
City-map.json alohida yuklanadi: barcha o‘yin fayllarini olish majburiy emas.

2. VS CODE ORQALI ISHGA TUSHIRISH
--------------------------------
1) VS Code -> File -> Open Folder -> CITY-DRIVE-7.0.
2) Terminal -> New Terminal -> python -m http.server 8000
   Windowsda Python launcher bo‘lsa: py -m http.server 8000
   Yoki Live Server kengaytmasini o‘rnatib index.html uchun Open with Live Server.
3) Chrome yoki Edge'da http://localhost:8000 ni oching.
4) “Riverside City · O‘ynash”ni bosing.
JSON va GLB fayllari fetch bilan yuklanadi: index.html ni oddiy file:// orqali
ochish emas, mahalliy HTTP server orqali ochish kerak.

3. FAYL TUZILISHI
-----------------
index.html                menyu, HUD, grafik sozlamalar, asosiy sahifa
engine-1.js               siqilgan resurslarni o‘qish
engine-2.js               Three.js kutubxonasi (MIT)
engine-3.js               GLTFLoader
engine-4.js               avvalgi o‘yin: personaj, mashinalar, boshqaruv, ovoz
engine-5.js               avvalgi xaritalar + yangi CityGenerator integratsiyasi
city/city-map.json         200 bino, 79 yo‘l, 14 park, 3 ko‘prik va daryo
city/city-collision.js     spatial grid, AABB collision, ko‘prik/rampa balandligi
city/city-generator.js     JSON -> Three.js geometriya, asfalt, teksturalar,
                          InstancedMesh, parklar, daryo, ko‘priklar
city/city-lighting.js      emissive oynalar, chiroqlar va yaqin PointLightlar
city/city-lamps.js         Street.Lighting FBX chiroqlarini tayyorlash
city/street-lamps.glb      Uchala FBX modeli, 3D geometriya va tiklangan materiallar
city/city-trees.js         Tree.fbx uchun 3 darajali instancing/LOD tizimi
city/tree.glb              foydalanuvchi Tree.fbx modeli va original teksturalari
city/tree-far.png          o‘sha modeldan render qilingan uzoq masofa teksturasi
city/city-integration.js   JSON yuklab olish va foydalanuvchi JSON fayli
city/source.html           fayllar va qo‘llanma sahifasi
city/test-city.cjs         collision/geometriya ma’lumotlari testi
city/test-generator.cjs    haqiqiy Three.js bilan GPU'siz geometriya testi
assets/                   saqlangan o‘yin modellari va eski xaritalar

4. JSON TAHRIRLASH
------------------
Barcha o‘lchamlar metrda, X — sharq, Z — janub, Y — balandlik.
city-map.json faylini VS Code'da oching.
Har bir binoda id, x, z, width, depth, height, type va color mavjud.

Namuna (buildings massiviga qo‘shilishi mumkin):
{
  "id": "b201",
  "x": 310,
  "z": 20,
  "width": 28,
  "depth": 22,
  "height": 54,
  "type": "office",
  "color": "#f1eee4"
}
Eslatma: ushbu koordinatani ishlatishdan oldin xaritada joy bo‘shligini tekshiring.
Bino turlari: apartment, historic, office, tower, shop, house, warehouse.
Bir xil type/width/depth/height qiymatlari bitta InstancedMesh guruhida ishlaydi.

nodes: {"id":"n0_0","x":-550,"z":-465} — chorraha.
roads: {"id":"yangi","from":"n0_0","to":"n0_1","width":20,"lanes":4,"name":"G‘arbiy halqa"}
from/to mavjud node ID'lari bo‘lishi shart. lanes 2 yoki 4.
Ko‘prik: yo‘l obyektiga "bridge":{"height":5.2,"ramp":47} qo‘shing.
Ramp boshlanishi va tugashi: yo‘l chorrahadan tekis boshlanib, asta ko‘tariladi.
Ko‘prik uzunligi ikki rampadan katta bo‘lishi va daryo bo‘ylab kesib o‘tishi kerak.
parks: x, z, width, depth, trees, fountain, name. Daryo: width va points,
points elementlari [x,z], z qiymati o‘sish tartibida bo‘lishi kerak.
lighting.lampSpacing — ko‘cha chiroqlari oralig‘i (12–200 metr).
lighting.dayMinutes — to‘liq avtomatik kun-tun sikli (standart 4 minut).
spawn — mashina spawn joyi (x,z, heading radianlarda), qahramon mashina orqasida.

Saqlang va brauzerni yangilang. Yoki onlayn o‘yinda “JSON xarita yuklash”
orqali tahrirlangan faylingizni tanlang (serverga yuborilmaydi) va O‘ynashni bosing.
Xarita ca. 1.18 × 1.02 km; bounds bilan chegaralarni o‘zgartirish mumkin.
JSON katta yoki xato bo‘lsa importning tekshiruv xabari chiqadi.

5. MAVJUD THREE.JS O‘YINIGA ULASH
--------------------------------
Avvalgi HTML shu City Drive versiyasi bo‘lsa butun loyiha allaqachon ulangan.
Boshqa Three.js o‘yiningiz uchun city/ papkasini nusxalang.
Three.js scriptidan KEYIN quyidagilarni qo‘shing:

<script src="city/city-collision.js"></script>
<script src="city/city-lighting.js"></script>
<script src="city/city-trees.js"></script>
<script src="city/city-lamps.js"></script>
<script src="city/city-generator.js"></script>
<script src="city/city-integration.js"></script>

O‘yin init() funksiyasini async qiling. Eski yer, bino va yo‘l meshlarini yashiring.
Three.js scene mavjud bo‘lganda:

const city = await CityIntegration.create({
  THREE,
  quality: 'auto',
  url: 'city/city-map.json'
});
scene.add(city.group);

Har kadrda input orqali player.position.x/z o‘zgargandan keyin:
city.resolve(player.position, 0.45);
// Agar sizda sakrash/gravitatsiya bo‘lsa, ground o‘zgaruvchisini ishlating:
const ground = city.heightAt(player.position.x, player.position.z);
player.position.y = Math.max(ground, player.position.y);

Mashina uchun radiusni kuzov kengligiga qarab (masalan 1.8) bering.
Mashinaning Y qiymatini city.heightAt bilan yangilang. Ko‘prik rampalari
uchun old va orqa g‘ildirak nuqtalaridan balandlik olish tavsiya etiladi.
Har render kadrida: city.tick(deltaTime, player.position);
Tunda: city.setNight(true); quyosh yoki osmon yoritilishini ham sozlang.
Kunduz: city.setNight(false).
Minimap ma’lumotlarini city.data.roads, city.data.buildings, city.data.areas dan oling.
Yoritish va avtomatik tun/kunduz engine-5.js orqali mavjud City Drive'da tayyor.

6. BOSHQARUV
-------------
WASD yoki strelkalar: yurish/haydash; E: mashinaga chiqish/tushish;
Shift: yugurish; Space: sakrash yoki qo‘l tormozi;
Sichqoncha: kamera; N: kun/tun; T: avtomatik kun/tun rejimi; M: katta xarita.
Avtomatik rejimda T tugmasi tilga mos ON/OFF yoqadi.

7. TEST VA CHEKLOVLAR
---------------------
Terminal: node city/test-city.cjs
Terminal: node city/test-generator.cjs
Testlar 200 bino kollayderini, 79 yo‘l markazini, 3 ko‘prik o‘tish yo‘lini,
daryo va xarita chegarasini, spawn, haqiqiy Three.js instans geometriyasini
hamda tungi yoritish yangilanishini tekshiradi.
Yoritish va bino/yo‘l teksturalari procedural; haqiqiy fotogrammetriya emas.
Riverside City daraxtlari Tree.fbx modelidan almashtirildi. Model va asl barg
materiali saqlangan; po‘stloq teksturasi 1024 px ga optimallashtirilgan.
Yaqin, o‘rta, uzoq LOD darajalari: 10 468 / 2 835 / 6 uchburchak.
Uzoqdagi daraxtlar aynan shu modelning render qilingan tasviridan foydalanadi.
Riverside City: ko‘chalar ikki tomonida 3 m kenglikdagi toshli trotuar,
ko‘priklarda 2.2 m; 15 sm baland bordyur, chorrahada pasaytirilgan rampa.
Piyodalar trotuar va park yo‘laklarining markaziy marshrutlari bo‘ylab yuradi.
Street.Lighting.2.fbx — ko‘chalar: asfalt tomonga burilgan model.
Street.Lighting.1.fbx va Street.Lighting.3.fbx — barcha 14 bog‘da.
FBX tashqi teksturalari berilmaganligi sabab, metall va oq shisha materiallari
qayta tiklandi; asl geometriya saqlandi. Tunda linzalar emissive bo‘ladi,
yaqin PointLightlar joyni yoritadi. Chiroqlar instancing bilan chiziladi.
Eski xaritalar va mashinalar o‘zgartirilmagan.
Svetoforlar vizual bezak, AI mashinalari avvalgi yo‘l segmenti algoritmidan foydalanadi.
Bulut Chrome tekshiruv qurilmasida WebGL ishlamadi. Shu sabab 3D render
vizual sinovi va noutbukingizdagi FPS tasdiqlanmagan.
Three.js kutubxonasi hamda avvalgi model kreditlari index.html ichida.

8. AVTOMOBIL TARKIBI
----------------------------------
Barcha rejimlarda faqat Ford Mustang Shelby GT500 va Lamborghini Aventador faol.
Eski avtomobillar sahnada yaratilmaydi. Shaxsiy kichik JSON xaritada
joy yetishmasa trafik soni avtomatik kamayadi. Riverside City’da foydalanuvchidan
kelgan oltita GLB modelidan jami 68 ta AI avtomobil doimiy harakatlanadi:
12 van, 12 pickup, 12 sport avtomobil, 12 Terrano, 14 taksi, 6 avtobus.
Mustang va Lamborghini hamda yettita yangi boshqariladigan avtomobil — jami 77.
AI transport chorrahalarda navbat kutadi, o‘ng qatorda harakatlanadi.
city/city-traffic.js — yo‘l grafigi, harakat, to‘qnashuv va instancing.
assets/traffic/ — oltita GLB model. Uzoq avtomobillar ham simulyatsiyada
harakatlanadi; sifat rejimiga qarab faqat yaqinlari chiziladi.
Piyodalar o‘z yo‘laklarida yurishda davom etadi.
Oldingi xaritalarda Mustang va Lamborghini saqlangan.
Riverside menyusidan boshlang‘ich avtomobilni tanlash mumkin; barcha 9 avtomobil
shahar markazidagi spawn atrofidagi yo‘l chetlariga joylanadi. Yaqiniga yurib E
tugmasini bosish orqali mashinaga chiqing, WASD bilan haydang.
city/city-garage.js va assets/garage/ — 7 ta asl GLB model, mos o‘lchamlar,
6 modelda buriladigan va aylanadigan alohida g‘ildiraklar.
Humvee g‘ildiraklari bitta mesh ichida, kuzov bilan harakatlanadi.
engine-4.js: ACTIVE_VEHICLE_NAMES — faol modellar, AI_TRAFFIC_LIMIT — trafik soni.

Trafik testi: node city/test-traffic.cjs
Oltita GLB, 68 ta AI transport, ikki grafik rejim, 10 daqiqalik simulyatsiya,
ko‘priklar, to‘qnashuv namunalari va instancing matritsalari tekshirildi.

Haydovchi: city/city-driver.js — aynan o'yin qahramonining o'tirgan 3D holati, har bir avtomobil uchun alohida o'rindiq.
Sinov: node city/test-driver.cjs

To‘qnashuv: car GLB geometriyasidan 32 yo‘nalishdagi ekstremal nuqtalar
orqali kuzovning konveks konturi hisoblanadi; piyoda va avtomobil uchun
aniq kesishuv, kichik harakat qadamlari va tegish nuqtasini qidirish.
Chiroq tagligi/poyasining haqiqiy kesimi ishlatiladi (usti collision emas).
Ko‘prik: to‘siqlar yo‘lning ko‘prik deck qismi bilan bir xil chegarada.
Daryo: river.depth = 3.2 m, river.bankWidth = 3.4 m. Suv ustidan yer
tekisligi olib tashlangan, qirg‘oq qiya; suvga tushish hali bloklanadi.
Regressiya: node city/test-physics.cjs

7.2 tuzatishlari: city-quality.js — yuqori DPI tasvir sifati, FPS pasayganda
faqat dinamik soyalarni yengillashtirish; .66 m animatsiya asosidagi mashina
collider radiusi, har kadrda (AI harakatidan keyin ham) ichkariga kirishni
aniqlash va tashqariga chiqarish. Sinov: node city/test-quality.cjs va
node city/test-physics.cjs.

7.3: avtomobillarning asl oyna materiallari va atlaslari o‘zgartirilmaydi.
Asl oynasi xira bo‘lgan avtomobil ichida haydovchi tashqariga chiqib ko‘rinmaydi.
Yuruvchi NPC va avtomobillar o‘zaro collision; NPC to‘xtaydi va yo‘l ochilganda davom etadi.

7.4: AE86, Nissan 180MX va Mazda RX-7 da 1.55 soniyalik mexanik pop-up
faralar. city-popup-lights.js, test-popup.cjs. Tunda ochiladi va yoritadi,
kunda yopiladi. N yoki mobil oy tugmasi, avtomatik tun/kun bilan ishlaydi.

7.5: to‘rtta g‘ildirak hududi, yon qiyalik va haqiqiy kuzov osti geometriyasi
bo‘yicha balandlik/og‘ish. Daryo sohili, yo‘l cheti, ko‘prik rampalari va
qirralarda kuzov yer ostiga kirmasligi uchun vertikal kontakt hisoblanadi.
Piyodalar yo‘lakchasining balandligi fazoviy indeks orqali tez topiladi.
Trafik instancing saqlangan. Sinov: node city/test-grounding.cjs.

7.6: yuklangan "Traffic Light by Quaternius - lg9AKWejnF.glb" asl modeli
(city/traffic-light.glb, Quaternius) 42 ta chorrahaning 146 ta kirish yo‘lida.
Ustun va uchta rangli linza asl geometriyadan ajratilib, 4 ta instanced draw
batch bilan chiziladi. 12 s yashil, 3 s sariq, 2 s hamma yo‘nalishda qizil;
qarama-qarshi oqimlar bir guruhda. AI trafik stop chizig‘ida kutadi, o‘yinchi
avtomobilini boshqarish erkin. Sinov: node city/test-signals.cjs.

7.7: Toyota AE86 faralari haqiqiy kapotning rangli qopqog‘iga tutashgan
yaxlit, orqaga torayadigan mexanizmga almashtirildi. Yopiq holatda korpus
butunlay yashirin; ochiq holatda keng to‘g‘ri to‘rtburchak linzalar oldinga
qaraydi. 1.55 soniyalik silliq ochilish/yopilish saqlanadi. Nissan va Mazda
faralariga o‘zgarish kiritilmadi. Sinov: node city/test-popup.cjs.

7.8: AE86 faralari uchun taxminiy to‘rtburchak kesish olib tashlandi. GLB ning
asl zavod qopqoqlari — har tomondagi 8 ta rangli uchburchak — atlas va
koordinatalari bilan ajratildi. Orqa chokning haqiqiy 3D o‘qi bo‘yicha
aylanadigan ixcham faralar bevosita burilish chirog‘i ustida joylashadi.
Linza nisbati, choklar, asl kapot sirti va 1.55 s animatsiya tekshirildi.
