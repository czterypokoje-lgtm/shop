# Katalog denetim ajanı: nasıl sürekli çalışır

Şu an var olan: `node scripts/audit-catalog.mts`. Yapay zeka kullanmaz, para harcamaz, istediğiniz an çalışır. Aşağıdaki üç adım henüz yazılmadı, sadece plan.

## 1. Her gece: dünle karşılaştır
- Script her gece çalışır ve `reports/catalog-audit.json` dosyasını dünün kopyasıyla kıyaslar.
- Sadece iki liste bildirilir: **yeni çıkan hatalar** (dün yoktu) ve **düzelen hatalar** (dün vardı, bugün yok). Böylece her sabah uzun liste okumazsınız.
- Bir ürün her yeni tedarikçi güncellemesinde bozulabilir; bu adım onu hemen yakalar.
- Çıktı: kısa bir Türkçe mesaj (ör. "12 yeni hata, 31 düzeldi, hazır ürün 124'ten 143'e çıktı").

## 2. Haftada bir: yapay zeka ile okuma (kuralların göremediği hatalar)
- Kural şunu bilemez: açıklama başka bir anahtarı anlatıyor, fotoğrafta farklı bir anahtar var, başlık ürünün olmadığı bir şeyi vaat ediyor (ör. "keyless" der ama foto klasik anahtar).
- Okuyacağı ürünler: stokta olan araç sahibi ürünleri (yaklaşık 950), ama sadece yeni ya da değişenler. İlk seferde hepsi, sonra azı.
- Sorulacak soru: "Başlık, açıklama, tuş sayısı, frekans ve fotoğraf aynı ürünü mü anlatıyor? Çelişki varsa hangisi, neden?" Cevap sabit bir formda gelir (tamam / şüpheli / yanlış + bir cümle).
- Maliyet (tahmin, fiyatı kontrol etmedim): küçük bir model ile ürün başına yaklaşık 1.500 giriş ve 150 çıkış token. 950 ürün için tam tarama kabaca 2 dolar. Haftalık sadece değişenler için birkaç sent.
- **Sadece önerir.** Hiçbir şeyi kendisi değiştirmez. Önerileri bir listeye yazar, bir insan onaylar.

## 3. İnsan nerede düzeltir: CRM ürün ayarları
Mağaza `getShopProducts` ile CRM'deki `product_overrides` tablosunu okur. Şu alanlar CRM'den değiştirilebilir:
- yayında / gizli (published)
- fiyat, alış fiyatı
- başlık, açıklama, kısa açıklama (excerpt), doğrudan cevap (direct answer)
- ana fotoğraf ve fotoğraf sırası (galeri)
- meta başlık ve meta açıklama
- stok takibi ve adet, öne çıkan

**Değiştirilemeyenler:** araç uyumu (marka, model, yıl), tuş sayısı, frekans, çip, kategori. Sohbetin yanlış ürün göstermesinin asıl sebebi uyum verisi olduğu için, bu verinin düzeltileceği bir yer şu an yok. Raporun en büyük iki sorunu (499 ürünün uyum satırı yok, 208 ürünün yılı yok) CRM'den çözülemez.

## 4. Sizin karar vermeniz gerekenler
1. **Uyum verisi nerede düzeltilsin?** CRM'ye "uyum satırları" alanı eklensin mi, yoksa tedarikçi dosyası mı düzeltilsin? Bu olmadan en büyük sorun çözülmez.
2. **Uyumu olmayan ürünler ne olsun?** Düzelene kadar sohbette gösterilmesin mi (önerim), yoksa sadece katalogda mı kalsın?
3. **Kısa açıklaması olan ürünler** (yedek parça, pil) için kısa metin yeterli mi, yoksa hepsi uzatılsın mı?
4. **Yapay zeka adımı** (2. adım) için haftalık yaklaşık birkaç dolar bütçe uygun mu?
5. **Bildirim nereye gelsin?** E-posta, WhatsApp ya da CRM'de görev olarak mı?
