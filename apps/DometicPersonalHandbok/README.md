# Personalhandbok · Dometic Tidaholm

Mobilanpassad personalapp med översikt, dokument, blanketter, sökning och favoriter. Kan läggas på hemskärmen eller länkas från Dometic app-portalen. Appen öppnas direkt utan lösenordsruta.

Adress: https://dometictidaholm.github.io/Dometic-App-Portal/apps/DometicPersonalHandbok/

## Dokument

Originalfilerna för rutiner och policyer ligger i `dokument/` och listas i `catalog.json`.

PDF-filer visas direkt. För Word och PowerPoint används en PDF-förhandsvisning med dokumentets sidlayout. Originalfilen kan hämtas och den indexerade texten används i sökningen.

När en Office-fil läggs till eller uppdateras, uppdatera dess katalogpost och kör `python scripts/build-previews.py` från personalhandbokens mapp. Skriptet kräver LibreOffice. Checka in katalogen, originalfilen och PDF:en i `forhandsvisningar/` tillsammans.

Favoriter lagras lokalt i webbläsaren och följer dokumentets sökväg. Byte av filnamn/mapp ger ett nytt dokument-ID. Dokumentdatum avser senaste commit som ändrade filen, inte datum för godkännande av rutinen.

## Blanketter

Lägg tomma blanketter och mallar i `blanketter/`. De visas på sidan **Blanketter** och kan laddas ner i sitt originalformat. Undermappar blir kategorier, till exempel `blanketter/Ledighet/Ansökan.docx`. Filformaten ovan stöds också för blanketter.

Filer i en undermapp med namnet `Blanketter` under `dokument/` visas också som blanketter. Befintliga dokument behöver inte flyttas. Sökväg och dokument-ID bevaras när byggskriptet skapar den nya katalogen.

Använd genomskinlig fältbakgrund när du skapar ifyllbara PDF-blanketter. Visaren markerar fälten diskret på skärmen. Fältens innehåll följer med vid utskrift.

Underskrifter, attestering och beslut om ledighet fylls i för hand efter utskrift. Visaren döljer underskriftsfält även när det uppladdade PDF-originalet innehåller sådana fält. Datum och namnförtydliganden kan fortfarande fyllas i digitalt när de har separata fält.

Ledighetsansökan använder den uppladdade blanketten `PERS Blankett 021 Ansökan om ledighet 261201.pdf` (utgåva 6). Sidlayouten och katalogpostens ID `pers021-ledighetsansokan` behålls så att befintliga applänkar fungerar. Avsnitt 3 (Mottagning) och 4 (Besked) saknar digitala formulärfält, även i själva PDF-filen, och fylls i av arbetsgivaren efter utskrift. Tidigare PDF-versioner och det äldre kioskformuläret har tagits bort.

`python scripts/prepare-print-forms.py` tar bort sådana kontroller i samtliga PDF-filer, inklusive äldre filnamn, lägger till glasögonrekvisitionens fem valrutor och uppdaterar katalogens fältantal och filversioner. Skriptet kräver PyMuPDF och kan köras flera gånger.

## Publicering

Pages är aktiverat. GitHub Actions bygger handboken vid varje commit till main och synkar även webbapp och katalog till repots rot för publicering från main. Se status under Actions.

## Lokal körning

Python 3.10+; inga externa byggberoenden.

```
python scripts/build.py
python -m http.server 8000 --directory dist
```

Öppna http://localhost:8000. Webbappens kod ligger i `web/`, byggskriptet i `scripts/`.

## Åtkomst

Detta repo och den publicerade handboken är offentliga enligt valt upplägg. Lösenordsrutan är borttagen. Ingen inloggning eller behörighetskontroll ingår. Publicera endast innehåll som får vara offentligt. En länk från en intern portal ändrar inte appens åtkomstskydd.

Service workern sparar endast appens skal. Dokumentlistan hämtas från nätet för att undvika gamla rutinversioner vid offlineanvändning.
