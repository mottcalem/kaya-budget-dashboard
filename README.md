# Kaya Hotels – Media Budget Control

Google Ads, Meta Ads, Yandex Ads ve Expedia aylık raporlarını tarayıcı içinde okuyarak bütçe pacing ve ay sonu harcama tahmini oluşturan kişisel dashboard.

## Gereksinimler

- Visual Studio Code
- Node.js 22 veya daha yeni bir sürüm
- İlk kurulum sırasında internet bağlantısı

## İlk kurulum

1. ZIP dosyasını bir klasöre çıkarın.
2. Çıkan `kaya-media-budget-dashboard` klasörünü VS Code ile açın.
3. VS Code içinden **Terminal → New Terminal** seçin.
4. Terminalde `npm install` çalıştırın.
5. Kurulum tamamlanınca `npm run dev` çalıştırın.
6. Terminalde gösterilen `http://localhost:3000` adresini tarayıcıda açın.

## Sonraki kullanımlar

Klasörü VS Code ile açıp terminalde yalnızca `npm run dev` çalıştırmanız yeterlidir.

Dashboard'u kapatmak için terminalde `Control + C` tuşlarına basın.

## Rapor kullanımı

- Raporları ayın 1'inden rapor gününe kadar olan tarih aralığıyla indirin.
- Google, Meta, Yandex ve Expedia Excel dosyalarını **Raporları yükle** alanından seçin.
- Expedia bütçesi USD olarak ayrı takip edilir.
- Excel dosyalarının kendisi sunucuya gönderilmez veya proje klasörüne kopyalanmaz.
- Hesaplanan özetler yalnızca kullandığınız tarayıcının yerel hafızasında saklanır.

## Üretim kontrolü

Projede değişiklik yaptıktan sonra doğrulamak için `npm run build` çalıştırabilirsiniz.
