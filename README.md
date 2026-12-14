# PrepVocabFlow — Hazırlık Kelime Kartları

Hazırlık eğitimi alan öğrenciler için tasarlanmış olan elinizdeki vocab dokumantaslarını AI yardımıyla belirtlen formata dönüştürüp yükleyerek çalışabildiğiniz
tinder mekanizmasına (sağ-sol kaydırma algoritması) sahip olan, bilinmeyen kelimeleri tekrar eden inovaktif bir sitedir.

## Dosya Yapısı

```text
prepvocabflow/
├── index.html      # Ana HTML5 arayüz iskeleti
├── style.css       # Tema, 3D kart çevirme animasyonları ve dokunmatik swipe stilleri
├── app.js          # Aralıklı tekrar motoru, çoklu profil ve JSON birleştirme mantığı
├── words.json      # Ortak hazırlık kelime havuzu
└── README.md       # Proje açıklaması
```

## Depolama / Çerezler / Yedek

1. **Depolama ve Veri Kaybını Önleme:** Proje yüklenilen hiç bir dosyayı tutmak/yedeklemez/kaydetmez. Bu sizin sorumluluğunuzda olup işletim sistemlerinin otomatik veri silmesi gibi durumlarda sorunlarla karşılaşmamak adına ara sıra json dosyanızın tam halini indirerek kendi yedeğinizi almanız önerilir.
