# DE PH KOMPAKT – Kopierseite

Statische Seite, mit der Admins eine Beitragsvorlage aus einer KOMPAKT-Ergebnismail unverändert in die Zwischenablage kopieren und in Facebook einfügen.

Adresse: https://stefanammon.github.io/kompakt-kopie/

## Link-Format

```
https://stefanammon.github.io/kompakt-kopie/#v1.<sha16>.<base64url>
```

- `<base64url>`: die UTF-8-Bytes der Kopierfassung (identisch mit dem Mailanhang `facebook.txt`), Base64 mit URL-Alphabet, ohne `=`.
- `<sha16>`: die ersten 16 Hex-Zeichen der SHA-256 dieser Bytes. Die Seite prüft sie, bevor sie den Kopierknopf freigibt. Abgeschnittene oder veränderte Links werden abgelehnt.

Der Beitrag steht nur im URL-Fragment hinter `#`. Browser senden das Fragment nicht an den Server. Es gibt keine URL-Parameter.

## Verhalten

- Dekodiert und prüft den Beitrag lokal im Browser und zeigt eine Vorschau mit markierten Absatz- und Blocktrennern.
- „Beitrag kopieren“ schreibt den Klartext unverändert per `navigator.clipboard.writeText` in die Zwischenablage. Ist das blockiert, nutzt die Seite `document.execCommand('copy')`.
- Keine externen Skripte, Schriften oder Bilder, keine Cookies, keine Analyse. Content-Security-Policy `default-src 'none'`.
- Rückfalloption bleibt der Mailanhang `facebook.txt`.

Quelle der Seite: `kompakt/copy-page/index.html` im KOMPAKT-Projekt (Commit 68b6a20). Der Link wird dort von `compose.copy_link()` erzeugt, Einstellung `copy_page_url`.
