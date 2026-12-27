# المصادر والتراخيص

| المادة | الاستعمال | الترخيص |
| --- | --- | --- |
| IBM Plex Sans Arabic وIBM Plex Sans | نصوص الواجهة | SIL OFL 1.1 |
| Aref Ruqaa | اسم ميزان وأسماء المقامات | SIL OFL 1.1 |
| Reem Kufi | عناوين الصفحات والأقسام | SIL OFL 1.1 |
| Bravura | علامات النوطة | SIL OFL 1.1 |
| MediaPipe Hands | تتبع اليدين في الفيديو | Apache 2.0 |
| PDF.js | فتح ملفات PDF | Apache 2.0 |
| Preact وfflate وCapacitor | الواجهة، وفك الضغط، وتطبيق iOS | MIT |
| Anthropic SDK | اتصال الخادم بـ Claude | Apache 2.0 |
| بيانو Steinway B من مكتبة Versilian Community Sample Library | صوت البيانو: 29 نغمة مسجَّلة | CC0 1.0، أي متاحة للجميع |
| FreePats World Percussion، تسجيل Xavimart وGonzalo وRoberto، [المصدر](https://github.com/freepats/world-percussion) | الدربوكة، وتحت الدهلة والقلّال والتعريجة، والخشخيشة، وبعض الكف | CC0 1.0 |
| Versilian Community Sample Library، [المصدر](https://github.com/sgossner/VCSL) | الدف، والطبل الكبير، والنغارات، والصاجات، والقراقب، والكف، وصنوج الرق، وضربات خفيفة للدربوكة | CC0 1.0 |
| riq_rhythm-1.flac، عزف وتسجيل musicbrain، [المصدر](https://freesound.org/s/394882/) | الرق والطار | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Doumbek African Drum، عزف وتسجيل pjcohen، [ضربة منه](https://freesound.org/s/413805/) و[المجموعة](https://freesound.org/people/pjcohen/packs/23315/) | قاع الدهلة وصفعتها | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| bendir_basicStrokes.wav، نشره barisbozkurt لمشروع CompMusic، والعازف Eren Ergen، [المصدر](https://freesound.org/s/140291/) | البندير | CC0 1.0 |

في ملفات الاختبار وحدها صورة عود واحدة، `test/e2e/fixtures/oud-met.jpg`: عود صنعه مانول، متحف المتروبوليتان للفنون في نيويورك، وصورته متاحة للجميع (CC0). لا تدخل في التطبيق.

## ما تغيّر في تسجيلات الطبول

قُصّت كل ضربة عند بدايتها، وغُيّرت سرعتها لتبلغ طبقة الآلة في التخت، وضُبط لونها وعلوّها، ومُزج بعضها ببعض، وضُغط حجمها في ملف واحد. الخطوات كلها في `tools/drums.py`. رخص الصفحات الثلاث على Freesound قُرئت من الموقع نفسه في 27 ديسمبر 2026. التنزيل من هناك يحتاج إلى حساب، فأُخذت ضربات هذه التسجيلات الثلاثة مقصوصة من مشروع مفتوح ينقلها بأسماء أصحابها، nigun-studio، ورخصته MIT.

## ما لا تسجيل فيه لأحد

صوت العود والمترونوم مولَّد بالحساب داخل المحرك. من يسجّل صوت عوده في صفحة «عودي» يسمع تسجيله هو، ويبقى على جهازه. الأيقونة وصور العود والجدار صُنعت لهذا التطبيق من مجسّم ثلاثي الأبعاد، مصدره كله في `tools/oud3d`.

النصوص الكاملة في `static/licenses/`، وتُنسخ مع التطبيق في كل بناء.
