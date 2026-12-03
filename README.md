# videopop — wersja testowa

Statyczna strona testowa widżetu **videopop** (okrągły bąbelek z wideo → pop-up 9:16 z przyciskami i kodem rabatowym) na fikcyjnym sklepie **Alba Studio**. Same pliki statyczne, ścieżki względne, bez kroku budowania — gotowe do wrzucenia na GitHub Pages.

## Zawartość

| Plik | Co to jest |
|---|---|
| `w.js` | Widżet (vanilla JS, bez zależności, Shadow DOM, sam wstrzykuje style) |
| `config.json` | Przykładowa konfiguracja (3 wideo + wykluczenie koszyka) |
| `index.html` | Strona główna — bąbelek „Powitanie”, czarna ramka, kod START20 |
| `produkt.html` | Sweter Alba, 489 zł — bąbelek „Sweter Alba”, bez ramki, bez kodu |
| `kolekcja.html` | Kolekcja — brak pasującego wideo, brak bąbelka |
| `koszyk.html` | Koszyk — wykluczony, brak bąbelka (pokazuje dodany produkt i kod z linku) |
| `test.html` | Plac testowy: ustawienia na żywo + lista kontrolna testów |
| `site.css` | Wygląd sklepu testowego |
| `media/demo.mp4`, `media/demo.jpg` | Wideo demo 720×1280, 12 s, H.264 + cicha ścieżka AAC; plakat |
| `media/sweter.jpg`, `media/look.jpg` | Zdjęcia do sklepu |
| `.nojekyll` | Wyłącza Jekylla na GitHub Pages |

## Publikacja na GitHub Pages

1. Utwórz repozytorium (np. `videopop-test`) i wrzuć **zawartość** tego folderu do głównego katalogu repo.
2. Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`.
3. Strona będzie pod `https://<użytkownik>.github.io/videopop-test/`.

Widżet sam wykrywa podkatalog (`basePath: "auto"` = folder, z którego wczytano `w.js`), więc reguła `exact "/"` działa zarówno na `/`, jak i na `/videopop-test/`.

Lokalnie: `python3 -m http.server` w tym folderze i otwórz `http://localhost:8000/`. (Otwieranie plików przez `file://` nie zadziała — przeglądarka zablokuje wczytanie `config.json`.)

## Osadzanie na stronie

```html
<script src="w.js" data-config="config.json" defer></script>
```

- `data-config` — ścieżka do konfiguracji, **względna wobec pliku `w.js`** albo pełny adres URL.
- Ścieżki w konfiguracji (`src`, `poster`, `url` przycisków, `applyUrl`) są względne wobec pliku `config.json`.
- Na sklepie (np. Shopify) docelowo: `<script src="https://…/w.js" data-config="https://…/config.json" defer></script>` w `theme.liquid` przed `</body>`.

### API w JavaScript

```js
VideoPop.init(config)          // obiekt konfiguracji lub adres config.json; montuje od nowa
VideoPop.destroy()             // usuwa widżet
VideoPop.open() / close()      // otwiera / zamyka pop-up
VideoPop.resetDismiss()        // czyści zapamiętane „ukryj” w tej sesji
VideoPop.matchPath(config)     // podgląd: { relPath, basePath, video }
VideoPop.state                 // { video, relPath, open } albo null
```

Przy `init(obiekt)` ścieżki względne liczone są od bieżącej strony (albo od `config.baseUrl`, jeśli podasz).

### Zdarzenia (pod statystyki)

Każde zdarzenie trafia do `console.log('[videopop]', …)` i jako `window` event:

```js
window.addEventListener('videopop:event', e => console.log(e.detail));
// detail: { type, ts, path, video, ... }
```

Typy: `view` (bąbelek pokazany), `open`, `close`, `cta_click` (label, url), `code_copy` (code, ok), `code_apply`, `choice`, `mute`, `unmute`, `dismiss`, `no_match`, `skipped_dismissed`. Logowanie do konsoli wyłączysz przez `"log": false`.

## Konfiguracja

### Ustawienia globalne

| Klucz | Domyślnie | Opis |
|---|---|---|
| `basePath` | `"auto"` | Prefiks ścieżki odcinany przed dopasowaniem reguł. `auto` = katalog pliku `w.js`. Można podać ręcznie, np. `"/videopop-test/"`. |
| `position` | `"right"` | `right` / `left` — prawy lub lewy dolny róg |
| `offsetX`, `offsetY` | `20` | Odstęp od krawędzi w px |
| `bubbleSize` | `84` | Średnica bąbelka w px |
| `accent` | `"#111111"` | Kolor głównego przycisku (kolor tekstu dobierany automatycznie) |
| `ring` | `null` | Ramka bąbelka: `null` = brak, albo kolor, np. `"#000000"` |
| `ringWidth` | `3` | Grubość ramki w px |
| `label` | — | Podpis w dymku obok bąbelka |
| `delay` | `0` | Opóźnienie pokazania bąbelka w **sekundach** |
| `rememberDismiss` | `true` | Czy „×” na bąbelku ukrywa go do końca sesji (sessionStorage) |
| `zIndex` | `2147483000` | Warstwa widżetu |
| `log` | `true` | Logowanie zdarzeń do konsoli |
| `exclude` | `[]` | Reguły URL, na których **nigdy** nie pokazujemy bąbelka |
| `videos` | `[]` | Lista wideo — **wygrywa pierwsze pasujące** |

Każde wideo może nadpisać: `position`, `offsetX`, `offsetY`, `bubbleSize`, `accent`, `ring`, `ringWidth`, `label`, `delay`.

### Wideo

| Klucz | Opis |
|---|---|
| `id` | Unikalny identyfikator (używany w zdarzeniach, chipsach i pamięci „ukryj”) |
| `name` | Nazwa robocza |
| `src`, `poster` | Plik wideo (MP4 H.264, pionowy) i plakat |
| `title`, `caption` | Tytuł i opis w pop-upie |
| `show` | Reguły, gdzie pokazać. Brak klucza = wszędzie; `[]` = nigdy samo (tylko z chipsa) |
| `exclude` | Reguły wykluczeń tego wideo |
| `enabled` | `false` wyłącza wideo |
| `cta` | Lista przycisków: `{ "label", "url", "style": "primary" \| "secondary", "newTab": true/false }` |
| `discount` | `{ "enabled": true/false, "code": "START20", "label": "−20%", "applyUrl": "...", "applyLabel": "..." }` |
| `choices` | Chipsy wyboru: `{ "label", "video": "<id innego wideo>" }` albo wpis z własnym `src`/`title`/`caption`/`cta`/`discount` |

`applyUrl` może zawierać `{code}`, np. dla Shopify: `"/discount/{code}?redirect=/cart"`.

### Reguły URL

```json
{ "type": "exact",      "value": "/" }
{ "type": "contains",   "value": "/produkt" }
{ "type": "startsWith", "value": "/products/" }
{ "type": "all" }
{ "type": "regex",      "value": "^/kolekcje/(zima|jesien)" }
```

- Dopasowanie na `location.pathname` po odcięciu `basePath`, bez rozróżniania wielkości liter, bez query (`?…`) i hasha.
- `exact` ignoruje końcowe `/`, `index.html` i rozszerzenie `.html` (`"/produkt"` = `/produkt.html`).
- Kolejność: globalne `exclude` → pierwsze wideo, którego `show` pasuje, a jego `exclude` nie.

## Ograniczenia wersji testowej

- Reguły sprawdzane są raz, przy wczytaniu strony (sklepy typu SPA będą wymagały ponownego `init` przy zmianie adresu).
- Statystyki to na razie tylko zdarzenia w przeglądarce — nic nie jest wysyłane na serwer.
- Wideo z dźwiękiem startuje po kliknięciu; jeśli przeglądarka mimo to zablokuje dźwięk, wideo gra wyciszone i pokazuje się przycisk „Włącz dźwięk”.
- Kopiowanie kodu używa schowka (wymaga HTTPS — GitHub Pages to zapewnia), z zapasową metodą dla starszych przeglądarek.
