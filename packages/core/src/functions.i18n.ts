/**
 * Translations of the function documentation for editor help (completion, signature help, the
 * function browser). The English text in functions.ts is the reference; each translation is keyed
 * by the first name of a registry row and must keep the code spans (`...`) of the English text.
 * test/assist.test.ts checks that every language covers every row.
 *
 * To add a language: add it to SUPPORTED_LANGUAGES and give a summary for every row and a title
 * for every category.
 */
import type { FunctionCategory, FunctionDoc } from './functions.ts';

export const SUPPORTED_LANGUAGES = ['en', 'fi', 'sv', 'de'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** The supported language for a BCP 47 tag (`fi-FI` → `fi`, `pt-BR` → `en`). */
export function resolveLanguage(tag: string | undefined): Language {
  const base = (tag ?? '').toLowerCase().split(/[-_]/)[0] ?? '';
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(base) ? (base as Language) : 'en';
}

type Translation = { categories: Record<FunctionCategory, string>; summaries: Record<string, string> };

export const TRANSLATIONS: Record<Exclude<Language, 'en'>, Translation> = {
  fi: {
    categories: {
      aggregate: 'Koostefunktiot',
      conditional: 'Ehdolliset',
      math: 'Pyöristys ja matematiikka',
      logic: 'Logiikka',
      date: 'Päivämäärät ja ajat',
      lookup: 'Haku',
      text: 'Teksti',
    },
    summaries: {
      SUM: 'Summa.',
      AVERAGE:
        'Aritmeettinen keskiarvo; `#DIV/0!`, jos lukuja ei ole. (`AVG` ja `MEAN` ovat vanhentuneita aliaksia ja antavat varoituksen.)',
      MIN: 'Pienin, suurin arvo (0, jos lukuja ei ole).',
      MEDIAN: 'Mediaani.',
      COUNT: 'Lukuarvojen määrä.',
      COUNTA: 'Ei-tyhjien / tyhjien solujen määrä.',
      PRODUCT: 'Tulo.',
      SUMPRODUCT: 'Samankokoisten alueiden tulojen summa (muut kuin luvut lasketaan nollina).',
      STDEV: 'Otoksen keskihajonta ja varianssi.',
      STDEVP: 'Populaation keskihajonta ja varianssi.',
      SUMIF: 'Alueen `sum_range` (tai `range`) summa niiltä riveiltä, joilla `range` täyttää ehdon.',
      COUNTIF: 'Ehdon täyttävien solujen määrä.',
      AVERAGEIF: 'Ehdon täyttävien arvojen keskiarvo.',
      SUMIFS: 'Summa riveiltä, joilla jokainen alue täyttää oman ehtonsa.',
      COUNTIFS: 'Niiden rivien määrä, joilla jokainen alue täyttää ehtonsa.',
      AVERAGEIFS: 'Keskiarvo riveiltä, joilla jokainen alue täyttää ehtonsa.',
      ROUND:
        '`x` pyöristettynä `n` desimaaliin (oletus 0), puolikkaat poispäin nollasta; näytetään täsmälleen `n` desimaalilla.',
      ROUNDUP: 'Pyöristys poispäin nollasta / kohti nollaa; näytetään `n` desimaalilla.',
      TRUNC: 'Katkaisu; `INT` pyöristää alaspäin kokonaisluvuksi.',
      CEILING:
        'Pyöristys ylöspäin / alaspäin luvun `s` monikertaan (oletus 1), negatiivisilla luvuilla kuten Excelissä.',
      MOD: 'Jakojäännös, jolla on luvun `b` etumerkki.',
      POWER: 'Potenssi, neliöjuuri, etumerkki.',
      ABS: 'Itseisarvo.',
      IF: '`a`, jos `cond` on TRUE (nollasta poikkeava, ei tyhjä), muuten `b` (FALSE, jos se puuttuu).',
      IFERROR: '`x`, tai `alt`, jos `x` on virhe.',
      AND: 'Logiikka, tulos TRUE tai FALSE.',
      XLOOKUP:
        'Alueen `results` arvo kohdasta, jossa `keys` vastaa arvoa `value`; `if_not_found` (oletus `#N/A`), jos osumaa ei ole. `mode`: 0 tarkka (oletus), 2 tarkka jokerimerkeillä `*` ja `?`, -1 tarkka tai seuraava pienempi, 1 tarkka tai seuraava suurempi (tietojen ei tarvitse olla järjestyksessä).',
      VLOOKUP:
        'Hakee alueen `range` ensimmäisestä sarakkeesta ja palauttaa annetun sarakkeen solun (1 = ensimmäinen). `approximate` on oletuksena TRUE kuten Excelissä: ensimmäisen sarakkeen pitää olla nousevassa järjestyksessä, ja käytetään viimeistä avainta ≤ `value`; anna FALSE tarkkaa hakua varten.',
      INDEX:
        'Alueen solu annetusta kohdasta (numerointi alkaa 1:stä); yksittäistä riviä tai saraketta voi osoittaa yhdellä luvulla.',
      MATCH:
        'Arvon `value` sijainti (alkaen 1:stä): tyyppi 0 tarkka (jokerimerkit sallittu), 1 (oletus) viimeinen arvo ≤ `value` nousevassa datassa, -1 viimeinen arvo ≥ `value` laskevassa datassa.',
      TEXT: 'Arvo tekstinä, muotoiltuna luku- tai päivämäärämallilla (spesifikaation luvut 5.3 ja 6.5).',
      DATE: 'Päivämäärä; kuukaudet ja päivät ylivuotavat kuten Excelissä (`DATE(2026, 13, 1)` on 1.1.2027).',
      TIME: 'Kellonaika (alkaa alusta 24 tunnin kohdalla).',
      TODAY: 'Nykyinen päivämäärä / päivämäärä ja kellonaika (spesifikaation luku 6.7).',
      YEAR: 'Päivämäärän osat.',
      HOUR: 'Kellonajan osat.',
      WEEKDAY:
        'Viikonpäivän numero kuten Excelissä: tyyppi 1 (oletus) sunnuntai = 1 … lauantai = 7; tyyppi 2 maanantai = 1 … sunnuntai = 7; tyyppi 3 maanantai = 0 … sunnuntai = 6; tyypeillä 11–17 päivä 1 on maanantai … sunnuntai.',
      ISOWEEKNUM: 'ISO 8601 -viikkonumero.',
      EDATE: 'Päivämäärä `n` kuukautta myöhemmin, rajattuna kuukauden loppuun (31.1. + 1 → 28.2.).',
      EOMONTH: 'Kuukauden viimeinen päivä `n` kuukautta myöhemmin.',
      DAYS: 'Päivien määrä kahden päivämäärän välillä.',
      DATEDIF:
        'Kokonaiset vuodet `"Y"`, kuukaudet `"M"` tai päivät `"D"`; `"YM"`, `"MD"` ja `"YD"` jättävät suuremmat yksiköt huomiotta.',
      NETWORKDAYS:
        'Arkipäivät (ma–pe) alusta loppuun molemmat mukaan lukien, vähennettynä lomapäivillä (päivämääräalue).',
      WORKDAY: 'Päivämäärä `n` arkipäivää alkupäivän jälkeen.',
    },
  },
  sv: {
    categories: {
      aggregate: 'Aggregat',
      conditional: 'Villkorliga',
      math: 'Avrundning och matematik',
      logic: 'Logik',
      date: 'Datum och tid',
      lookup: 'Sökning',
      text: 'Text',
    },
    summaries: {
      SUM: 'Summa.',
      AVERAGE: 'Aritmetiskt medelvärde; `#DIV/0!` utan tal. (`AVG` och `MEAN` är föråldrade alias och ger en varning.)',
      MIN: 'Minimum, maximum (0 utan tal).',
      MEDIAN: 'Median.',
      COUNT: 'Antal numeriska värden.',
      COUNTA: 'Antal icke-tomma / tomma celler.',
      PRODUCT: 'Produkt.',
      SUMPRODUCT: 'Summan av produkterna av lika stora områden (icke-tal räknas som 0).',
      STDEV: 'Standardavvikelse och varians för ett stickprov.',
      STDEVP: 'Standardavvikelse och varians för en population.',
      SUMIF: 'Summan av `sum_range` (eller `range`) där `range` uppfyller villkoret.',
      COUNTIF: 'Antal celler som uppfyller villkoret.',
      AVERAGEIF: 'Medelvärdet av värden som uppfyller villkoret.',
      SUMIFS: 'Summa där varje område uppfyller sitt villkor.',
      COUNTIFS: 'Antal där varje område uppfyller sitt villkor.',
      AVERAGEIFS: 'Medelvärde där varje område uppfyller sitt villkor.',
      ROUND: '`x` avrundat till `n` decimaler (standard 0), halvor bort från noll; visas med exakt `n` decimaler.',
      ROUNDUP: 'Avrundning bort från / mot noll; visas med `n` decimaler.',
      TRUNC: 'Trunkering; `INT` avrundar nedåt till ett heltal.',
      CEILING: 'Avrundning uppåt / nedåt till en multipel av `s` (standard 1), som i Excel för negativa tal.',
      MOD: 'Rest med samma tecken som `b`.',
      POWER: 'Potens, kvadratrot, tecken.',
      ABS: 'Absolutbelopp.',
      IF: '`a` om `cond` är TRUE (inte noll, inte tom), annars `b` (FALSE om det utelämnas).',
      IFERROR: '`x`, eller `alt` om `x` är ett fel.',
      AND: 'Logik, resultat TRUE eller FALSE.',
      XLOOKUP:
        'Värdet i `results` på den position där `keys` matchar `value`; `if_not_found` (standard `#N/A`) om det inte finns någon. `mode`: 0 exakt (standard), 2 exakt med jokertecknen `*` och `?`, -1 exakt eller närmast mindre, 1 exakt eller närmast större (data behöver inte vara sorterade).',
      VLOOKUP:
        'Söker i den första kolumnen i `range` och returnerar cellen i den angivna kolumnen (1 = första). `approximate` är som standard TRUE som i Excel: den första kolumnen måste vara sorterad stigande och den sista nyckeln ≤ `value` används; ange FALSE för exakt matchning.',
      INDEX: 'Cellen på en position (från 1) i ett område; en enskild rad eller kolumn kan indexeras med ett tal.',
      MATCH:
        'Positionen (från 1) för `value`: typ 0 exakt (jokertecken tillåtna), 1 (standard) sista värdet ≤ `value` i stigande data, -1 sista värdet ≥ `value` i fallande data.',
      TEXT: 'Värdet formaterat med ett tal- eller datummönster (specifikationens avsnitt 5.3 och 6.5), som text.',
      DATE: 'Datum; månader och dagar flödar över som i Excel (`DATE(2026, 13, 1)` är 1 jan 2027).',
      TIME: 'Klockslag (börjar om vid 24 timmar).',
      TODAY: 'Aktuellt datum / datum och tid (specifikationens avsnitt 6.7).',
      YEAR: 'Delar av ett datum.',
      HOUR: 'Delar av en tid.',
      WEEKDAY:
        'Veckodagsnummer som i Excel: typ 1 (standard) söndag = 1 … lördag = 7; typ 2 måndag = 1 … söndag = 7; typ 3 måndag = 0 … söndag = 6; typerna 11–17 gör måndag … söndag till dag 1.',
      ISOWEEKNUM: 'Veckonummer enligt ISO 8601.',
      EDATE: 'Datumet `n` månader senare, begränsat till månadens slut (31 jan + 1 → 28 feb).',
      EOMONTH: 'Sista dagen i månaden `n` månader senare.',
      DAYS: 'Antal dagar mellan två datum.',
      DATEDIF:
        'Hela år `"Y"`, månader `"M"` eller dagar `"D"`; `"YM"`, `"MD"` och `"YD"` bortser från de större enheterna.',
      NETWORKDAYS: 'Arbetsdagar (mån–fre) från start till slut inklusive, minus helgdagar (ett område med datum).',
      WORKDAY: 'Datumet `n` arbetsdagar efter start.',
    },
  },
  de: {
    categories: {
      aggregate: 'Aggregatfunktionen',
      conditional: 'Bedingte Funktionen',
      math: 'Runden und Mathematik',
      logic: 'Logik',
      date: 'Datum und Uhrzeit',
      lookup: 'Suche',
      text: 'Text',
    },
    summaries: {
      SUM: 'Summe.',
      AVERAGE:
        'Arithmetisches Mittel; `#DIV/0!` ohne Zahlen. (`AVG` und `MEAN` sind veraltete Aliase und erzeugen eine Warnung.)',
      MIN: 'Minimum, Maximum (0 ohne Zahlen).',
      MEDIAN: 'Median.',
      COUNT: 'Anzahl der Zahlenwerte.',
      COUNTA: 'Anzahl nicht leerer / leerer Zellen.',
      PRODUCT: 'Produkt.',
      SUMPRODUCT: 'Summe der Produkte gleich großer Bereiche (Nicht-Zahlen zählen als 0).',
      STDEV: 'Standardabweichung und Varianz einer Stichprobe.',
      STDEVP: 'Standardabweichung und Varianz einer Grundgesamtheit.',
      SUMIF: 'Summe von `sum_range` (oder `range`), wo `range` das Kriterium erfüllt.',
      COUNTIF: 'Anzahl der Zellen, die das Kriterium erfüllen.',
      AVERAGEIF: 'Mittelwert der Werte, die das Kriterium erfüllen.',
      SUMIFS: 'Summe, wo jeder Bereich sein Kriterium erfüllt.',
      COUNTIFS: 'Anzahl, wo jeder Bereich sein Kriterium erfüllt.',
      AVERAGEIFS: 'Mittelwert, wo jeder Bereich sein Kriterium erfüllt.',
      ROUND:
        '`x` auf `n` Dezimalstellen gerundet (Standard 0), Hälften von null weg; mit genau `n` Dezimalstellen angezeigt.',
      ROUNDUP: 'Runden von null weg / zu null hin; mit `n` Dezimalstellen angezeigt.',
      TRUNC: 'Abschneiden; `INT` rundet auf eine ganze Zahl ab.',
      CEILING: 'Auf- / Abrunden auf ein Vielfaches von `s` (Standard 1), bei negativen Zahlen wie in Excel.',
      MOD: 'Rest mit dem Vorzeichen von `b`.',
      POWER: 'Potenz, Quadratwurzel, Vorzeichen.',
      ABS: 'Absolutwert.',
      IF: '`a`, wenn `cond` TRUE ist (ungleich null, nicht leer), sonst `b` (FALSE, wenn weggelassen).',
      IFERROR: '`x`, oder `alt`, wenn `x` ein Fehler ist.',
      AND: 'Logik, Ergebnis TRUE oder FALSE.',
      XLOOKUP:
        'Der Eintrag von `results` an der Position, an der `keys` mit `value` übereinstimmt; `if_not_found` (Standard `#N/A`), wenn es keinen gibt. `mode`: 0 genau (Standard), 2 genau mit den Platzhaltern `*` und `?`, -1 genau oder nächstkleiner, 1 genau oder nächstgrößer (die Daten müssen nicht sortiert sein).',
      VLOOKUP:
        'Sucht in der ersten Spalte von `range` und gibt die Zelle der angegebenen Spalte zurück (1 = erste). `approximate` ist wie in Excel standardmäßig TRUE: Die erste Spalte muss aufsteigend sortiert sein, und der letzte Schlüssel ≤ `value` wird verwendet; FALSE für eine genaue Suche angeben.',
      INDEX:
        'Die Zelle an einer Position (ab 1) eines Bereichs; eine einzelne Zeile oder Spalte kann mit einer Zahl indiziert werden.',
      MATCH:
        'Position (ab 1) von `value`: Typ 0 genau (Platzhalter erlaubt), 1 (Standard) letzter Wert ≤ `value` in aufsteigenden Daten, -1 letzter Wert ≥ `value` in absteigenden Daten.',
      TEXT: 'Der Wert als Text, formatiert mit einem Zahlen- oder Datumsmuster (Abschnitte 5.3 und 6.5 der Spezifikation).',
      DATE: 'Datum; Monate und Tage laufen wie in Excel über (`DATE(2026, 13, 1)` ist der 1. Jan. 2027).',
      TIME: 'Uhrzeit (beginnt nach 24 Stunden von vorn).',
      TODAY: 'Aktuelles Datum / Datum mit Uhrzeit (Abschnitt 6.7 der Spezifikation).',
      YEAR: 'Teile eines Datums.',
      HOUR: 'Teile einer Uhrzeit.',
      WEEKDAY:
        'Wochentagsnummer wie in Excel: Typ 1 (Standard) Sonntag = 1 … Samstag = 7; Typ 2 Montag = 1 … Sonntag = 7; Typ 3 Montag = 0 … Sonntag = 6; die Typen 11–17 machen Montag … Sonntag zu Tag 1.',
      ISOWEEKNUM: 'Kalenderwoche nach ISO 8601.',
      EDATE: 'Das Datum `n` Monate später, begrenzt auf das Monatsende (31. Jan. + 1 → 28. Feb.).',
      EOMONTH: 'Letzter Tag des Monats `n` Monate später.',
      DAYS: 'Anzahl der Tage zwischen zwei Daten.',
      DATEDIF:
        'Ganze Jahre `"Y"`, Monate `"M"` oder Tage `"D"`; `"YM"`, `"MD"` und `"YD"` ignorieren die größeren Einheiten.',
      NETWORKDAYS:
        'Arbeitstage (Mo–Fr) von Beginn bis Ende einschließlich, abzüglich Feiertagen (ein Bereich mit Daten).',
      WORKDAY: 'Das Datum `n` Arbeitstage nach dem Beginn.',
    },
  },
};

/** The summary of a registry row in `language`, falling back to English. */
export function functionSummary(doc: FunctionDoc, language: Language): string {
  if (language === 'en') return doc.summary;
  return TRANSLATIONS[language].summaries[doc.names[0]!] ?? doc.summary;
}

/** The title of a category in `language`, or undefined for English (use CATEGORY_TITLES). */
export function categoryTitle(category: FunctionCategory, language: Language): string | undefined {
  return language === 'en' ? undefined : TRANSLATIONS[language].categories[category];
}
