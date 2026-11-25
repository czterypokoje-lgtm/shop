# E-posta pazarlama: temel (Autosleutel24 webshop + lead işi)

Tarih: 12 Kasım 2026. Basit Türkçe. Hollandaca metinler müşterinin göreceği metinlerdir; her birinin yanında Türkçesi var.
**Hiçbir e-posta gönderilmedi. Sistem kapalı.** Açmak sahibin kararıdır (bölüm 8).

## 1. Özet

1. Gönderim aracı: **Resend** (zaten kullanılıyor). Şu anki hacimde ek maliyet büyük ihtimalle **0 €**.
2. Ödeme sayfasına **işaretsiz, isteğe bağlı** bir kutu eklendi. İşaretlenirse sipariş üzerinde saklanır: kim, ne zaman, hangi metin sürümü, hangi IP.
3. Her pazarlama e-postasında **tek tıkla çıkış** bağlantısı var; giriş yok, soru yok.
4. Üç otomatik e-posta yazıldı ama **kapalı**: (a) yorum isteği, (b) yedek anahtar / pil hatırlatması, (c) fiyat soran lead'e kısa takip.
5. "Bugün kime ne giderdi?" listesini gösteren bir **deneme betiği** var; ağa bağlanmaz, göndermez.
6. 63 otomatik kontrol geçiyor (izin asla varsayılan "evet" değil, çıkan kişi asla seçilmez, link taklit edilemez, her durdurma koşulu, şalter kapalıyken gönderim yok).
7. Sahibin çalıştırması gereken SQL dosyası: `supabase/0081_marketing_consent.sql`.

## 2. Hangi araç? (öneri: Resend)

Resend'in bugünkü belgelerinden (resend.com/pricing ve docs, 12 Kas 2026 okundu):

| | Resend (şimdiki) | MailerLite (gerçekçi alternatif) |
|---|---|---|
| Ücretsiz | 3.000 e-posta/ay, **günde en fazla 100** (işlem e-postası) | 250 aboneye kadar, 2.500 e-posta/ay, 3 otomasyon |
| İlk ücretli | Pro 20 $/ay: 50.000 e-posta, günlük sınır yok | Comfort ~12 $/ay'dan başlar (1.000 aboneye kadar 10.000 e-posta) |
| Pazarlama (bülten) | "Broadcasts": kişi sayısına göre; 1.000 kişiye kadar ücretsiz, Pro 40 $/ay = 5.000 kişi. Çıkış sayfasını kendisi yönetir (`{{{RESEND_UNSUBSCRIBE_URL}}}`) | Formlar, bülten, otomasyon editörü hazır |
| Geri dönen / spam şikâyeti | Kalıcı geri dönen ve şikâyet eden adresleri **otomatik baskılar**; webhook ile bize de bildirir | Var |
| Veri yeri | Gönderim AB'den yapılabilir (İrlanda), ama **hesap verisi ABD'de** saklanır | Veri AB'de |
| Bizim sisteme bağlantı | Zaten bağlı (`src/lib/email.ts`). İzin ve çıkış listesi bizim Supabase'de, CRM ile ortak | İzin ve çıkışları iki yönlü eşitlemek gerekir; ikinci firma, ikinci veri işleme sözleşmesi |

**Öneri: Resend.** Neden: zaten kurulu, tek anahtar; otomatik e-postalar bizim veriden (teslim tarihi, yorum var mı, tekrar aldı mı) çıkıyor, bunu MailerLite'a taşımak her gün veri eşitlemek demek. İzin ve çıkış listesi CRM ile aynı veritabanında kalır.

**Maliyet tahmini (V = varsayım):** Webshop'ta haftada ~2 teslimat (V, rehber 11). Üç akış birlikte ayda en fazla 10-30 pazarlama e-postası, sipariş başına ~3 işlem e-postası. Bu, Resend'in ücretsiz sınırının (3.000/ay, 100/gün) çok altında. Hangi Resend planında olduğunuzu görmedim (hesaba girmedim). Günde 100'ü geçerseniz Pro 20 $/ay gerekir. Bülten (herkese aynı anda) isterseniz: 1.000 kişiye kadar ücretsiz.

Not: Resend'in kendi "Broadcasts" ürününü şimdilik kullanmıyoruz; üç akış normal gönderim API'si ile, kendi çıkış bağlantımız ve tek tık çıkış başlıklarıyla (`List-Unsubscribe`, RFC 8058) gider. Resend'in bu kullanım için ayrı bir kuralı olup olmadığını doğrulamadım.

## 3. Ödeme sayfasındaki kutu

Kutu boş başlar, zorunlu değildir. Metin (sürüm `shop-checkout-v1`):

| Hollandaca (müşteri görür) | Türkçe |
|---|---|
| Ja, mail mij af en toe over mijn sleutel: een herinnering voor een reservesleutel of een nieuwe batterij, en een vraag om een review. Afmelden kan altijd met één klik. | Evet, bana ara sıra anahtarımla ilgili e-posta gönderin: yedek anahtar veya yeni pil hatırlatması ve bir yorum isteği. Tek tıkla her zaman çıkabilirim. |

Ne saklanır (siparişte): `consent_marketing` (evet/hayır), `consent_at` (zaman), `consent_text_version` (metin sürümü), `consent_ip`. CRM'in lead'ler için tuttuğu dört alanla aynı isimler.
Metni değiştirirseniz sürüm numarası da değişmeli (`src/lib/marketing/consent.ts`): kanıt "bu kişi bu kelimelere evet dedi"dir.

Tarayıcıda baktım (masaüstü 1280 px ve telefon 375 px): kutu adres alanlarının altında, şartlar metninin üstünde; telefonda yana kayma yok; metne dokununca kutu işaretleniyor; işaretsizse sunucuya `false`, işaretliyse `true` gidiyor.

### Gizlilik sayfası (yeni bölüm 3a, koda eklendi)

| Hollandaca | Türkçe |
|---|---|
| **3a. E-mail met uw toestemming.** Alleen als u daarvoor zelf het vakje aanvinkt (bij uw bestelling of bij een prijsaanvraag), mailen wij u af en toe over uw sleutel: een vraag om een review, een herinnering voor een reservesleutel, een tip over de batterij of een korte vraag over uw prijsaanvraag. | **3a. İzninizle e-posta.** Yalnızca kutuyu kendiniz işaretlerseniz (siparişte veya fiyat talebinde), size ara sıra anahtarınız hakkında e-posta göndeririz: yorum isteği, yedek anahtar hatırlatması, pil ipucu veya fiyat talebinizle ilgili kısa bir soru. |
| Wij bewaren wanneer u toestemming gaf, met welke tekst en vanaf welk IP-adres, zodat wij kunnen aantonen dat u daarmee instemde. | İzni ne zaman, hangi metinle ve hangi IP adresinden verdiğinizi saklarız; böylece onay verdiğinizi kanıtlayabiliriz. |
| Afmelden kan altijd met één klik via de link onderaan elke e-mail, zonder in te loggen. | Her e-postanın altındaki bağlantıyla, giriş yapmadan, tek tıkla her zaman çıkabilirsiniz. |
| Daarna sturen wij u geen marketingmail meer; uw e-mailadres blijft alleen op onze afmeldlijst staan, zodat dat zo blijft. | Ondan sonra size pazarlama e-postası göndermeyiz; adresiniz yalnızca çıkış listemizde kalır, böylece bu böyle kalır. |
| E-mails over uw bestelling zelf (bevestiging, verzending) ontvangt u altijd. | Siparişinizle ilgili e-postaları (onay, kargo) her zaman alırsınız. |

## 4. Üç e-posta (kapalı, onayınızı bekliyor)

Hepsinde ortak kurallar:
- **Sadece izin verenlere.** Eski webshop müşterilerine gitmez (bölüm 7).
- **Çıkan, spam diye işaretleyen veya adresi geri dönen** kişi hiçbir akıştan bir daha seçilmez.
- Her akış her sipariş/lead için **en fazla bir kez**.
- Aynı adrese **14 günde en fazla bir** pazarlama e-postası.
- **Günde en fazla 25** (rehberdeki sınır).
- Çıkış bağlantısı üretilemezse (gizli anahtar yoksa) **hiç gönderilmez**.
- İlk açılışta eski yığına gitmez: her akışın bir "geç kalma penceresi" var (aşağıda).
- **Fiyat, indirim, süre, garanti yok.** "Memnun olan da olmayan da" diye herkese sorulur (Google ve ACM seçici istemeyi yasaklıyor).

Her e-postanın altı (alt bilgi):

| Hollandaca | Türkçe |
|---|---|
| U ontvangt deze e-mail omdat u bij uw bestelling AS24-… heeft aangegeven dat wij u hierover mogen mailen. | Bu e-postayı, AS24-… siparişinizde size bu konuda e-posta gönderebileceğimizi belirttiğiniz için alıyorsunuz. |
| (lead için) U ontvangt deze e-mail omdat u bij uw aanvraag heeft aangegeven dat wij u mogen mailen. | Bu e-postayı, talebinizde size e-posta gönderebileceğimizi belirttiğiniz için alıyorsunuz. |
| Afmelden met één klik: [link] | Tek tıkla çık: [bağlantı] |
| CarKey24, Kapelstraat 9c, 1404 HT Bussum · KvK 42155437 · info@autosleutel24.nl · 06 11 75 12 31 | (şirket kimliği, adres, KvK, iletişim; çeviri gerekmez) |

### (a) Yorum isteği — `review_request`

- **Kime:** ödenmiş, kargolanmış, kutuyu işaretlemiş webshop müşterisi.
- **Ne zaman:** teslimden 6 gün sonra; teslim tarihi yoksa kargodan 8 gün sonra (rehber 11: 5-7 gün, V). 10 gün içinde gönderilemezse bırakılır.
- **Durur:** bu siparişe zaten yorum yazdı · çıktı · spam şikâyeti · adres geri döndü · iade istedi / para iadesi / iptal · izin yok · zaten gönderildi.
- Not: kargo e-postasında zaten yorum bağlantısı var; bu e-posta ikinci ve son istektir. Bağlantı sitedeki ürün yorum sayfasıdır (Google değil, karar 4).

| Hollandaca | Türkçe |
|---|---|
| **Onderwerp:** Hoe bevalt uw bestelling AS24-…? | **Konu:** AS24-… siparişinizden memnun musunuz? |
| Beste [voornaam], | Sayın [ad], |
| Een paar dagen geleden heeft u uw bestelling AS24-… ontvangen. Bent u tevreden, of juist niet? Wij horen het graag. Een korte, eerlijke review helpt andere automobilisten de juiste sleutel te kiezen. | Birkaç gün önce AS24-… siparişinizi teslim aldınız. Memnun musunuz, yoksa tam tersi mi? Duymak isteriz. Kısa ve dürüst bir yorum, diğer sürücülerin doğru anahtarı seçmesine yardımcı olur. |
| Review schrijven: [link] | Yorum yazın: [bağlantı] |
| Werkt er iets niet zoals verwacht? Antwoord dan op deze e-mail, dan kijken wij met u mee. | Bir şey beklendiği gibi çalışmıyor mu? Bu e-postayı yanıtlayın, birlikte bakalım. |
| Met vriendelijke groet, Autosleutel24 | Saygılarımızla, Autosleutel24 |

### (b1) Yedek anahtar hatırlatması — `spare_key`

- **Kime:** araba anahtarı/kumanda almış (kategori: afstandsbedieningen, transpondersleutels, smart-keys, universal-remotes, sleutels-zonder-chip, motorsleutels), kutuyu işaretlemiş müşteri.
- **Ne zaman:** ürün geldikten 30 gün sonra (rehber 4.1, V). 14 gün pencere.
- **Durur:** o siparişten sonra yeniden aldı · çıktı · şikâyet · geri dönen adres · iade/para iadesi · izin yok · zaten gönderildi.

| Hollandaca | Türkçe |
|---|---|
| **Onderwerp:** Heeft u al een reservesleutel? | **Konu:** Yedek anahtarınız var mı? |
| Beste [voornaam], | Sayın [ad], |
| Vorige maand kocht u bij ons: [product]. Wij hopen dat alles naar wens werkt. | Geçen ay bizden şunu aldınız: [ürün]. Her şeyin istediğiniz gibi çalıştığını umuyoruz. |
| Veel automobilisten hebben maar één sleutel. Wilt u weten wat een reservesleutel voor uw auto kost? Antwoord op deze e-mail met uw kenteken, dan sturen wij u een prijs. | Birçok sürücünün yalnızca tek anahtarı var. Arabanız için yedek anahtarın ne kadar tuttuğunu öğrenmek ister misiniz? Plakanızla bu e-postayı yanıtlayın, size bir fiyat gönderelim. |
| Heeft u al een reservesleutel? Dan hoeft u niets te doen. | Zaten yedek anahtarınız var mı? O zaman bir şey yapmanıza gerek yok. |
| Met vriendelijke groet, Autosleutel24 | Saygılarımızla, Autosleutel24 |

### (b2) Pil ipucu — `battery`

- **Kime:** anahtar kasası (behuizing) almış, kutuyu işaretlemiş müşteri (eski elektronik ve genelde eski pil yeni kasaya geçer).
- **Ne zaman:** ürün geldikten 330 gün sonra (~11 ay, rehber 4.2; pil ömrü doğrulanmadı, V). 30 gün pencere.
- **Durur:** b1 ile aynı.

| Hollandaca | Türkçe |
|---|---|
| **Onderwerp:** Tip: de batterij van uw autosleutel | **Konu:** İpucu: araba anahtarınızın pili |
| Beste [voornaam], | Sayın [ad], |
| Bijna een jaar geleden kocht u bij ons: [product]. Een korte tip: werkt de afstandsbediening minder goed, of moet u dichter bij de auto staan, laat dan de batterij controleren. | Yaklaşık bir yıl önce bizden şunu aldınız: [ürün]. Kısa bir ipucu: kumanda eskisi kadar iyi çalışmıyorsa ya da arabaya daha yakın durmanız gerekiyorsa, pili kontrol ettirin. |
| Weet u niet welke batterij in uw sleutel past? Antwoord op deze e-mail met het merk en model van uw auto, dan zoeken wij het voor u op. | Anahtarınıza hangi pilin uyduğunu bilmiyor musunuz? Arabanızın marka ve modeliyle bu e-postayı yanıtlayın, sizin için bakalım. |
| Met vriendelijke groet, Autosleutel24 | Saygılarımızla, Autosleutel24 |

### (c) Fiyat soran lead'e takip — `lead_followup`

- **Kime:** CRM'de e-postası olan ve pazarlama izni (`consent_marketing = true`) veren lead.
- **Ne zaman:** talepten 2 gün sonra, bir kez (rehber 05, bölüm 1.2). 5 gün pencere.
- **Durur:** iş oldu (`sold`) · reddedildi / kopya · geri çekildi · talepten sonra webshop'tan aldı · çıktı · şikâyet · izin yok · zaten gönderildi.
- **Önemli:** Bugün CRM'deki hiçbir lead'in izni yok. Servis sitesindeki formlar `consentMarketing` göndermiyor (CRM kodunda kontrol ettim), yani bu akış şu an **kimseyi seçmez**. Önce CRM formuna da işaretsiz bir kutu gerekir (CRM deposunda ayrı bir iş; ben dokunmadım).

| Hollandaca | Türkçe |
|---|---|
| **Onderwerp:** Uw vraag over de sleutel van uw [merk model] | **Konu:** [marka model] anahtarınızla ilgili sorunuz |
| Beste [voornaam], | Sayın [ad], |
| U vroeg ons onlangs om een prijs voor de sleutel van uw [merk model]. Heeft u nog een vraag, bijvoorbeeld over wat er bij de prijs inbegrepen is? Antwoord gerust op deze e-mail of bel ons op 06 11 75 12 31. | Kısa süre önce [marka model] aracınızın anahtarı için bizden fiyat istediniz. Hâlâ bir sorunuz var mı, örneğin fiyata nelerin dahil olduğu gibi? Bu e-postayı rahatça yanıtlayın veya bizi 06 11 75 12 31'den arayın. |
| Is het al geregeld? Dan hoeft u niets te doen. | Zaten hallettiniz mi? O zaman bir şey yapmanıza gerek yok. |
| Met vriendelijke groet, Autosleutel24 | Saygılarımızla, Autosleutel24 |

### 4.4 Yarım kalan ödeme (`abandoned_checkout`) — 25 Kasım 2026'da eklendi

Ne zaman: sipariş satırı oluşmuş (müşteri ödeme sayfasında bilgilerini girip "Bestellen en betalen"e basmış, kutuyu işaretlemiş) ama ödeme gelmemiş; **2 saat** sonra, en geç 3 gün içinde, **bir kez**. Durum `pending` veya `cancelled` (Mollie'de iptal/süresi dolmuş) ise gider; sonradan aynı adresle ödenmiş bir sipariş varsa gitmez (`bought_again`).

Hukuk: Thuiswinkel.org'a göre yarım kalan sepet e-postası **doğrudan pazarlamadır** ve önceden izin ister; satın alma olmadığı için "mevcut müşteri" istisnası geçerli değildir. Bu yüzden sadece kutuyu işaretleyenlere gider. İndirim yok, fiyat yok.

Bağlantı: `/bestelling/<id>/<imza>/hervatten` sepeti geri yükler ve ödeme sayfasına götürür; ödeme yapılmışsa bunu söyler.

| Hollandaca | Türkçe |
|---|---|
| Uw bestelling AS24-… staat nog klaar | AS24-… siparişiniz hâlâ hazır bekliyor |
| U heeft een bestelling bij ons klaargezet, maar de betaling is niet afgerond. … Uw artikelen staan nog voor u klaar | Bizde bir sipariş hazırladınız ama ödeme tamamlanmadı. … Ürünleriniz sizin için hazır bekliyor |
| Bestelling afronden: … | Siparişi tamamla: … |
| Twijfelt u of dit de juiste sleutel is? Antwoord op deze e-mail met uw kenteken en een foto van uw huidige sleutel | Doğru anahtar olduğundan emin değil misiniz? Plakanız ve mevcut anahtarınızın fotoğrafıyla bu e-postayı yanıtlayın |
| Heeft u de bestelling inmiddels elders geregeld, of wilt u hem niet meer? Dan hoeft u niets te doen; er is niets afgeschreven. | Başka yerden hallettiyseniz ya da artık istemiyorsanız bir şey yapmanız gerekmez; hiçbir ücret çekilmedi. |

Zamanlama notu: kaynaklar ilk e-postanın **1 saat içinde** gitmesinin 24 saate göre 2-3 kat daha fazla sipariş kurtardığını söylüyor. Şu anki cron günde bir kez (Vercel Hobby planı daha sık izin vermiyor). Pro plana geçilirse `vercel.json`'daki cron saatlik yapılmalı (`15 * * * *`) — başka değişiklik gerekmez; akış zaten saatlik çalışmaya göre yazıldı.

### 4.5 Anahtar yardımı (`program_help`) — 25 Kasım 2026'da eklendi

Ne zaman: anahtar veya kasa **hizmetsiz** (alleen product) alınmışsa, teslimattan **3 gün** sonra, 7 gün içinde, bir kez. Biz frezeledik/programladıysak gitmez (`has_service`). 14 günlük aralık kuralını **beklemez ve başlatmaz**: 3. günde yardım, 6. günde yorum isteği ikisi de gider.

Neden: kutudan çıkan anahtar arabayı çalıştırmaz, programlanması gerekir; kasa için eski elektroniğin aktarılması gerekir. "Çalışmıyor" iadeleri ve WhatsApp şikâyetleri bu e-postayla azalır; kaynaklar satış sonrası eğitim e-postasının %40-45 açılma oranıyla iadeleri düşürdüğünü ve tekrar alımı artırdığını söylüyor. İndirim yok, fiyat yok; bağlantı `/advies/autosleutel-inleren-programmeren` (anahtar) veya `/advies/sleutelbehuizing-vervangen` (kasa).

| Hollandaca | Türkçe |
|---|---|
| Is uw sleutel al ingeleerd? | Anahtarınız programlandı mı? |
| Een sleutel uit de doos opent vaak al de deur, maar de auto start pas als de transponder op uw auto is ingeleerd. | Kutudan çıkan anahtar çoğu zaman kapıyı açar ama araba, transponder aracınıza tanıtılınca çalışır. |
| Komt u er niet uit? Stuur een WhatsApp met een foto, dan kijken wij mee. | Çözemediniz mi? Fotoğrafla WhatsApp gönderin, birlikte bakalım. |
| Werkt alles al? Dan hoeft u niets te doen. | Her şey çalışıyor mu? O zaman bir şey yapmanız gerekmez. |

**Eklenmeyenler ve nedeni:** geri kazanım (win-back) e-postası — kaynaklarda alıcı başına gelir en düşük akış ve indirimsiz zayıf; 30. gün yedek anahtar ve 11. ay pil e-postaları zaten bu işi görüyor. Gezinme terki (browse abandonment) — e-posta adresini ancak ödeme sayfasında öğreniyoruz, mümkün değil. Hoş geldin serisi — hesap/bülten kaydı yok, ilk temas zaten sipariş onayı.

## 5. Tek tıkla çıkış

- Bağlantı: `/afmelden/<kayıt>/<imza>`. Bağlantıda e-posta adresi yok; imza, kaydın üzerindeki adrese bağlı. Başka bir adres için kullanılamaz, gizli anahtar olmadan üretilemez.
- Sayfa açılınca çıkışı kendisi yapar (tek tık = e-postadaki tık). Bunu sayfa çizilirken değil, ayrı bir POST ile yapar: e-posta tarayıcı programları bağlantıyı "kontrol" için açarsa kimse yanlışlıkla çıkmaz.
- Gmail / Apple Mail'in kendi "Abonelikten çık" düğmesi de çalışır (`List-Unsubscribe` + `List-Unsubscribe-Post` başlıkları).
- Çıkınca: adres çıkış listesine (`marketing_suppressions`) yazılır, o adresin tüm siparişlerinde ve lead'lerinde izin "hayır" olur.
- Çıkış listesi kalıcıdır; tekrar sipariş verip kutuyu işaretlemek onu kaldırmaz (başkası birinin adresini yazabilir). Kaldırmak ofisin elle yapacağı bir iştir.

Sayfadaki metinler:

| Hollandaca | Türkçe |
|---|---|
| Een moment, wij melden u af… | Bir saniye, aboneliğinizi iptal ediyoruz… |
| **U bent afgemeld.** Wij sturen [a***@…] geen e-mails meer over reservesleutels, batterijen of reviews. E-mails over een bestelling zelf, zoals de bevestiging en de verzending, ontvangt u wel gewoon. | **Aboneliğiniz iptal edildi.** [a***@…] adresine artık yedek anahtar, pil veya yorum hakkında e-posta göndermiyoruz. Bir siparişle ilgili e-postaları (onay, kargo) yine normal alırsınız. |
| **Uw afmelding is niet goed opgeslagen.** Excuses, er ging bij ons iets mis. Stuur een e-mail naar info@autosleutel24.nl, dan melden wij u direct af. | **Çıkışınız düzgün kaydedilemedi.** Özür dileriz, bizde bir hata oldu. info@autosleutel24.nl adresine yazın, sizi hemen çıkaralım. |
| **Deze afmeldlink werkt niet.** De link is niet compleet of niet meer geldig. Wilt u zich afmelden? Stuur een e-mail naar info@autosleutel24.nl, dan regelen wij het direct. | **Bu çıkış bağlantısı çalışmıyor.** Bağlantı eksik veya artık geçerli değil. Çıkmak mı istiyorsunuz? info@autosleutel24.nl adresine yazın, hemen halledelim. |

## 6. Gönderimden önce görmek: deneme betiği

```
node scripts/marketing-dry-run.mts            # örnek veri (scripts/fixtures/marketing-snapshot.json)
node scripts/marketing-dry-run.mts --mails    # gidecek e-postaların tam metni
node scripts/marketing-dry-run.mts --input /bir/yer/export.json   # gerçek veri
```

Örnek veride sonuç: 5 kişiye gider (2 yorum, 1 lead, 1 yedek anahtar, 1 pil), 11 kişi durdurulur, her birinin nedeni yazılı.

Gerçek veriyle denemek için (SQL dosyası çalıştıktan sonra) Supabase SQL editöründe şu **sadece okuyan** sorguyu çalıştırın, sonucu bir dosyaya kaydedin (depoya koymayın: içinde müşteri verisi var):

```sql
select json_build_object(
  'now', now(),
  'orders', (select coalesce(json_agg(o), '[]') from (select id, order_number, status, email, name, items, created_at, paid_at, shipped_at, delivered_at, return_requested_at, refunded_at, consent_marketing, consent_at from orders where created_at > now() - interval '400 days') o),
  'leads', (select coalesce(json_agg(l), '[]') from (select id, created_at, name, email, brand, model, status, quoted_price, retracted_at, consent_marketing, consent_at from leads where created_at > now() - interval '30 days' and email is not null) l),
  'reviewedOrderIds', (select coalesce(json_agg(distinct order_id), '[]') from product_reviews),
  'suppressions', (select coalesce(json_agg(s), '[]') from marketing_suppressions s),
  'sends', (select coalesce(json_agg(m), '[]') from marketing_sends m)
);
```

Sunucuda aynı plan: `GET /api/marketing/run?dry=1` (`Authorization: Bearer <CRON_SECRET>` ile); adresler maskeli döner.

## 7. Hukuk (sizin kararınız gereken yerler işaretli)

- Telecommunicatiewet **madde 11.7 lid 1** (15-08-2026'dan beri geçerli metin, wetten.overheid.nl'den okundu): ticari e-posta için **önceden izin** gerekir ve gönderen bunu **kanıtlayabilmelidir**. Bu yüzden zaman, metin sürümü ve IP saklanıyor.
- **Lid 4, mevcut müşteri istisnası:** kendi benzer ürünleriniz için izinsiz e-posta olabilir, ama ancak adres **toplanırken** ücretsiz ve kolay itiraz imkânı verildiyse **ve** her e-postada verilirse. Eski ödeme sayfası böyle bir imkân vermedi; bu yüzden **eski müşterilere bu istisnayla e-posta göndermiyoruz**. (Hukuki yorum: KARAR 2.)
- İzin "özgür, belirli, önceden işaretlenmemiş" olmalı (AVG). Kutu boş başlıyor, zorunlu değil, siparişe engel değil. AP ve ACM sayfaları bu oturumda açılmadı (403/404); bu nokta AVG genel kuralından, sayfadan doğrulanmadı.
- **Yorum isteği "reklam" mı?** Net değil (rehber 11 de aynı şeyi söylüyor). Güvenli yol seçildi: yorum isteği de sadece izin verenlere. (KARAR 3.)
- **Facebook / Instagram hedef kitlesi:** Mevcut kutu metni Facebook'tan söz etmiyor. Bu izinle Facebook'a liste yüklenmemeli; isterseniz metin değişmeli (yeni sürüm). (KARAR 6.)

## 8. Açmak için adımlar (sadece sahibin onayıyla)

1. `supabase/0081_marketing_consent.sql` dosyasını Supabase SQL editöründe çalıştırın (iki kez çalıştırmak da güvenli; hiçbir şey silmez).
2. Vercel ortam değişkenleri: `MARKETING_LINK_SECRET` (uzun rastgele metin), `CRON_SECRET`. Henüz `MARKETING_MAIL_ENABLED` koymayın.
3. Deneme: `/api/marketing/run?dry=1` veya yukarıdaki dışa aktarma + deneme betiği. Listeye bakın.
4. Resend → Webhooks: `/api/marketing/resend-webhook`, olaylar `email.bounced` ve `email.complained`; imza anahtarı `RESEND_WEBHOOK_SECRET`.
5. Cron **artık `vercel.json`'da** (her gün 08:15 UTC, `/api/marketing/run`). Şalter kapalıyken sadece plan yapar, göndermez. Açmak: `MARKETING_MAIL_ENABLED=true` ve `MARKETING_FLOWS=abandoned_checkout,program_help,review_request` (ilk hafta bu üçü; sonra `spare_key,battery,lead_followup` eklenir).

## 9. Kod nerede

- `src/lib/marketing/consent.ts` kutu metni ve sürümü · `flows.ts` üç akış, kurallar, e-posta metinleri · `runner.ts` tek gönderim yolu (şalter) · `unsubscribeToken.ts` imzalı bağlantı · `svix.ts` Resend webhook imzası · `store.ts` veritabanı
- `src/app/afmelden/…` çıkış sayfası · `src/app/api/afmelden/…` tek tık çıkış · `src/app/api/marketing/run` günlük çalışma (zamanlanmadı) · `src/app/api/marketing/resend-webhook`
- `scripts/check-marketing.mts` 63 kontrol · `scripts/marketing-dry-run.mts` deneme · `scripts/fixtures/marketing-snapshot.json` örnek veri (sahte, example.com)

## 10. Sahibin kararları

1. **Araç:** Resend (öneri) mi, MailerLite mi?
2. **Eski müşteriler:** "mevcut müşteri" istisnasıyla izinsiz e-posta **göndermemek** (öneri). Hukuki risk ve yorum sizin.
3. **Yorum isteği:** sadece izin verenlere mi (öneri, şu anki kod), yoksa reklam sayılmadığına karar verirseniz tüm müşterilere mi?
4. **Yorum bağlantısı:** sitedeki ürün yorum sayfası mı (şimdiki), Google İşletme yorum bağlantısı mı?
5. **Metin onayı:** kutu metni, gizlilik paragrafı, 4 e-posta, çıkış sayfası metinleri (yukarıda, Türkçesiyle).
6. **Facebook/Instagram kitlesi** istiyor musunuz? Evetse kutu metni bunu açıkça söylemeli (yeni sürüm).
7. **Zamanlama:** yorum 6 gün, yedek anahtar 30 gün, pil 330 gün, lead takibi 2 gün; günde 25, adres başına 14 günde 1. Uygun mu?
8. **CRM servis formu:** lead takibi için oraya da işaretsiz izin kutusu eklensin mi? (CRM deposunda ayrı iş.)
9. **SQL:** `supabase/0081_marketing_consent.sql` dosyasını siz çalıştırırsınız.
10. **Push ve pull request** için onay.

## 11. Doğrulanmadı

- Gerçek veriyle deneme yapılmadı (veritabanı erişimim yok); sadece sahte örnek veriyle.
- "U bent afgemeld" (başarılı çıkış) ekranı tarayıcıda görülmedi (yerelde veritabanı yok); aynı kod sahte veritabanıyla kontrollerde test edildi. Tarayıcıda görülen: geçersiz bağlantı ekranı ve sayfanın kendiliğinden POST yapması.
- Resend'in kalıcı/geçici geri dönme (`bounce.type`) alan adı belgede görülmedi; tip yazmıyorsa kalıcı sayılıyor.
- Resend'in normal gönderim API'sini pazarlama e-postası için kullanmaya özel bir kuralı var mı: okunmadı.
- AP ve ACM sayfaları açılmadı; izin kuralları kanun metninden (11.7) ve genel AVG bilgisinden.
- Hollanda'da yorum isteğinin reklam sayılıp sayılmadığı: hukuk danışmanı onayı yok.
- Sipariş sayısı ve dolayısıyla maliyet: varsayım (haftada ~2 teslimat).
